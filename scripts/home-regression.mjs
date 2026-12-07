// 首页/纸约 新旧回归：封面（Hero）恢复 + 纸约列表单独路由 + 原有折纸/纸庭/纸匣/双人/备份功能不丢
// 约定：根路径 /#/ = 封面 Hero（未登录可开始折第一只）；纸约列表 = /#/pacts
// 服务：默认 5178，可用 FANJI_URL 覆盖；5178 不可用时在当前工程以 5186 启动（不动用户进程）
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const SHOT_DIR = path.resolve(process.cwd(), '../截图')
const START_BASE = (process.env.FANJI_URL || 'http://localhost:5178').replace(/\/$/, '')
let BASE = START_BASE
let fallbackServer = null
let browser = null

const R = []
const S = { pageErrors: [], consoleErrors: [], netHints: [], base: '', notes: '' }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const record = (id, title, status, detail, ms) => R.push({ id, title, status, detail, ms })
const need = (cond, msg) => { if (!cond) throw new Error(msg) }

async function withTimeout(promise, ms, label) {
  let timer
  const guard = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`超时 ${ms}ms：${label}`)), ms) })
  try { return await Promise.race([promise, guard]) } finally { clearTimeout(timer) }
}

async function check(id, title, fn, timeout = 120000) {
  const t0 = Date.now()
  console.log(`\n▶ ${id} ${title}`)
  try {
    const detail = await withTimeout(Promise.resolve().then(fn), timeout, id)
    record(id, title, 'PASS', detail || '', Date.now() - t0)
    console.log(`  PASS ${detail || ''} (${Date.now() - t0}ms)`.trimEnd())
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    record(id, title, 'FAIL', msg, Date.now() - t0)
    console.log(`  FAIL ${msg} (${Date.now() - t0}ms)`)
  }
}

function gap(id, title, detail) {
  record(id, title, 'GAP', detail, 0)
  console.log(`  GAP  ${detail}`)
}

async function see(locator, what, timeout = 15000) {
  try { await locator.first().waitFor({ state: 'visible', timeout }); return locator.first() } catch { throw new Error(`等待可见失败：${what}`) }
}

async function gone(locator, what, timeout = 10000) {
  try { await locator.first().waitFor({ state: 'hidden', timeout }) } catch { throw new Error(`等待消失失败：${what}`) }
}

async function until(fn, label, timeout = 25000, every = 400) {
  const end = Date.now() + timeout
  let last = null
  while (Date.now() < end) {
    try { const v = await fn(); if (v) return v } catch (e) { last = e }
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

// 钩住 canvas 的 scale / translate 参数，便于对「缩放 / 拖动」做真断言（不涉及源码改动）
const CANVAS_HOOK = () => {
  window.__fx = { sc: [], tx: [] }
  const proto = CanvasRenderingContext2D.prototype
  const sc = proto.scale
  const tr = proto.translate
  proto.scale = function (a, b) {
    try { if (Number.isFinite(a) && a > 0) { const l = window.__fx.sc; l.push(a); if (l.length > 60000) l.splice(0, 30000) } } catch {}
    return sc.call(this, a, b)
  }
  proto.translate = function (a, b) {
    try { if (Number.isFinite(a)) { const l = window.__fx.tx; l.push(a); if (l.length > 60000) l.splice(0, 30000) } } catch {}
    return tr.call(this, a, b)
  }
}

async function newPage(tag, options) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...options })
  await ctx.addInitScript(CANVAS_HOOK)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.setDefaultNavigationTimeout(25000)
  watch(page, tag)
  return { ctx, page }
}

const goto = (page, hash = '/') => page.goto(`${BASE}/#${hash}`, { waitUntil: 'domcontentloaded' })

async function readDB(page) {
  return page.evaluate(() => { try { return JSON.parse(localStorage.getItem('fanji.v1') || 'null') } catch { return null } })
}

async function register(page, name) {
  await goto(page, '/')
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
  await page.waitForTimeout(160)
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
  return `${label} ${info.vw}px 无水平溢出`
}

async function canvasInk(page, sel = '.hero canvas') {
  return page.evaluate((s) => {
    const c = document.querySelector(s)
    if (!c) return null
    const ctx = c.getContext('2d')
    if (!ctx) return null
    const d = ctx.getImageData(0, 0, c.width, c.height).data
    let ink = 0
    for (let i = 3; i < d.length; i += 4 * 61) if (d[i] > 8) ink++
    return { w: c.width, h: c.height, ink }
  }, sel)
}

const pct = (arr, p) => { if (!arr.length) return null; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * p))] }

async function fxReset(page) {
  await page.evaluate(() => { window.__fx.sc.length = 0; window.__fx.tx.length = 0 })
}

async function fxRead(page) {
  return page.evaluate(() => ({
    sc: window.__fx.sc.slice(-8000),
    tx: window.__fx.tx.slice(-8000),
  }))
}

// 找一个没有折物的画布点（点击后不弹信息面板），用于测真正的空白拖动平移
async function findEmptyPoint(page, box) {
  const xs = [0.15, 0.35, 0.55, 0.75, 0.9]
  const ys = [0.3, 0.45, 0.6, 0.72]
  for (const fy of ys) {
    for (const fx of xs) {
      const x = box.x + box.width * fx
      const y = box.y + box.height * fy
      await page.mouse.click(x, y)
      await page.waitForTimeout(120)
      const info = page.locator('.garden .info')
      if (!(await info.count())) return [x, y]
      await info.locator('button', { hasText: '×' }).click().catch(() => {})
      await page.waitForTimeout(80)
    }
  }
  return null
}

async function measure(page, ms = 800) {
  await fxReset(page)
  await page.waitForTimeout(ms)
  const { sc, tx } = await fxRead(page)
  return { scN: sc.length, sc50: pct(sc, 0.5), sc90: pct(sc, 0.9), txN: tx.length, tx50: pct(tx, 0.5) }
}

async function ping(base) {
  try { const r = await fetch(`${base}/api/ping`); return r.ok } catch { return false }
}

async function ensureBase() {
  if (await ping(BASE)) return
  console.log(`主服务 ${BASE}/api/ping 不可用，在 5186 启动本工程服务（不动用户进程）`)
  fallbackServer = spawn(process.execPath, ['server/server.mjs'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '5186' },
    stdio: 'ignore',
    windowsHide: true,
  })
  BASE = 'http://localhost:5186'
  const end = Date.now() + 15000
  while (Date.now() < end) { if (await ping(BASE)) return; await sleep(400) }
  throw new Error('无法在 5186 启动本工程服务')
}

async function shot(page, name) {
  fs.mkdirSync(SHOT_DIR, { recursive: true })
  const file = path.join(SHOT_DIR, name)
  await page.screenshot({ path: file, fullPage: false })
  return file
}

async function main() {
  await ensureBase()
  S.base = BASE
  console.log(`使用 ${BASE}，工程目录 ${process.cwd()}`)
  need(fs.existsSync(CHROME), `找不到本机 Chrome：${CHROME}`)
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run', '--no-default-browser-check'] })

  const G = await newPage('guest', { viewport: { width: 1280, height: 860 } })

  await check('guest-hero', '未登录根路径可见封面 Hero', async () => {
    await goto(G.page, '/')
    const hero = await see(G.page.locator('.hero'), '封面 Hero')
    const box = await hero.boundingBox()
    need(box && box.height > 240, `Hero 高度 ${box ? Math.round(box.height) : 0}px 过小`)
    const h1 = (await G.page.locator('.hero h1').textContent()) || ''
    need(h1.includes('凡几'), `Hero 主标题不含「凡几」：${h1}`)
    need(((await G.page.locator('.hero .sub').textContent()) || '').includes('想你一次'), 'Hero 副标题不对')
    await see(G.page.locator('button', { hasText: '开始折第一只' }), '开始折第一只按钮')
    await see(G.page.locator('button', { hasText: '先去试纸台玩玩' }), '试纸台按钮')
    await G.page.waitForTimeout(700)
    const ink = await canvasInk(G.page)
    need(ink && ink.w > 300 && ink.h > 300, `封面画布尺寸异常 ${ink ? `${ink.w}x${ink.h}` : '无画布'}`)
    need(ink.ink >= 6, `封面画布没有画出折物（采样墨水点 ${ink.ink}）`)
    const navPacts = await G.page.locator('.tabs button', { hasText: '纸约' }).count()
    need(navPacts === 0, '未登录不应出现「纸约」导航')
    need(!(await readDB(G.page)), '未登录上下文不应有资料')
    return `Hero 高 ${Math.round(box.height)}px，画布 ${ink.w}x${ink.h} 有折物，唯一入口=开始折第一只`
  })

  await check('guest-pacts-fallback', '未登录直接访问 /#/pacts 仍回到封面', async () => {
    await goto(G.page, '/pacts')
    await see(G.page.locator('.hero'), '未登录 /#/pacts 的封面')
    await see(G.page.locator('button', { hasText: '开始折第一只' }), '未登录开始按钮')
    need((await G.page.locator('.pacts').count()) === 0, '未登录不应看到纸约列表')
    return '/#/pacts 未登录时回落到封面，旧「开始折第一只」流程保留'
  })

  const A = await newPage('A', { viewport: { width: 1280, height: 860 } })
  let demo = null

  await check('named-hero-logo', '留名后点 logo 仍回封面且数据不丢', async () => {
    demo = await register(A.page, '恢复甲')
    const before = await readDB(A.page)
    const beforeNotes = before.notes.length
    await A.page.locator('button.logo').click()
    await A.page.waitForFunction(() => location.hash === '#/' || location.hash === '', null, { timeout: 10000 })
    const hero = await see(A.page.locator('.hero'), '留名后封面 Hero')
    const box = await hero.boundingBox()
    need(box && box.height > 240, '留名后 Hero 高度异常')
    await see(A.page.locator('button', { hasText: '打开我的纸约' }), '留名后的「打开我的纸约」按钮')
    const welcome = await see(A.page.locator('.home-welcome'), '留名后的欢迎面板')
    const wt = (await welcome.textContent()) || ''
    need(wt.includes('恢复甲'), '欢迎面板没有显示名字')
    need(wt.includes('封面一直在这里'), '欢迎面板没有「封面一直在这里」提示')
    const after = await readDB(A.page)
    need(after.profile.name === '恢复甲', '点 logo 后资料被改动')
    need(after.notes.length === beforeNotes, `点 logo 后纸笺数量变化 ${beforeNotes}→${after.notes.length}`)
    need(after.pacts.length === before.pacts.length, '点 logo 后纸约数量变化')
    return `logo→/#/ 仍见 Hero，欢迎面板含名字，纸笺 ${after.notes.length} 张未变`
  })

  await check('named-hero-nav', '首页/纸约导航互切不丢封面', async () => {
    const nav = A.page.locator('.tabs')
    await nav.locator('button', { hasText: '纸约' }).click()
    await A.page.waitForURL(/#\/pacts/, { timeout: 10000 })
    await see(A.page.locator('.pacts'), '纸约列表')
    need((await nav.locator('button', { hasText: '纸约' }).getAttribute('aria-current')) === 'page', '纸约导航未高亮')
    await nav.locator('button', { hasText: '首页' }).click()
    await A.page.waitForURL(/#\/?$/, { timeout: 10000 })
    await see(A.page.locator('.hero'), '返回后的封面 Hero')
    need((await nav.locator('button', { hasText: '首页' }).getAttribute('aria-current')) === 'page', '首页导航未高亮')
    return '纸约→首页 往返均可见对应页面，aria-current 正确'
  })

  await check('refresh-cover', '刷新 /#/ 封面仍在（不清数据）', async () => {
    const before = await readDB(A.page)
    await A.page.reload({ waitUntil: 'domcontentloaded' })
    await see(A.page.locator('.hero'), '刷新后的封面 Hero')
    need(/^#\/?$/.test(new URL(A.page.url()).hash) || A.page.url().endsWith('/#/'), `刷新后地址跳转到了 ${A.page.url()}`)
    await A.page.waitForTimeout(700)
    const ink = await canvasInk(A.page)
    need(ink && ink.ink >= 6, `刷新后封面画布没有折物（${ink ? ink.ink : '无'}）`)
    await see(A.page.locator('button', { hasText: '打开我的纸约' }), '刷新后「打开我的纸约」')
    const after = await readDB(A.page)
    need(after && after.profile.name === '恢复甲', '刷新后资料丢失')
    need(after.notes.length === before.notes.length && after.pacts.length === before.pacts.length, '刷新后数据被改动')
    const file = await shot(A.page, '恢复_首页_桌面.png')
    return `${file}；刷新后 Hero 与资料都在（纸笺 ${after.notes.length} 张）`
  })

  await check('pacts-list-old', '纸约入口仍是旧列表（新建/邀请/自我）', async () => {
    await goto(A.page, '/pacts')
    await see(A.page.locator('.pacts'), '纸约列表')
    const db = await readDB(A.page)
    const cards = await A.page.locator('.pacts .pact').count()
    need(cards === db.pacts.length, `列表卡片 ${cards} 张，本地纸约 ${db.pacts.length} 个`)
    const listText = (await A.page.locator('.pacts').textContent()) || ''
    need(listText.includes('示例纸约'), '列表里缺少示例纸约（旧列表内容）')
    const file = await shot(A.page, '恢复_纸约.png')
    const btn = await see(A.page.locator('button', { hasText: '结一个纸约' }), '新建纸约按钮')
    await btn.click()
    const modal = await see(A.page.locator('.mask .modal').last(), '新建纸约弹层')
    const make = modal.locator('button', { hasText: '生成邀请' })
    need(!(await make.isEnabled()), '未填名字时「生成邀请」不应可用')
    await modal.locator('input.input').first().fill('小七')
    await until(async () => await make.isEnabled(), '生成邀请按钮可用', 8000)
    await make.click()
    const link = ((await (await see(modal.locator('.share .linkbox'), '邀请链接')).textContent()) || '').trim()
    need(/\/#\/j\//.test(link), `邀请链接格式不对：${link}`)
    await A.page.keyboard.press('Escape')
    await gone(A.page.locator('.mask .modal'), '新建纸约弹层', 8000)
    const afterPacts = (await readDB(A.page)).pacts.length
    need(afterPacts === db.pacts.length + 1, `生成邀请后纸约数 ${afterPacts}，应为 ${db.pacts.length + 1}`)
    return `${file}；卡片 ${cards} 张含示例纸约，邀请链接已生成，纸约 +1`
  })

  await check('pacts-self', '「写给未来的自己」仍可建自我纸约', async () => {
    const before = await readDB(A.page)
    await goto(A.page, '/pacts')
    await A.page.locator('button', { hasText: '结一个纸约' }).first().click()
    const modal = await see(A.page.locator('.mask .modal').last(), '新建纸约弹层')
    await modal.locator('button', { hasText: '写给未来的自己' }).click()
    await A.page.waitForURL(/#\/p\/.+\/write/, { timeout: 15000 })
    await see(A.page.locator('.dj-pad'), '自我纸约落笔页')
    const db = await readDB(A.page)
    const self = db.pacts.filter((p) => p.kind === 'self')
    need(self.length >= 1, '没有生成自我纸约')
    const cur = db.pacts[db.pacts.length - 1]
    need(cur.kind === 'self', `最后建立的纸约类型=${cur.kind}，应为 self`)
    need(db.pacts.length === before.pacts.length + 1, '自我纸约数量不匹配')
    return `自我纸约 ${cur.id.slice(0, 6)}…，peer=${cur.peer}`
  })

  await check('cabinet-unfold', '原橱柜点击可拆封展开', async () => {
    await goto(A.page, `/p/${demo.id}/cabinet`)
    const items = await see(A.page.locator('.cabinet .item'), '橱柜折物')
    const n = await A.page.locator('.cabinet .item').count()
    need(n > 0, '示例橱柜为空')
    await items.click()
    const modal = await see(A.page.locator('.modal.letter'), '拆信弹层', 20000)
    const sheet = await see(A.page.locator('.letter .sheet-open'), '展开后的信纸', 20000)
    const txt = (await sheet.textContent()) || ''
    need(txt.length > 4, '信纸内容为空')
    await A.page.keyboard.press('Escape')
    await gone(A.page.locator('.modal.letter'), '拆信弹层', 10000)
    return `橱柜 ${n} 只，拆封后信纸 ${txt.trim().slice(0, 16).replace(/\s+/g, ' ')}…，Esc 可合上`
  })

  await check('garden-tools-drag-zoom', '纸庭工具/拖动/缩放/图鉴仍在', async () => {
    await goto(A.page, `/p/${demo.id}/garden`)
    await see(A.page.locator('.garden canvas'), '纸庭画布', 25000)
    const tl = ((await A.page.locator('.hud.tl').textContent()) || '').trim()
    need(/图鉴\s*\d+/.test(tl), `图鉴计数缺失：${tl}`)
    const tools = A.page.locator('.hud.bl .tools button')
    const toolN = await tools.count()
    need(toolN >= 10, `纸庭工具只有 ${toolN} 个`)
    await tools.filter({ hasText: '下雨' }).click()
    need(((await tools.filter({ hasText: '下雨' }).getAttribute('class')) || '').includes('on'), '下雨工具未选中')
    await tools.filter({ hasText: '拿起' }).click()

    await A.page.waitForTimeout(600)
    const box = await A.page.locator('.garden canvas').boundingBox()
    need(box && box.width > 200, '纸庭画布尺寸异常')
    await A.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    // 先缩到最小当基准，再放大，避免落在缩放上限附近导致比例被截断
    for (let i = 0; i < 4; i++) { await A.page.mouse.wheel(0, 420); await A.page.waitForTimeout(90) }
    await A.page.waitForTimeout(400)
    const base = await measure(A.page, 800)
    need(base.scN > 50, `画布绘制调用过少（${base.scN}），无法判断缩放`)
    need(base.sc90 && base.sc90 > 0.3, `缩小后画布没有绘制（p90 ${base.sc90}）`)
    for (let i = 0; i < 5; i++) { await A.page.mouse.wheel(0, -420); await A.page.waitForTimeout(90) }
    await A.page.waitForTimeout(400)
    const zoomIn = await measure(A.page, 800)
    need(zoomIn.sc90 && zoomIn.sc90 > base.sc90 * 1.45, `滚轮放大无效：缩放系数中位 p90 ${base.sc90?.toFixed(2)}→${zoomIn.sc90?.toFixed(2)}`)
    for (let i = 0; i < 5; i++) { await A.page.mouse.wheel(0, 420); await A.page.waitForTimeout(90) }
    await A.page.waitForTimeout(400)
    const zoomOut = await measure(A.page, 800)
    need(zoomOut.sc50 && zoomIn.sc50 && zoomOut.sc50 < zoomIn.sc50 * 0.85, `滚轮缩小无效：${zoomIn.sc50?.toFixed(2)}→${zoomOut.sc50?.toFixed(2)}`)
    need(zoomOut.sc50 && base.sc50 && Math.abs(zoomOut.sc50 - base.sc50) <= base.sc50 * 0.35, `缩放不可逆：最小 ${base.sc50?.toFixed(2)}，还原后 ${zoomOut.sc50?.toFixed(2)}`)

    const empty = await findEmptyPoint(A.page, box)
    need(empty, '找不到空白画布点，无法测拖动平移')
    await fxReset(A.page)
    await A.page.waitForTimeout(500)
    const txPre = (await fxRead(A.page)).tx
    const txBaseNow = pct(txPre, 0.5)
    await A.page.mouse.move(empty[0], empty[1])
    await A.page.mouse.down()
    await A.page.mouse.move(empty[0] - 180, empty[1], { steps: 12 })
    await A.page.mouse.up()
    await A.page.waitForTimeout(300)
    const pan = await measure(A.page, 800)
    need(pan.tx50 !== null && txBaseNow !== null, '拖动后没有绘制数据')
    const panShift = Math.abs(pan.tx50 - txBaseNow)
    need(panShift > 40, `空白拖动没有平移纸庭：位移 ${panShift.toFixed(1)}px`)

    await see(A.page.locator('.garden canvas'), '交互后的纸庭画布')
    need((await A.page.locator('.hud.tl').textContent() || '').includes('图鉴'), '交互后图鉴 HUD 消失')
    return `工具 ${toolN} 个可切换；缩放 p90 ${base.sc90?.toFixed(2)}→${zoomIn.sc90?.toFixed(2)}→${zoomOut.sc50?.toFixed(2)}；平移 ${panShift.toFixed(0)}px`
  })

  await check('book-codex', '笺谱反应图鉴/日记/收藏过滤仍在', async () => {
    await goto(A.page, `/p/${demo.id}/book`)
    await see(A.page.locator('.dj-book-bar'), '笺谱工具条')
    await A.page.locator('.subtabs button', { hasText: '反应图鉴' }).click()
    const codex = await see(A.page.locator('.codex'), '反应图鉴面板', 12000)
    const codexTxt = ((await codex.textContent()) || '').trim()
    need(codexTxt.length > 0, '反应图鉴为空')
    await A.page.locator('.subtabs button', { hasText: '纸庭日记' }).click()
    await see(A.page.locator('.diary, .paper.empty').first(), '纸庭日记面板', 12000)
    const favBtn = A.page.locator('.dj-book-bar .dj-btn', { hasText: '收藏' })
    await favBtn.click()
    need(((await favBtn.getAttribute('class')) || '').includes('on'), '收藏过滤按钮未点亮')
    await favBtn.click()
    need(!((await favBtn.getAttribute('class')) || '').includes('on'), '收藏过滤按钮未取消')
    return `反应图鉴 ${codexTxt.slice(0, 18).replace(/\s+/g, ' ')}…，日记可开，收藏过滤可切换`
  })

  await check('text-seal-and-emotion', '文字+手绘+情绪纸笺仍可封匣', async () => {
    const typed = '恢复回归：这张有字也有画。'
    await goto(A.page, `/p/${demo.id}/write`)
    await see(A.page.locator('.dj-pad'), '落笔画板')
    await A.page.locator('.sheet textarea').fill(typed)
    const box = await padBox(A.page)
    await stroke(A.page, box, [[0.22, 0.26], [0.3, 0.6], [0.4, 0.3]])
    await A.page.locator('.dj-mood', { hasText: '期待' }).first().click()
    need((await A.page.locator('.dj-mood.on').textContent()) === '期待', '心情未选中「期待」')
    await A.page.getByRole('button', { name: '折好，放上案头' }).click()
    await until(async () => (await A.page.locator('.sheet textarea').inputValue()) === '', '折好后清空文字', 15000)
    const db0 = await readDB(A.page)
    const note = db0.notes.filter((n) => n.pact === demo.id && n.from === 'me' && n.status === 'draft').slice(-1)[0]
    need(note && note.text === typed, '找不到刚折的文字纸笺')
    need(note.drawing && note.drawing.s.length === 1, `手绘笔画 ${note.drawing && note.drawing.s ? note.drawing.s.length : 0}，应为 1`)
    need(note.mood === 'hopeful', `心情=${note.mood}，应为 hopeful`)
    await A.page.locator('button', { hasText: '封成纸匣' }).first().click()
    const modal = await see(A.page.locator('.modal').filter({ hasText: '封纸匣' }), '封纸匣弹层')
    await see(modal.locator('text=纸匣寄给了「凡几」'), '示例纸约封匣结果', 15000)
    const db1 = await readDB(A.page)
    const boxRec = db1.boxes.filter((b) => b.pact === demo.id && b.dir === 'out').slice(-1)[0]
    need(boxRec && boxRec.notes.includes(note.id), '封匣没有带走这张纸笺')
    need(db1.notes.find((n) => n.id === note.id).status === 'sent', '封匣后状态不是 sent')
    await modal.locator('button', { hasText: '好' }).click()
    return `文字「${typed.slice(0, 8)}…」+1 笔手绘+期待，已封匣（${boxRec.notes.length} 只）`
  })

  // ---------- 双人：错误口令 / 正确接收 / 回信 / 回执 ----------
  const B = await newPage('B', { viewport: { width: 1280, height: 860 } })
  let duoId = null
  let duoNoteId = null
  let boxCode = ''
  let boxLink = ''
  let recvPactId = null

  await check('duo-wrong-code', '错误取件口令被拒绝', async () => {
    await goto(A.page, '/pacts')
    await A.page.locator('button', { hasText: '结一个纸约' }).first().click()
    const modal = await see(A.page.locator('.mask .modal').last(), '新建纸约弹层')
    await modal.locator('input.input').first().fill('小乙')
    const make = modal.locator('button', { hasText: '生成邀请' })
    await until(async () => await make.isEnabled(), '生成邀请按钮可用', 8000)
    await make.click()
    await see(modal.locator('.share .linkbox'), '邀请链接')
    await modal.locator('button', { hasText: '去落笔' }).click()
    await see(A.page.locator('.dj-pad'), '新纸约落笔页')
    const db0 = await readDB(A.page)
    const duo = db0.pacts.find((p) => p.kind === 'duo' && p.peer === '小乙')
    need(duo && duo.id, '新纸约没有落库')
    duoId = duo.id
    await A.page.locator('.sheet textarea').fill('恢复回归：给你画了一张。')
    const box = await padBox(A.page)
    await stroke(A.page, box, [[0.24, 0.25], [0.24, 0.7]])
    await A.page.getByRole('button', { name: '折好，放上案头' }).click()
    await until(async () => (await A.page.locator('.sheet textarea').inputValue()) === '', '新纸约折好后清空文字', 15000)
    await until(async () => (await A.page.locator('.shelf .item').count()) >= 1, '新纸约案头折物', 15000)
    const db1 = await readDB(A.page)
    const note = db1.notes.filter((n) => n.pact === duoId && n.from === 'me' && n.status === 'draft').slice(-1)[0]
    need(note, '新纸约没有生成纸笺')
    duoNoteId = note.id
    await A.page.locator('button', { hasText: '封成纸匣' }).first().click()
    const share = await see(A.page.locator('.modal').filter({ hasText: '封纸匣' }), '封纸匣弹层')
    boxCode = (((await (await see(share.locator('.share .code'), '取件口令', 15000)).textContent()) || '')).trim()
    boxLink = (((await (await see(share.locator('.share .linkbox'), '纸匣链接')).textContent()) || '')).trim()
    need(/^\d{6}$/.test(boxCode), `口令格式不对：${boxCode}`)
    need(/^https?:\/\/.+?\/#\/box\//.test(boxLink), `链接格式不对：${boxLink}`)
    await share.locator('button', { hasText: '好' }).click()

    await B.page.goto(boxLink, { waitUntil: 'domcontentloaded' })
    await see(B.page.locator('text=有人给你封了一个纸匣'), '纸匣落地页')
    await B.page.locator('input.input.code').fill('000000')
    await B.page.locator('button', { hasText: '解开红绳' }).click()
    await see(B.page.locator('text=口令不对'), '错误口令提示', 12000)
    need((await B.page.locator('button', { hasText: '收进我的橱柜' }).count()) === 0, '错误口令后仍能收下纸匣')
    return `口令 ${boxCode}；错填 000000 被拒且不能收下`
  })

  await check('duo-receive-reply', '正确口令接收/回信/放纸庭', async () => {
    need(boxLink && boxCode, '前置：纸匣未生成')
    await B.page.locator('input.input.code').fill(boxCode)
    await B.page.locator('button', { hasText: '解开红绳' }).click()
    await see(B.page.locator('text=收下这一匣'), '口令解开后的收下按钮', 20000)
    const gate = B.page.locator('form').filter({ has: B.page.locator('input[placeholder="你的名字"]') })
    await gate.locator('input').fill('小乙')
    await gate.locator('button').click()
    await B.page.locator('button', { hasText: '收进我的橱柜' }).click()
    await B.page.waitForURL(/#\/p\/.+\/cabinet/, { timeout: 20000 })
    const items = await see(B.page.locator('.cabinet .item'), '接收方橱柜折物')
    const db = await readDB(B.page)
    const p = db.pacts.find((x) => x.peer === '恢复甲')
    need(p, '接收后没有建立纸约')
    recvPactId = p.id
    const n = db.notes.find((x) => x.from === 'peer')
    need(n, '接收后没有纸笺')
    need(n.drawing && n.drawing.s.length === 1, `收到的手绘笔画 ${n.drawing && n.drawing.s ? n.drawing.s.length : 0}，应为 1`)
    await items.click()
    const modal = await see(B.page.locator('.modal.letter'), '拆信弹层')
    const sheet = await see(B.page.locator('.letter .sheet-open'), '展开后的信纸', 20000)
    const body = (await sheet.textContent()) || ''
    need(body.includes('给你画了一张'), '信纸正文不完整')
    const paths = await B.page.locator('.letter .dj-view.dj-letter svg path').count()
    need(paths >= 1, `信纸手绘只有 ${paths} 条路径`)
    const replyInput = await see(B.page.locator('input[placeholder*="背面回一句"]'), '背面回信输入框')
    await replyInput.fill('收到你的画啦')
    await B.page.locator('button', { hasText: '写上' }).click()
    await see(B.page.locator('text=你在背面写了'), '背面回信成功')
    await B.page.locator('button', { hasText: '放它去纸庭' }).click()
    await see(B.page.locator('.garden canvas'), '放回后的纸庭画布', 25000)
    return `纸约 ${p.id.slice(0, 6)}…，手绘 ${paths} 路径，回信已写并放进纸庭`
  })

  await check('duo-receipt-fav', '发送方收到回执、收藏过滤仍可用', async () => {
    need(duoNoteId, '前置：发送方纸笺未知')
    const got = await until(async () => {
      const db = await readDB(A.page)
      const n = db.notes.find((x) => x.id === duoNoteId)
      if (!n) return null
      return n.receipt && n.receipt.released && n.reply ? n : null
    }, '发送方回执/回复', 40000, 1000)
    need(recvPactId, '前置：接收方纸约未知')
    await goto(B.page, `/p/${recvPactId}/book`)
    await see(B.page.locator('.dj-book-bar'), '笺谱工具条')
    await B.page.locator('.subtabs button', { hasText: '收到的' }).click()
    const list = await see(B.page.locator('.notes-list .nl'), '收到的列表')
    const fav = list.locator('.dj-fav').first()
    await fav.click()
    need(((await fav.getAttribute('class')) || '').includes('on'), '收藏星标未点亮')
    await B.page.locator('.dj-book-bar button', { hasText: '收藏' }).click()
    await until(async () => (await B.page.locator('.notes-list .nl').count()) === 1, '收藏过滤只剩 1 条', 8000)
    return `回执 released、背面回复「${got.reply}」；收藏过滤为 1 条`
  })

  await check('help-and-backup', '帮助与备份导出仍在', async () => {
    await goto(A.page, '/')
    await see(A.page.locator('.hero'), '封面 Hero')
    await A.page.locator('.help-entry').click()
    const paper = await see(A.page.locator('.paper.help-paper'), '帮助面板')
    need((await paper.getAttribute('role')) === 'dialog', '帮助面板 role 不是 dialog')
    const mails = await A.page.locator('.paper.help-paper a[href^="mailto:"]').evaluateAll((as) => as.map((a) => a.getAttribute('href') || ''))
    need(mails.some((h) => h.includes('Salvi_L@163.com')), '帮助里缺少作者邮箱')
    await A.page.keyboard.press('Escape')
    await gone(A.page.locator('.paper.help-paper'), '帮助面板')
    await A.page.locator('button.gear').click()
    const st = await see(A.page.locator('.modal.settings'), '设置弹层')
    const [download] = await Promise.all([
      A.page.waitForEvent('download', { timeout: 25000 }),
      st.locator('button', { hasText: '导出备份' }).click(),
    ])
    const name = download.suggestedFilename()
    need(/^凡几备份-.*\.json$/.test(name), `备份文件名不对：${name}`)
    const p = await download.path()
    need(p && fs.existsSync(p), '下载的备份文件不存在')
    const data = JSON.parse(fs.readFileSync(p, 'utf8'))
    need(data.v === 1, `备份版本 ${data.v}`)
    need(data.profile && data.profile.name === '恢复甲', '备份资料不对')
    need(Array.isArray(data.notes) && data.notes.length >= 10, `备份纸笺只有 ${data.notes.length} 张`)
    need(Array.isArray(data.pacts) && data.pacts.length >= 3, `备份纸约只有 ${data.pacts.length} 个`)
    await see(st.locator('.settings-note.ok'), '导出成功提示')
    await st.locator('button', { hasText: '关闭' }).last().click()
    return `${name}，纸笺 ${data.notes.length} 张 / 纸约 ${data.pacts.length} 个 / 手绘 ${data.notes.filter((n) => n.drawing).length} 张`
  })

  const M390 = await newPage('m390', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })

  await check('mobile-390', '手机 390 封面可见且无溢出', async () => {
    await goto(M390.page, '/')
    const hero = await see(M390.page.locator('.hero'), '390 封面 Hero')
    const box = await hero.boundingBox()
    need(box && box.height > 300, `390 Hero 高度 ${box ? Math.round(box.height) : 0}px`)
    await see(M390.page.locator('button', { hasText: '开始折第一只' }), '390 开始按钮')
    await M390.page.waitForTimeout(700)
    const ink = await canvasInk(M390.page)
    need(ink && ink.ink >= 4, `390 封面画布没有折物（${ink ? ink.ink : '无'}）`)
    const a = await assertNoOverflow(M390.page, '390 首页')
    const file = await shot(M390.page, '恢复_首页_手机.png')
    await register(M390.page, '手机恢复')
    await goto(M390.page, '/pacts')
    await see(M390.page.locator('.pacts'), '390 纸约列表')
    const b = await assertNoOverflow(M390.page, '390 纸约列表')
    await goto(M390.page, '/')
    await see(M390.page.locator('.hero'), '390 留名后的封面')
    const c = await assertNoOverflow(M390.page, '390 留名首页')
    return `${file}；${a}；${b}；${c}`
  })
  await M390.ctx.close()

  const M360 = await newPage('m360', { viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })

  await check('mobile-360', '手机 360 封面可见且无溢出', async () => {
    await goto(M360.page, '/')
    await see(M360.page.locator('.hero'), '360 封面 Hero')
    await see(M360.page.locator('button', { hasText: '开始折第一只' }), '360 开始按钮')
    const a = await assertNoOverflow(M360.page, '360 首页')
    await register(M360.page, '手机小六')
    await goto(M360.page, '/pacts')
    await see(M360.page.locator('.pacts'), '360 纸约列表')
    const b = await assertNoOverflow(M360.page, '360 纸约列表')
    return `${a}；${b}`
  })
  await M360.ctx.close()

  await A.ctx.close()
  await B.ctx.close()
  await G.ctx.close()
}

function summary() {
  const pass = R.filter((r) => r.status === 'PASS')
  const fail = R.filter((r) => r.status === 'FAIL')
  const gaps = R.filter((r) => r.status === 'GAP')
  console.log('\n================ 首页/纸约 回归结果 ================')
  for (const r of R) console.log(`${r.status === 'PASS' ? 'PASS' : r.status === 'FAIL' ? 'FAIL' : 'GAP '} ${r.title}${r.detail ? ` — ${r.detail}` : ''}`)
  console.log(`\n合计：PASS ${pass.length} / FAIL ${fail.length} / GAP ${gaps.length}`)
  if (S.pageErrors.length) console.log(`\n页面运行时错误（${S.pageErrors.length}）：\n${S.pageErrors.join('\n')}`)
  if (S.consoleErrors.length) console.log(`\n控制台 error（${S.consoleErrors.length}）：\n${S.consoleErrors.slice(0, 12).join('\n')}`)
  if (S.netHints.length) console.log(`\n外部资源提示（${S.netHints.length}，不计失败）：\n${S.netHints.slice(0, 5).join('\n')}`)
  console.log('\nJSON ' + JSON.stringify({ base: BASE, results: R, pageErrors: S.pageErrors, consoleErrors: S.consoleErrors }, null, 2))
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
  if (fallbackServer) { try { fallbackServer.kill() } catch {} }
  const failed = summary()
  if (failed > 0) exitCode = 1
}
process.exit(exitCode)
