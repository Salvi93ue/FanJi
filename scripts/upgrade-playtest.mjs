import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const SHOT_DIR = path.resolve(process.cwd(), '../截图')
const START_BASE = (process.env.FANJI_URL || process.env.BASE_URL || 'http://localhost:5178').replace(/\/$/, '')
let BASE = START_BASE
let fallbackServer = null
let browser = null

const R = []
const S = { pageErrors: [], consoleErrors: [], netHints: [], gardenGap: '' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function record(id, title, status, detail, ms) {
  R.push({ id, title, status, detail, ms })
}

function need(cond, msg) {
  if (!cond) throw new Error(msg)
}

async function withTimeout(promise, ms, label) {
  let timer
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`超时 ${ms}ms：${label}`)), ms)
  })
  try {
    return await Promise.race([promise, guard])
  } finally {
    clearTimeout(timer)
  }
}

async function check(id, title, fn, timeout = 90000) {
  const t0 = Date.now()
  console.log(`\n▶ ${id} ${title}`)
  try {
    const detail = await withTimeout(Promise.resolve().then(fn), timeout, id)
    record(id, title, 'PASS', detail || '', Date.now() - t0)
    console.log(`  PASS ${detail || ''} (${Date.now() - t0}ms)`.trimEnd())
    return true
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    record(id, title, 'FAIL', msg, Date.now() - t0)
    console.log(`  FAIL ${msg} (${Date.now() - t0}ms)`)
    return false
  }
}

function gap(id, title, detail) {
  record(id, title, 'GAP', detail, 0)
  console.log(`  GAP  ${detail}`)
}

async function see(locator, what, timeout = 15000) {
  try {
    await locator.first().waitFor({ state: 'visible', timeout })
    return locator.first()
  } catch {
    throw new Error(`等待可见失败：${what}`)
  }
}

async function gone(locator, what, timeout = 10000) {
  try {
    await locator.first().waitFor({ state: 'hidden', timeout })
  } catch {
    throw new Error(`等待消失失败：${what}`)
  }
}

async function until(fn, label, timeout = 20000, every = 400) {
  const end = Date.now() + timeout
  let last = null
  while (Date.now() < end) {
    try {
      const v = await fn()
      if (v) return v
    } catch (e) {
      last = e
    }
    await sleep(every)
  }
  throw new Error(`等待超时：${label}${last ? `（${last.message}）` : ''}`)
}

function watch(page, tag) {
  page.on('pageerror', (e) => S.pageErrors.push(`${tag}: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    const t = m.text()
    if (/Failed to load resource|ERR_|cdn\.jsdelivr|favicon/i.test(t)) S.netHints.push(`${tag}: ${t.slice(0, 160)}`)
    else S.consoleErrors.push(`${tag}: ${t.slice(0, 200)}`)
  })
  page.on('dialog', (d) => d.accept().catch(() => {}))
}

async function readDB(page) {
  return page.evaluate(() => {
    try {
      return JSON.parse(localStorage.getItem('fanji.v1') || 'null')
    } catch {
      return null
    }
  })
}

async function readRaw(page, key) {
  return page.evaluate((k) => localStorage.getItem(k), key)
}

async function padBox(page) {
  const pad = page.locator('.dj-pad .dj-svg')
  await pad.scrollIntoViewIfNeeded()
  const box = await pad.boundingBox()
  need(box && box.width > 80 && box.height > 60, '画板尺寸异常')
  return box
}

async function stroke(page, box, fracs) {
  const pts = fracs.map(([fx, fy]) => [box.x + box.width * fx, box.y + box.height * fy])
  await page.mouse.move(pts[0][0], pts[0][1])
  await page.mouse.down()
  for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(140)
  return pts
}

async function clickAt(page, point) {
  await page.mouse.move(point[0], point[1])
  await page.mouse.down()
  await page.waitForTimeout(60)
  await page.mouse.up()
  await page.waitForTimeout(180)
}

async function touchStroke(cdp, box, fracs) {
  const pts = fracs.map(([fx, fy]) => [Math.round(box.x + box.width * fx), Math.round(box.y + box.height * fy)])
  const point = (x, y) => ({ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(pts[0][0], pts[0][1])] })
  for (const [x, y] of pts.slice(1)) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(x, y)] })
    await sleep(25)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await sleep(220)
}

async function overflowInfo(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth
    const doc = document.documentElement
    const bad = []
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect()
      if (r.width < 2) continue
      if (r.right > vw + 1.5) {
        const cls = typeof el.className === 'string' ? el.className : ''
        bad.push(`${el.tagName.toLowerCase()}.${cls.split(/\s+/).filter(Boolean).slice(0, 2).join('.')}@${Math.round(r.right)}`)
        if (bad.length >= 8) break
      }
    }
    return { vw, doc: doc.scrollWidth, body: document.body.scrollWidth, bad }
  })
}

async function assertNoOverflow(page, label) {
  const info = await overflowInfo(page)
  const max = Math.max(info.doc, info.body)
  need(max <= info.vw + 2, `${label} 出现水平溢出：scrollWidth=${max} viewport=${info.vw}${info.bad.length ? `；${info.bad.join('、')}` : ''}`)
  return `${label} ${info.vw}px 无水平溢出${info.bad.length ? `（边缘元素 ${info.bad.length} 个，未撑破文档）` : ''}`
}

async function newPage(tag, options) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...options })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.setDefaultNavigationTimeout(25000)
  watch(page, tag)
  return { ctx, page }
}

async function goto(page, hash = '/') {
  await page.goto(`${BASE}/#${hash}`, { waitUntil: 'domcontentloaded' })
}

async function register(page, name) {
  await see(page.locator('button', { hasText: '开始折第一只' }), '首页开始按钮')
  await page.locator('button', { hasText: '开始折第一只' }).first().click()
  const input = await see(page.locator('#start input'), '名字输入框')
  await input.fill(name)
  await page.locator('#start button[type=submit]').click()
  await page.waitForURL(/#\/p\//, { timeout: 20000 })
  await see(page.locator('.cabinet'), '示例纸约橱柜')
  const db = await readDB(page)
  need(db && db.profile && db.profile.name === name, '注册后本地资料不匹配')
  const demo = db.pacts.find((p) => p.kind === 'demo')
  need(demo && demo.id, '注册后未生成示例纸约')
  return demo
}

async function openWrite(page, pactId) {
  await goto(page, `/p/${pactId}/write`)
  await see(page.locator('.dj-pad'), '落笔画板')
  await page.locator('.dj-pad').scrollIntoViewIfNeeded()
}

async function ping(base) {
  try {
    const r = await fetch(`${base}/api/ping`)
    return r.ok
  } catch {
    return false
  }
}

async function ensureBase() {
  if (await ping(BASE)) return
  console.log(`主服务 ${BASE}/api/ping 不可用，按约定在 5186 启动本工程服务（不动用户进程）`)
  fallbackServer = spawn(process.execPath, ['server/server.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '5186' },
    stdio: 'ignore',
    windowsHide: true,
  })
  BASE = 'http://localhost:5186'
  const end = Date.now() + 15000
  while (Date.now() < end) {
    if (await ping(BASE)) return
    await sleep(400)
  }
  throw new Error('无法在 5186 启动本工程服务')
}

async function shot(page, name) {
  const file = path.join(SHOT_DIR, `升级_${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  return file
}

async function closeMobile(state) {
  if (!state) return
  await state.ctx.close().catch(() => {})
}

async function setupMobile(tag, width, height) {
  const { ctx, page } = await newPage(tag, {
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })
  await goto(page, '/')
  await see(page.locator('button', { hasText: '开始折第一只' }), `${width}px 首页`)
  const demo = await register(page, width === 390 ? '手机小九' : '手机小六')
  await openWrite(page, demo.id)
  const cdp = await ctx.newCDPSession(page)
  return { ctx, page, cdp, demo, width, height }
}

async function main() {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  await ensureBase()
  console.log(`使用 ${BASE}，工程目录 ${process.cwd()}`)
  console.log(`Chrome ${CHROME}`)
  need(fs.existsSync(CHROME), `找不到本机 Chrome：${CHROME}`)
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run', '--no-default-browser-check'] })

  const H = await newPage('guest', { viewport: { width: 1280, height: 860 } })

  await check('help-open', '未登录可打开帮助', async () => {
    await goto(H.page, '/')
    await see(H.page.locator('button', { hasText: '开始折第一只' }), '未登录首页')
    const entry = H.page.locator('.help-entry')
    await see(entry, '帮助入口')
    await entry.click()
    const paper = await see(H.page.locator('.paper.help-paper'), '帮助面板')
    await H.page.waitForTimeout(120)
    const role = await paper.getAttribute('role')
    need(role === 'dialog', `帮助面板 role=${role}`)
    const title = await H.page.locator('#help-title').textContent()
    need((title || '').includes('怎么玩'), '帮助标题不正确')
    need(!(await readDB(H.page)), '未登录上下文不应有资料')
    return '未登录点「怎么玩」即开，role=dialog'
  })

  await check('help-email', '帮助内作者邮箱准确', async () => {
    const emails = await H.page.locator('.paper.help-paper a[href^="mailto:"]').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), text: a.textContent || '' })))
    need(emails.length > 0, '帮助里没有 mailto 链接')
    const target = 'Salvi_L@163.com'
    need(emails.some((e) => e.text.includes(target)), `帮助正文邮箱不含 ${target}`)
    need(emails.some((e) => (e.href || '').includes(target)), `mailto 链接不含 ${target}`)
    const foot = (await H.page.locator('.help-foot').textContent()) || ''
    need(foot.includes(target), '帮助页脚邮箱不准确')
    return `${target}，共 ${emails.length} 处 mailto`
  })

  await check('help-search', '帮助搜索能过滤与空态', async () => {
    const q = H.page.locator('#help-q')
    await q.fill('链接')
    await H.page.waitForTimeout(350)
    const secs = H.page.locator('.help-sec')
    need((await secs.count()) === 1, `搜索「链接」命中 ${await secs.count()} 段，应为 1`)
    const body = (await H.page.locator('.help-a').first().textContent()) || ''
    need(body.includes('本机地址'), '搜索结果正文未展开「本机地址」')
    await q.fill('zzz确实不存在')
    await H.page.waitForTimeout(350)
    const empty = await see(H.page.locator('.help-empty'), '帮助空态')
    need(((await empty.textContent()) || '').includes('没找到'), '空态文案不正确')
    await q.fill('')
    await H.page.waitForTimeout(250)
    need((await secs.count()) === 6, '清空搜索后未恢复 6 段')
    return '关键词命中 1 段；无结果有空态；清空恢复 6 段'
  })

  await check('help-esc', '帮助 Esc 可关闭', async () => {
    await H.page.keyboard.press('Escape')
    await gone(H.page.locator('.paper.help-paper'), '帮助面板')
    need((await H.page.locator('[role=dialog]').count()) === 0, '仍有 dialog 残留')
    return 'Esc 关闭，无残留遮罩'
  })

  await check('help-shot', '帮助截图', async () => {
    await H.page.locator('.help-entry').click()
    await see(H.page.locator('.paper.help-paper'), '帮助面板')
    await H.page.waitForTimeout(250)
    const file = await shot(H.page, '01_未登录帮助')
    return file
  })

  await H.ctx.close()

  const A = await newPage('A', { viewport: { width: 1280, height: 860 } })
  await goto(A.page, '/')
  let demo = null
  let demoId = null

  await check('register-demo', '注册后生成示例纸约', async () => {
    demo = await register(A.page, '阿甲')
    demoId = demo.id
    const db = await readDB(A.page)
    need(db.profile.name === '阿甲', '资料名字不准确')
    need(db.notes.filter((n) => n.pact === demoId).length >= 10, '示例纸笺数量不足')
    need((await A.page.locator('.cabinet .item').count()) > 0, '示例橱柜里没有折物')
    return `资料=阿甲，示例纸笺 ${db.notes.filter((n) => n.pact === demoId).length} 张`
  })

  const draftKey = () => `fanji.draft.${demoId}`

  await check('draw-pure', '落笔纯画可折（无文字）', async () => {
    need(demoId, '前置：注册未完成')
    await openWrite(A.page, demoId)
    const text = await A.page.locator('.sheet textarea').inputValue()
    need(text === '', '新草稿不应有文字')
    let box = await padBox(A.page)
    const p1 = await stroke(A.page, box, [[0.18, 0.18], [0.18, 0.55], [0.18, 0.72]])
    box = await padBox(A.page)
    await stroke(A.page, box, [[0.36, 0.3], [0.36, 0.62], [0.36, 0.8]])
    box = await padBox(A.page)
    await stroke(A.page, box, [[0.1, 0.78], [0.3, 0.78], [0.48, 0.78]])
    await A.page.waitForTimeout(400)
    const raw = await readRaw(A.page, draftKey())
    need(raw, '纯画后没有自动草稿')
    const d = JSON.parse(raw)
    need(d.text === '', '纯画草稿不应有文字')
    need(d.drawing && d.drawing.s && d.drawing.s.length === 3, `纯画草稿笔画数 ${d.drawing && d.drawing.s ? d.drawing.s.length : '无'}，应为 3`)
    const paths = await A.page.locator('.dj-pad .dj-svg path').count()
    need(paths === 3, `画板渲染 ${paths} 条路径，应为 3`)
    need(await A.page.getByRole('button', { name: '折好，放上案头' }).isEnabled(), '纯画时折纸按钮不可用')
    need((await A.page.locator('.fold-card').count()) >= 3, '纯画没有给出折法')
    const keep = p1[0].map((v) => Math.round(v))
    return `3 笔纯画，路径=${paths}，折法可选（首点 ${keep.join(',')}）`
  })

  await check('draw-fold-pure', '纯画笔笺能折到案头', async () => {
    await A.page.getByRole('button', { name: '折好，放上案头' }).click()
    await until(async () => (await A.page.locator('.sheet textarea').inputValue()) === '', '折好后清空文字', 15000)
    await until(async () => !(await readRaw(A.page, draftKey())), '折完后清除草稿', 10000)
    await until(async () => (await A.page.locator('.dj-pad .dj-svg path').count()) === 0, '折好后清空画板', 10000)
    await see(A.page.locator('.shelf .item'), '案头折物', 15000)
    const db = await readDB(A.page)
    const mine = db.notes.filter((n) => n.pact === demoId && n.from === 'me')
    const pure = mine.find((n) => n.text === '' && n.drawing && n.drawing.s.length === 3)
    need(pure, '找不到纯画生成的纸笺')
    need(pure.phrase && pure.phrase.length > 0, '纯画纸笺没有折法')
    return `生成「${pure.phrase}」，草稿已清`
  })

  await check('draw-color-width', '笔色与笔画宽度生效', async () => {
    await A.page.locator('.dj-color').nth(1).click()
    await A.page.locator('button[aria-label="笔画粗"]').click()
    const box = await padBox(A.page)
    await stroke(A.page, box, [[0.68, 0.52], [0.68, 0.72], [0.86, 0.78]])
    await A.page.waitForTimeout(350)
    const d = JSON.parse((await readRaw(A.page, draftKey())) || '{}')
    need(d.drawing && d.drawing.s.length === 1, '换色后的笔画未写入草稿')
    const s = d.drawing.s[0]
    need(s.c === '#c8553d', `墨色=${s.c}，应为 #c8553d`)
    need(s.w === 18, `笔画宽度=${s.w}，应为 18`)
    const colorOn = await A.page.locator('.dj-color.on').getAttribute('title')
    need((colorOn || '').includes('#c8553d'), '色板选中态不对')
    return '墨色 #c8553d / 粗笔 18'
  })

  await check('draw-eraser-undo-redo', '橡皮与撤销重做', async () => {
    try {
      const box = await padBox(A.page)
      const target = [box.x + box.width * 0.68, box.y + box.height * 0.72]
      await A.page.locator('button[aria-label="用橡皮"]').click()
      await clickAt(A.page, target)
      await A.page.waitForTimeout(350)
      let d = JSON.parse((await readRaw(A.page, draftKey())) || '{}')
      const afterErase = d.drawing ? d.drawing.s.length : 0
      need(afterErase === 0, `橡皮后还剩 ${afterErase} 笔，应为 0`)
      await A.page.getByRole('button', { name: '撤销' }).click()
      await A.page.waitForTimeout(300)
      d = JSON.parse((await readRaw(A.page, draftKey())) || '{}')
      const afterUndo = d.drawing ? d.drawing.s.length : 0
      need(afterUndo === 1, `撤销后 ${afterUndo} 笔，应为 1`)
      await A.page.getByRole('button', { name: '重做' }).click()
      await A.page.waitForTimeout(400)
      d = JSON.parse((await readRaw(A.page, draftKey())) || '{}')
      const afterRedo = d.drawing ? d.drawing.s.length : 0
      need(afterRedo === 0, `重做后 ${afterRedo} 笔，应为 0：DrawingPad.doUndo 在 setRedo 更新器里读 strokesRef.current，更新器延迟到 render 时执行，读到的已是 prev，重做栈存错快照`)
      return '擦除 1→0，撤销 0→1，重做 1→0'
    } finally {
      await A.page.locator('button[aria-label="用笔"]').click({ timeout: 3000 }).catch(() => {})
      const clear = A.page.getByRole('button', { name: '清空' })
      if (await clear.isEnabled().catch(() => false)) await clear.click({ timeout: 3000 }).catch(() => {})
      await A.page.waitForTimeout(600)
    }
  })

  const typed = '画了几个字：山，还有一条河。'
  await check('draw-text', '画字（文字+手绘）可折', async () => {
    await A.page.locator('.sheet textarea').fill(typed)
    const box = await padBox(A.page)
    await A.page.locator('button[aria-label="笔画中"]').click()
    await stroke(A.page, box, [[0.2, 0.4], [0.27, 0.66], [0.34, 0.4]])
    const box2 = await padBox(A.page)
    await stroke(A.page, box2, [[0.66, 0.44], [0.7, 0.68], [0.74, 0.44], [0.78, 0.68], [0.82, 0.44]])
    await A.page.waitForTimeout(400)
    const d = JSON.parse((await readRaw(A.page, draftKey())) || '{}')
    need(d.text === typed, '文字没有写入草稿')
    need(d.drawing && d.drawing.s.length === 2, `画字笔画数 ${d.drawing && d.drawing.s ? d.drawing.s.length : 0}，应为 2`)
    need(await A.page.getByRole('button', { name: '折好，放上案头' }).isEnabled(), '画字后折纸按钮不可用')
    return '文字+2 笔手绘均可写入草稿'
  })

  await check('draft-refresh', '自动草稿刷新后仍在', async () => {
    await A.page.reload({ waitUntil: 'domcontentloaded' })
    await see(A.page.locator('.dj-pad'), '刷新后的画板')
    await until(async () => (await A.page.locator('.sheet textarea').inputValue()) === typed, '刷新后文字恢复', 15000)
    await until(async () => (await A.page.locator('.dj-pad .dj-svg path').count()) === 2, '刷新后手绘恢复', 15000)
    const raw = await readRaw(A.page, draftKey())
    need(raw && JSON.parse(raw).drawing.s.length === 2, '刷新后草稿笔画数不一致')
    await A.page.locator('.dj-pad').scrollIntoViewIfNeeded()
    await A.page.waitForTimeout(300)
    const file = await shot(A.page, '02_落笔手绘')
    return `${file}`
  })

  await check('draw-fold-text', '画字纸笺折到案头（带心情）', async () => {
    const mood = A.page.locator('.dj-mood', { hasText: '期待' }).first()
    await mood.click()
    need((await A.page.locator('.dj-mood.on').textContent()) === '期待', '心情未选中「期待」')
    await A.page.getByRole('button', { name: '折好，放上案头' }).click()
    await until(async () => (await A.page.locator('.sheet textarea').inputValue()) === '', '折好后清空文字', 15000)
    await until(async () => !(await readRaw(A.page, draftKey())), '折完后清除草稿', 10000)
    await until(async () => (await A.page.locator('.shelf .item').count()) >= 2, '案头出现第二只折物', 15000)
    const db = await readDB(A.page)
    const mine = db.notes.filter((n) => n.pact === demoId && n.from === 'me' && n.status === 'draft')
    const note = mine.find((n) => n.text === typed)
    need(note, '找不到画字纸笺')
    need(note.drawing && note.drawing.s.length === 2, '纸笺里没有 2 笔手绘')
    need(note.mood === 'hopeful', `纸笺 mood=${note.mood}，应为 hopeful`)
    need(!(await readRaw(A.page, draftKey())), '折完后草稿未清除')
    return '文字+画+心情=期待，案头 2 只'
  })

  await check('seal-demo', '封匣（示例纸约）与自动回执', async () => {
    const btn = A.page.locator('button', { hasText: '封成纸匣' }).first()
    await see(btn, '封纸匣按钮')
    await btn.click()
    const modal = await see(A.page.locator('.modal').filter({ hasText: '封纸匣' }), '封纸匣弹层')
    await see(modal.locator('text=纸匣寄给了「凡几」'), '示例纸约封匣结果', 12000)
    const db = await readDB(A.page)
    const box = db.boxes.filter((b) => b.pact === demoId && b.dir === 'out').slice(-1)[0]
    need(box, '没有生成发件纸匣')
    need(box.notes.length === 2, `纸匣装了 ${box.notes.length} 只，应为 2`)
    const notes = db.notes.filter((n) => n.box === box.id)
    need(notes.every((n) => n.status === 'sent'), '封匣后纸笺状态不是 sent')
    await modal.locator('button', { hasText: '好' }).click()
    const replied = await until(async () => {
      const cur = await readDB(A.page)
      const ns = cur.notes.filter((n) => n.box === box.id)
      return ns.length === 2 && ns.every((n) => n.receipt && n.receipt.released && n.reply) ? ns : null
    }, '示例回执与背面回复', 15000)
    return `1 匣 2 只，回执 released，回复 ${replied.filter((n) => n.reply).length} 条`
  })

  let duo = null
  let duoNoteId = null
  let boxLink = ''
  let boxCode = ''

  await check('duo-create', '新建纸约并进入落笔', async () => {
    // 根路径现在是封面 Hero，纸约列表单独在 /#/pacts
    await goto(A.page, '/pacts')
    await see(A.page.locator('button', { hasText: '结一个纸约' }), '纸约列表')
    await A.page.locator('button', { hasText: '结一个纸约' }).first().click()
    const modal = await see(A.page.locator('.mask .modal').last(), '新纸约弹层')
    await modal.locator('input.input').first().fill('小乙')
    const make = modal.locator('button', { hasText: '生成邀请' })
    await until(async () => await make.isEnabled(), '生成邀请按钮可用', 8000)
    await make.click()
    await see(A.page.locator('button', { hasText: '去落笔' }), '邀请生成')
    await A.page.locator('button', { hasText: '去落笔' }).click()
    await see(A.page.locator('.dj-pad'), '新纸约落笔页')
    const db = await readDB(A.page)
    duo = db.pacts.find((p) => p.kind === 'duo')
    need(duo && duo.id, '新纸约没有落库')
    need(duo.peer === '小乙', `纸约对象=${duo.peer}`)
    need(duo.joined === false, '新纸约不应已接受')
    return `纸约 ${duo.id.slice(0, 6)}… / 小乙`
  })

  await check('duo-seal', '封匣生成链接与取件口令', async () => {
    need(duo, '前置：纸约未建立')
    await A.page.locator('.sheet textarea').fill('给你画了一张，收好。')
    let box = await padBox(A.page)
    await stroke(A.page, box, [[0.24, 0.25], [0.24, 0.68]])
    box = await padBox(A.page)
    await stroke(A.page, box, [[0.46, 0.2], [0.58, 0.38], [0.7, 0.2]])
    box = await padBox(A.page)
    await stroke(A.page, box, [[0.2, 0.78], [0.5, 0.78], [0.8, 0.78]])
    await A.page.locator('.dj-mood', { hasText: '期待' }).first().click()
    await A.page.waitForTimeout(300)
    await A.page.getByRole('button', { name: '折好，放上案头' }).click()
    await until(async () => (await A.page.locator('.sheet textarea').inputValue()) === '', '新纸约折好后清空文字', 15000)
    await until(async () => !(await readRaw(A.page, `fanji.draft.${duo.id}`)), '新纸约折完后清除草稿', 10000)
    await until(async () => (await A.page.locator('.shelf .item').count()) >= 1, '新纸约案头折物', 15000)
    const db0 = await readDB(A.page)
    const note = db0.notes.filter((n) => n.pact === duo.id && n.from === 'me' && n.status === 'draft').slice(-1)[0]
    need(note, '新纸约没有生成纸笺')
    duoNoteId = note.id
    await A.page.locator('button', { hasText: '封成纸匣' }).first().click()
    const modal = await see(A.page.locator('.modal').filter({ hasText: '封纸匣' }), '封纸匣弹层')
    const codeEl = await see(modal.locator('.share .code'), '取件口令', 15000)
    boxCode = ((await codeEl.textContent()) || '').trim()
    const linkEl = await see(modal.locator('.share .linkbox'), '纸匣链接')
    boxLink = ((await linkEl.textContent()) || '').trim()
    need(/^\d{6}$/.test(boxCode), `口令格式不对：${boxCode}`)
    need(/^https?:\/\/.+?\/#\/box\//.test(boxLink), `链接格式不对：${boxLink}`)
    const db = await readDB(A.page)
    const b = db.boxes.filter((x) => x.pact === duo.id && x.dir === 'out').slice(-1)[0]
    need(b && b.notes.includes(duoNoteId), '纸匣未包含刚折的纸笺')
    need(db.notes.find((n) => n.id === duoNoteId).status === 'sent', '封匣后状态不是 sent')
    await modal.locator('button', { hasText: '好' }).click()
    return `口令 ${boxCode}，链接 ${boxLink.slice(0, 48)}…`
  })

  const B = await newPage('B', { viewport: { width: 1280, height: 860 } })
  let recvPactId = null
  let recvNoteId = null

  await check('receive-claim', '另一浏览器凭口令接收纸匣', async () => {
    need(boxLink && boxCode, '前置：没有纸匣链接或口令')
    await B.page.goto(boxLink, { waitUntil: 'domcontentloaded' })
    await see(B.page.locator('text=有人给你封了一个纸匣'), '纸匣落地页')
    const codeInput = await see(B.page.locator('input.input.code'), '口令输入框')
    await codeInput.fill(boxCode)
    await B.page.locator('button', { hasText: '解开红绳' }).click()
    await see(B.page.locator('text=收下这一匣'), '口令解开后的收下按钮', 20000)
    const gate = B.page.locator('form').filter({ has: B.page.locator('input[placeholder="你的名字"]') })
    await gate.locator('input').fill('小乙')
    await gate.locator('button').click()
    await B.page.locator('button', { hasText: '收进我的橱柜' }).click()
    await B.page.waitForURL(/#\/p\/.+\/cabinet/, { timeout: 20000 })
    await see(B.page.locator('.cabinet .item'), '接收方橱柜折物')
    const db = await readDB(B.page)
    const p = db.pacts.find((x) => x.peer === '阿甲')
    need(p, '接收后没有建立纸约')
    recvPactId = p.id
    const n = db.notes.find((x) => x.from === 'peer')
    need(n, '接收后没有纸笺')
    recvNoteId = n.id
    need(n.drawing && n.drawing.s.length === 3, `收到的手绘笔画 ${n.drawing && n.drawing.s ? n.drawing.s.length : 0}，应为 3`)
    need(n.mood === 'hopeful', `收到的 mood=${n.mood}`)
    return `纸约 ${p.id.slice(0, 6)}…，收到 1 只（3 笔手绘，心情 hopeful）`
  })

  await check('open-replay', '拆封动画、手绘回放与背面回信', async () => {
    need(recvNoteId, '前置：未收到纸笺')
    await B.page.locator('.cabinet .item').first().click()
    await see(B.page.locator('.modal.letter'), '拆信弹层')
    const sheet = await see(B.page.locator('.letter .sheet-open'), '展开后的信纸', 15000)
    const body = (await sheet.textContent()) || ''
    need(body.includes('给你画了一张，收好。'), '信纸正文不完整')
    need(body.includes('期待'), '信纸没有显示纸笺心情')
    const paths = await B.page.locator('.letter .dj-view.dj-letter svg path').count()
    need(paths >= 3, `信纸手绘只有 ${paths} 条路径`)
    const replay = await see(B.page.locator('.letter .dj-replay'), '重播笔迹按钮')
    await replay.click()
    await B.page.waitForTimeout(400)
    const file = await shot(B.page, '03_拆封回放')
    const replyInput = B.page.locator('input[placeholder*="背面回一句"]')
    await replyInput.fill('收到你的画啦')
    await B.page.locator('button', { hasText: '写上' }).click()
    await see(B.page.locator('text=你在背面写了'), '背面回信成功')
    return `${file}；重播 ${paths} 条路径；回信已写`
  })

  await check('garden-drawinginfo', '放回纸庭并显示手绘信息', async () => {
    need(recvNoteId, '前置：未收到纸笺')
    await B.page.locator('button', { hasText: '放它去纸庭' }).click()
    await see(B.page.locator('.garden canvas'), '纸庭画布', 20000)
    const info = await see(B.page.locator('.garden .info'), '纸庭纸笺信息面板', 15000)
    const infoText = (await info.textContent()) || ''
    need(infoText.includes('给你画了一张'), '纸庭信息面板没有纸笺文字')
    const paths = await B.page.locator('.garden .info .dj-view svg path').count()
    need(paths >= 3, `纸庭信息面板手绘路径 ${paths} 条`)
    await sleep(6000)
    const raw = await B.page.evaluate((id) => localStorage.getItem(`fanji.garden.${id}`), recvPactId)
    need(raw, '纸庭未写入本地存档')
    const world = JSON.parse(raw)
    const ent = (world.ents || []).find((e) => e.note && e.note.id === recvNoteId)
    need(ent, '纸庭存档里找不到该纸笺实体')
    const moodApplied = Array.isArray(ent.c.tags) && ent.c.tags.includes('hopeful')
    need(moodApplied, 'applyMood 未把 hopeful 落到纸庭概念上')
    const missing = []
    if (ent.note.mood === undefined) missing.push('mood')
    if (ent.note.protected === undefined) missing.push('protected')
    if (ent.note.adventurous === undefined) missing.push('adventurous')
    if (missing.length) S.gardenGap = `纸庭实体已同步、applyMood 生效，但 NoteRef.${missing.join('/')} 尚未写入（按约定待主 Agent 接）`
    return `信息面板手绘 ${paths} 条路径；纸庭实体已同步；applyMood=hopeful 生效`
  })

  if (S.gardenGap) gap('garden-noteref', '纸庭 NoteRef 情绪/保护/冒险字段', S.gardenGap)

  await check('receipt', '发送方收到拆封回执与背面回复', async () => {
    need(duoNoteId, '前置：发送方纸笺未知')
    const got = await until(async () => {
      const db = await readDB(A.page)
      const n = db.notes.find((x) => x.id === duoNoteId)
      if (!n) return null
      return n.receipt && n.receipt.released && n.reply ? n : null
    }, '发送方回执/回复', 30000, 1000)
    return `receipt.released 已到，背面回复：${got.reply}`
  })

  await check('book-fav-search', '笺谱搜索与收藏过滤', async () => {
    need(recvPactId, '前置：接收方纸约未知')
    await goto(B.page, `/p/${recvPactId}/book`)
    await see(B.page.locator('.dj-book-bar'), '笺谱工具条')
    await B.page.locator('.subtabs button', { hasText: '收到的' }).click()
    await see(B.page.locator('.notes-list .nl'), '收到的列表')
    const search = B.page.locator('input[placeholder*="搜文字"]')
    await search.fill('收好')
    await until(async () => (await B.page.locator('.notes-list .nl').count()) === 1, '搜索「收好」命中 1 条', 8000)
    await search.fill('绝对没有这句')
    await see(B.page.locator('.notes-list .empty'), '搜索空态', 8000)
    need(((await B.page.locator('.notes-list .empty').textContent()) || '').includes('没有找到'), '搜索空态文案不对')
    await search.fill('')
    await B.page.waitForTimeout(300)
    const fav = B.page.locator('.notes-list .nl .dj-fav').first()
    await fav.click()
    need((await fav.getAttribute('class') || '').includes('on'), '收藏星标未点亮')
    await B.page.locator('.dj-book-bar button', { hasText: '收藏' }).click()
    await until(async () => (await B.page.locator('.notes-list .nl').count()) === 1, '收藏过滤只剩 1 条', 8000)
    return '搜索命中/空态正常；收藏后过滤为 1 条'
  })

  let exportPath = null

  await check('backup-export', '设置里导出备份', async () => {
    await goto(A.page, '/pacts')
    await see(A.page.locator('button', { hasText: '结一个纸约' }), '恢复桌面纸约列表')
    await A.page.locator('button.gear').click()
    const modal = await see(A.page.locator('.modal.settings'), '设置弹层')
    const [download] = await Promise.all([
      A.page.waitForEvent('download', { timeout: 20000 }),
      modal.locator('button', { hasText: '导出备份' }).click(),
    ])
    const name = download.suggestedFilename()
    need(/^凡几备份-.*\.json$/.test(name), `备份文件名不对：${name}`)
    exportPath = await download.path()
    need(exportPath && fs.existsSync(exportPath), '下载的备份文件不存在')
    const data = JSON.parse(fs.readFileSync(exportPath, 'utf8'))
    need(data.v === 1, `备份版本 ${data.v}`)
    need(data.profile && data.profile.name === '阿甲', '备份资料不对')
    need(Array.isArray(data.notes) && data.notes.length >= 3, '备份纸笺数量不对')
    need(typeof data.gardens === 'object', '备份缺少纸庭')
    await see(modal.locator('.settings-note.ok'), '导出成功提示')
    return `${name}，纸笺 ${data.notes.length} 张，纸约 ${data.pacts.length} 个`
  })

  await check('backup-bad-json', '坏 JSON 备份被拒绝且不改数据', async () => {
    need(exportPath, '前置：导出未成功')
    const before = await readDB(A.page)
    const input = A.page.locator('.settings input[type=file]')
    await input.setInputFiles({ name: '坏备份.json', mimeType: 'application/json', buffer: Buffer.from('{ 这不是 JSON') })
    const note = await see(A.page.locator('.settings-note.bad'), '坏 JSON 提示', 10000)
    need(((await note.textContent()) || '').includes('不是一个 JSON 备份文件'), '坏 JSON 提示文案不对')
    const after = await readDB(A.page)
    need(after.notes.length === before.notes.length && after.pacts.length === before.pacts.length, '坏备份后本机数据被改动')
    need(!(await A.page.locator('.import-preview').count()), '坏备份不应出现预览')
    return '提示准确，纸笺/纸约数量未变，无预览'
  })

  await check('backup-bad-drawing', '坏手绘备份被拒绝且不改数据', async () => {
    const before = await readDB(A.page)
    const payload = {
      v: 1,
      profile: null,
      pacts: [{ id: 'p1', key: 'k1', peer: '测试', kind: 'duo', created: 1, seed: 1 }],
      notes: [{ id: 'n1', pact: 'p1', from: 'me', author: '测试', text: '', phrase: '纸', paper: 'plain', created: 1, status: 'sent', drawing: { v: 1, s: '坏掉' } }],
      boxes: [],
      gardens: {},
    }
    await A.page.locator('.settings input[type=file]').setInputFiles({
      name: '坏手绘.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(payload)),
    })
    const note = await see(A.page.locator('.settings-note.bad'), '坏手绘提示', 10000)
    const txt = (await note.textContent()) || ''
    need(txt.includes('手绘格式不对'), `坏手绘提示不准确：${txt}`)
    need(txt.includes('没有改动'), '未声明本机数据未改动')
    const after = await readDB(A.page)
    need(after.notes.length === before.notes.length && after.pacts.length === before.pacts.length, '坏手绘备份后数据被改动')
    return '拒绝理由含手绘格式，数据未变'
  })

  await check('backup-valid-preview', '正常备份可通过校验预览', async () => {
    need(exportPath, '前置：导出未成功')
    const prev = A.page.locator('.settings-note').last()
    const prevTxt = (await prev.textContent().catch(() => '')) || ''
    await A.page.locator('.settings input[type=file]').setInputFiles(exportPath)
    const state = await until(async () => {
      const n = A.page.locator('.settings-note').last()
      if (!(await n.count())) return null
      const txt = (await n.textContent()) || ''
      if (!txt || txt === prevTxt) return null
      return { cls: (await n.getAttribute('class')) || '', txt }
    }, '正常备份校验结果', 15000)
    need(state.cls.includes('ok'), `正常导出备份被拒绝：${state.txt}（导出里的示例纸约 key 为空，parseBackup 要求 key 非空）`)
    need(state.txt.includes('校验通过'), '正常备份未提示校验通过')
    const preview = await see(A.page.locator('.import-preview'), '备份预览')
    const txt = (await preview.textContent()) || ''
    need(txt.includes('手绘'), '预览缺少手绘统计')
    await preview.locator('button', { hasText: '取消' }).click()
    await gone(A.page.locator('.import-preview'), '备份预览')
    await A.page.locator('.settings .x').click()
    return '校验通过、显示统计，取消后不落库'
  })

  await check('layout-1280', '桌面 1280 无水平溢出', async () => {
    need(duo && duo.id, '前置：纸约未建立')
    await goto(A.page, '/')
    await see(A.page.locator('.hero'), '桌面封面 Hero')
    const a = await assertNoOverflow(A.page, '桌面首页')
    await goto(A.page, '/pacts')
    await see(A.page.locator('button', { hasText: '结一个纸约' }), '桌面纸约列表')
    const p = await assertNoOverflow(A.page, '桌面纸约列表')
    await goto(A.page, `/p/${duo.id}/write`)
    await see(A.page.locator('.dj-pad'), '桌面落笔')
    const b = await assertNoOverflow(A.page, '桌面落笔')
    return `${a}；${p}；${b}`
  })

  S.m390 = await setupMobile('m390', 390, 844)
  await check('layout-390', '手机 390 无水平溢出', async () => {
    const home = await assertNoOverflow(S.m390.page, '390 首页')
    await see(S.m390.page.locator('.bottom-nav'), '390 底部导航')
    const write = await assertNoOverflow(S.m390.page, '390 落笔')
    return `${home}；${write}`
  })

  await check('touch-390', '手机 390 真实触摸手绘', async () => {
    const box = await padBox(S.m390.page)
    await touchStroke(S.m390.cdp, box, [[0.2, 0.2], [0.3, 0.5], [0.4, 0.2]])
    const box2 = await padBox(S.m390.page)
    await touchStroke(S.m390.cdp, box2, [[0.55, 0.35], [0.7, 0.65], [0.85, 0.35]])
    await S.m390.page.waitForTimeout(500)
    const raw = await readRaw(S.m390.page, `fanji.draft.${S.m390.demo.id}`)
    need(raw, '触摸后没有自动草稿')
    const d = JSON.parse(raw)
    need(d.drawing && d.drawing.s.length >= 2, `触摸手绘笔画 ${d.drawing && d.drawing.s ? d.drawing.s.length : 0}，应≥2`)
    const paths = await S.m390.page.locator('.dj-pad .dj-svg path').count()
    need(paths >= 2, `触摸后画板只有 ${paths} 条路径`)
    await S.m390.page.waitForTimeout(3800)
    await S.m390.page.locator('.dj-pad').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await S.m390.page.waitForTimeout(400)
    const file = await shot(S.m390.page, '04_手机390落笔')
    return `${file}；${d.drawing.s.length} 笔`
  })
  await closeMobile(S.m390)

  S.m360 = await setupMobile('m360', 360, 800)
  await check('layout-360', '手机 360 无水平溢出', async () => {
    const home = await assertNoOverflow(S.m360.page, '360 首页')
    const write = await assertNoOverflow(S.m360.page, '360 落笔')
    return `${home}；${write}`
  })

  await check('touch-360', '手机 360 真实触摸手绘', async () => {
    const box = await padBox(S.m360.page)
    await touchStroke(S.m360.cdp, box, [[0.2, 0.3], [0.4, 0.6], [0.6, 0.3], [0.8, 0.6]])
    await S.m360.page.waitForTimeout(500)
    const raw = await readRaw(S.m360.page, `fanji.draft.${S.m360.demo.id}`)
    need(raw, '触摸后没有自动草稿')
    const d = JSON.parse(raw)
    need(d.drawing && d.drawing.s.length >= 1, '360 触摸没有产生笔画')
    return `${d.drawing.s.length} 笔触摸笔迹已入草稿`
  })
  await closeMobile(S.m360)

  await A.ctx.close()
  await B.ctx.close()
}

function summary() {
  const pass = R.filter((r) => r.status === 'PASS')
  const fail = R.filter((r) => r.status === 'FAIL')
  const gaps = R.filter((r) => r.status === 'GAP')
  console.log('\n================ 回归结果 ================')
  for (const r of R) console.log(`${r.status === 'PASS' ? 'PASS' : r.status === 'FAIL' ? 'FAIL' : 'GAP '} ${r.title}${r.detail ? ` — ${r.detail}` : ''}`)
  console.log(`\n合计：PASS ${pass.length} / FAIL ${fail.length} / GAP ${gaps.length}`)
  if (S.pageErrors.length) console.log(`\n页面运行时错误（${S.pageErrors.length}）：\n${S.pageErrors.join('\n')}`)
  if (S.consoleErrors.length) console.log(`\n控制台 error（${S.consoleErrors.length}）：\n${S.consoleErrors.slice(0, 12).join('\n')}`)
  if (S.netHints.length) console.log(`\n外部资源提示（${S.netHints.length}，不计失败）：\n${S.netHints.slice(0, 5).join('\n')}`)
  console.log('\nJSON ' + JSON.stringify({ base: BASE, results: R, pageErrors: S.pageErrors, consoleErrors: S.consoleErrors, netHints: S.netHints }, null, 2))
  return fail.length + S.pageErrors.length
}

let exitCode = 0
try {
  await main()
} catch (e) {
  console.error('\n整体执行失败：', e)
  record('run', '整体执行', 'FAIL', e instanceof Error ? e.message : String(e), 0)
  exitCode = 1
} finally {
  if (browser) await browser.close().catch(() => {})
  if (fallbackServer) {
    try { fallbackServer.kill() } catch {}
  }
  const failed = summary()
  if (failed > 0) exitCode = 1
}
process.exit(exitCode)
