// 凡几 v4 小玩法验收：画活了 / 灵感签 / 新心情 / 轻语 / 心情天气 / 日子与烟火 / 明信片 / 帮助 / 手机布局 / 双人同步
// 运行：先 npm run build && npm run serve，再 node scripts/v4-playtest.mjs
import { chromium } from 'playwright-core'
import path from 'node:path'

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const BASE = (process.env.FANJI_URL || 'http://localhost:5178').replace(/\/$/, '')
const SHOT = path.resolve(process.cwd(), '../截图')
const R = []
const errs = []
const sleep = ms => new Promise(r => setTimeout(r, ms))
const need = (c, m) => { if (!c) throw new Error(m) }
async function check(id, title, fn) {
  const t0 = Date.now()
  try { const d = await fn(); R.push({ id, title, ok: true, d, ms: Date.now() - t0 }); console.log(`  ✓ ${title}${d ? ' — ' + d : ''}`) }
  catch (e) { R.push({ id, title, ok: false, d: String(e.message || e), ms: Date.now() - t0 }); console.log(`  ✗ ${title} — ${e.message || e}`) }
}
const until = async (f, label, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return true } catch {} await sleep(250) } throw new Error('等不到：' + label) }

const browser = await chromium.launch({ executablePath: CHROME })
async function mk(name, vp = { width: 1280, height: 860 }, mobile = false) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile })
  const page = await ctx.newPage()
  page.on('pageerror', e => errs.push(`${name} pageerror ${e.message}`))
  page.on('console', m => { if (m.type() === 'error' && !/favicon|fonts|jsdelivr|net::ERR/.test(m.text())) errs.push(`${name} console ${m.text()}`) })
  page.on('dialog', d => d.accept())
  await page.goto(BASE + '/#/')
  await page.evaluate(() => document.getElementById('start')?.scrollIntoView())
  await page.fill('#start input', name)
  await page.click('#start button[type=submit]')
  await page.waitForTimeout(900)
  return page
}
const events = (page, pred) => page.evaluate((src) => {
  const f = new Function('e', 'return ' + src)
  const out = []
  for (const w of (globalThis.__fanjiWorlds || new Map()).values()) for (const e of w.events) if (f(e)) out.push(e.text)
  return out
}, pred)
const anyEnt = (page, pred) => page.evaluate((src) => {
  const f = new Function('e', 'return ' + src)
  for (const w of (globalThis.__fanjiWorlds || new Map()).values()) for (const e of w.ents) if (f(e)) return true
  return false
}, pred)
async function draw(page, sel = '.dj-pad .dj-svg') {
  const pad = page.locator(sel)
  await pad.scrollIntoViewIfNeeded()
  const b = await pad.boundingBox()
  const pts = [[0.3, 0.3], [0.45, 0.2], [0.6, 0.3], [0.62, 0.55], [0.45, 0.7], [0.3, 0.55], [0.3, 0.3]].map(([x, y]) => [b.x + b.width * x, b.y + b.height * y])
  await page.mouse.move(pts[0][0], pts[0][1]); await page.mouse.down()
  for (const [x, y] of pts.slice(1)) await page.mouse.move(x, y, { steps: 5 })
  await page.mouse.up()
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.4); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.45, { steps: 4 }); await page.mouse.up()
}
const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)

console.log('\n[一] 示例纸约里的新玩法（桌面）')
const A = await mk('小鹿')
await check('strip', '纸约顶部小条：日子 / 天气 / 轻语', async () => {
  await until(() => A.locator('.pstrip').isVisible(), '顶部小条')
  const txt = await A.locator('.pstrip').innerText()
  need(/认识第\s*100\s*天/.test(txt), '示例纸约应显示认识第 100 天：' + txt.slice(0, 60))
  need(/离见面\s*7\s*天/.test(txt), '应显示离见面 7 天')
  need((await A.locator('.nudge').count()) === 6, '轻语按钮应有 6 个')
  await A.screenshot({ path: path.join(SHOT, 'v4_01_纸约小条.png') })
  return '认识第 100 天 · 离见面 7 天 · 6 种轻语'
})
await check('alive-open', '拆开那张画：会活过来的提示 + 明信片', async () => {
  const cat = A.locator('.cabinet .item').filter({ hasText: '小猫' }).first()
  await cat.click()
  await until(() => A.locator('.sheet-open').isVisible(), '信纸展开', 9000)
  need(await A.locator('.dj-letter').isVisible(), '信纸上应看得到画')
  need(await A.locator('.alive-note').isVisible(), '应提示画会活过来')
  await A.click('text=做成明信片')
  await until(() => A.locator('.pc-img').evaluate(i => i.complete && i.naturalWidth > 1000), '明信片图片', 12000)
  await A.screenshot({ path: path.join(SHOT, 'v4_02_纸笺明信片.png') })
  await A.click('.pc-modal >> text=先不要')
  await A.click('text=放它去纸庭')
  await until(() => anyEnt(A, 'e.note && e.note.alive'), '纸庭里出现活过来的画', 12000)
  return '明信片 1500×1000，画已活进纸庭'
})
await check('fest', '认识第 100 天：纸庭放烟火', async () => {
  await until(async () => (await events(A, "e.rule === 'fest.day'")).length > 0, '烟火事件', 12000)
  await sleep(1500)
  await A.screenshot({ path: path.join(SHOT, 'v4_03_纸庭烟火与画活了.png') })
  return (await events(A, "e.rule === 'fest.day'"))[0]
})
await check('nudge', '轻语「想你了」：凡几回一句，纸庭飞进纸飞机', async () => {
  await A.locator('.nudge').filter({ hasText: '想你了' }).click()
  await until(async () => (await events(A, "e.rule === 'nudge.miss'")).length > 0, '纸飞机事件', 9000)
  await sleep(900)
  await A.screenshot({ path: path.join(SHOT, 'v4_04_轻语纸飞机.png') })
  return (await events(A, "e.rule === 'nudge.miss'"))[0]
})
await check('weather', '心情天气：选小雨 → 纸庭飘来乌云，凡几抱一抱', async () => {
  await A.locator('.pchip').nth(1).click()
  await until(() => A.locator('.wx-pop').isVisible(), '天气面板')
  await A.screenshot({ path: path.join(SHOT, 'v4_05_心情天气.png') })
  await A.locator('.wx').filter({ hasText: '小雨' }).click()
  await until(async () => (await events(A, "e.rule === 'weather.peer'")).length > 0, '天气事件', 9000)
  await until(async () => (await events(A, "e.rule === 'nudge.hug'")).length > 0, '凡几的抱抱', 9000)
  const txt = await A.locator('.pstrip').innerText()
  need(txt.includes('🌧'), '小条应显示我的天气 🌧')
  return (await events(A, "e.rule === 'weather.peer'"))[0]
})
await check('postcard-garden', '纸庭「拍一张」生成明信片', async () => {
  await A.click('text=拍一张')
  await until(() => A.locator('.pc-img').evaluate(i => i.complete && i.naturalWidth >= 1600), '纸庭明信片', 12000)
  await A.screenshot({ path: path.join(SHOT, 'v4_06_纸庭明信片.png') })
  await A.click('.pc-modal >> text=先不要')
  return '1600×1100'
})
await check('dates', '我们的日子：改成今天见面', async () => {
  await A.locator('.pchip').first().click()
  await until(() => A.locator('#meet').isVisible(), '日子弹窗')
  const today = await A.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })
  await A.fill('#meet', today)
  await A.click('.modal >> text=记下')
  await until(async () => (await A.locator('.pstrip').innerText()).includes('今天见面'), '今天见面')
  return '小条显示「今天见面！」'
})
await check('write', '落笔：今日纸题、心情短句、新心情、画活开关', async () => {
  await A.goto(A.url().replace(/\/(cabinet|garden|book|write).*$/, '/write'))
  await until(() => A.locator('.inspire').isVisible(), '今日纸题')
  const q = await A.locator('.ins-q').innerText()
  await A.click('text=写这题')
  need((await A.inputValue('textarea')).includes(q), '写这题应把题目写进纸里')
  await A.locator('.dj-mood').filter({ hasText: '想念' }).click()
  await until(() => A.locator('.mood-lines .ml').first().isVisible(), '心情短句')
  await A.locator('.mood-lines .ml').first().click()
  await draw(A)
  await until(() => A.locator('.alive-toggle').isVisible(), '画活开关')
  need(await A.locator('.alive-toggle input').isChecked(), '画活开关默认应勾上')
  await A.screenshot({ path: path.join(SHOT, 'v4_07_落笔灵感签.png'), fullPage: false })
  await A.click('text=折好，放上案头')
  await until(async () => (await A.locator('.shelf .item').count()) > 0, '案头出现折物', 9000)
  await A.click('text=全部封成纸匣')
  await sleep(4200)
  await A.click('.modal >> text=好')
  const saved = await A.evaluate(() => { const db = JSON.parse(localStorage.getItem('fanji.v1')); const n = db.notes.filter(n => n.from === 'me').pop(); return { alive: n.alive, mood: n.mood, draw: !!n.drawing } })
  need(saved.alive === true && saved.mood === 'miss' && saved.draw, '纸笺应带画、心情想念、alive：' + JSON.stringify(saved))
  return '题目+短句写入；心情=想念；画活=是'
})
await check('demo-back', '寄给凡几的画：被放进纸庭，在我的纸庭里活过来', async () => {
  await A.goto(A.url().replace(/\/write.*$/, '/garden'))
  await until(() => anyEnt(A, 'e.note && e.note.mine && e.note.alive'), '我的画活进纸庭', 25000)
  return '回执后自己的画也在纸庭里走'
})
await check('miss-found', '想念的折物会去找对方写的纸笺', async () => {
  await A.evaluate(() => { for (const w of globalThis.__fanjiWorlds.values()) w.speed = 12 })
  await until(async () => (await events(A, "e.rule === 'soc.miss_found'")).length > 0, '找到你了', 45000)
  await A.evaluate(() => { for (const w of globalThis.__fanjiWorlds.values()) w.speed = 1 })
  return (await events(A, "e.rule === 'soc.miss_found'"))[0]
})
await check('help', '帮助里有「小玩法」，能搜到画活了', async () => {
  await A.click('.help-entry')
  await until(() => A.locator('.help-sec').first().isVisible(), '帮助')
  need((await A.locator('.help-sec').count()) === 6, '帮助应有 6 段')
  await A.fill('#help-q', '画活')
  await sleep(300)
  need((await A.locator('.help-sec').count()) === 1, '搜「画活」应命中 1 段')
  need((await A.locator('.help-foot').innerText()).includes('Salvi_L@163.com'), '作者邮箱')
  await A.screenshot({ path: path.join(SHOT, 'v4_08_帮助小玩法.png') })
  await A.click('.help-foot >> text=知道了')
  return '6 段，搜索命中 1 段，邮箱在'
})

console.log('\n[二] 两个人：轻语、天气、日子、会活的画（真实信使）')
const P = await mk('阿南'), Q = await mk('小北')
let pactUrlP = '', pactUrlQ = ''
await check('duo', '结纸约并互通', async () => {
  await P.goto(BASE + '/#/pacts'); await P.click('text=结一个纸约'); await P.fill('.modal input', '小北'); await P.click('text=生成邀请')
  const invite = await P.locator('.modal .linkbox').innerText()
  await P.click('text=去落笔'); pactUrlP = P.url()
  await Q.goto(invite); await Q.click('text=接受纸约'); await sleep(1200); pactUrlQ = Q.url()
  await until(async () => { await P.reload(); return (await P.locator('.title').first().innerText()).includes('小北') && !(await P.locator('text=等 TA 接受纸约').count()) }, '阿南看到小北接受', 20000)
  return '双方纸约已连上'
})
await check('duo-nudge', '阿南说晚安 → 小北收到提醒，纸庭落星星粉', async () => {
  await Q.goto(pactUrlQ.replace(/\/(write|cabinet|garden|book).*$/, '/garden'))
  await P.locator('.nudge').filter({ hasText: '晚安' }).click()
  await until(async () => (await events(Q, "e.rule === 'nudge.night'")).length > 0, '小北纸庭的晚安', 20000)
  return (await events(Q, "e.rule === 'nudge.night'"))[0]
})
await check('duo-weather', '阿南选雷雨 → 小北的小条和纸庭都变了', async () => {
  await P.locator('.pchip').nth(1).click(); await P.locator('.wx').filter({ hasText: '雷雨' }).click()
  await until(async () => (await Q.locator('.pstrip').innerText()).includes('⛈'), '小北看到 ⛈', 20000)
  await until(async () => (await events(Q, "e.rule === 'weather.peer' && e.text.includes('阿南')")).length > 0, '小北纸庭的雷雨', 20000)
  await Q.screenshot({ path: path.join(SHOT, 'v4_09_双人_对方的雷雨.png') })
  return (await events(Q, "e.rule === 'weather.peer'")).pop()
})
await check('duo-dates', '阿南记下认识那天 → 小北同步', async () => {
  await P.locator('.pchip').first().click()
  await P.fill('#met', '2026-01-01'); await P.click('.modal >> text=记下')
  await until(async () => /认识第\s*\d+\s*天/.test(await Q.locator('.pstrip').innerText()), '小北看到认识天数', 20000)
  return (await Q.locator('.pchip').first().innerText()).replace(/\s+/g, ' ')
})
await check('duo-alive', '阿南寄一张会活的画 → 小北拆开放进纸庭 → 两边纸庭都有它', async () => {
  await P.goto(pactUrlP.replace(/\/(write|cabinet|garden|book).*$/, '/write'))
  await P.fill('textarea', '给你画了个东西，猜猜是什么')
  await P.fill('.field input.input', '小狗')
  await draw(P)
  need(await P.locator('.alive-toggle input').isChecked(), '画活开关')
  await P.click('text=折好，放上案头'); await sleep(2800)
  await P.click('text=全部封成纸匣'); await sleep(4500); await P.click('.modal >> text=好')
  await Q.goto(pactUrlQ.replace(/\/(write|cabinet|garden|book).*$/, '/cabinet'))
  await until(async () => { await Q.reload(); return (await Q.locator('.cabinet .item').count()) > 0 }, '小北橱柜收到', 25000)
  await Q.locator('.cabinet .item').first().click()
  await until(() => Q.locator('.alive-note').isVisible(), '小北看到会活的提示', 9000)
  await Q.click('text=放它去纸庭')
  await until(() => anyEnt(Q, 'e.note && !e.note.mine && e.note.alive'), '小北纸庭里活过来', 12000)
  await sleep(1200)
  await Q.screenshot({ path: path.join(SHOT, 'v4_10_双人_活过来的画.png') })
  await P.goto(pactUrlP.replace(/\/(write|cabinet|garden|book).*$/, '/garden'))
  await until(async () => { if (await anyEnt(P, 'e.note && e.note.mine && e.note.alive')) return true; await P.reload(); return false }, '阿南纸庭里也有', 30000)
  return '同一张画在两边纸庭里都活了'
})

console.log('\n[三] 手机 390')
const M = await mk('阿柒', { width: 390, height: 844 }, true)
await check('m-strip', '手机：小条不溢出，轻语可横滑', async () => {
  await until(() => M.locator('.pstrip').isVisible(), '小条')
  need(await noOverflow(M), '页面横向溢出')
  await M.screenshot({ path: path.join(SHOT, 'v4_11_手机_橱柜小条.png') })
  return '无横向溢出'
})
await check('m-write', '手机：落笔页灵感签与画活开关', async () => {
  await M.goto(M.url().replace(/\/(cabinet|garden|book|write).*$/, '/write'))
  await until(() => M.locator('.inspire').isVisible(), '灵感签')
  await M.locator('.dj-mood').filter({ hasText: '想念' }).click()
  const pad = M.locator('.dj-pad .dj-svg'); await pad.scrollIntoViewIfNeeded()
  const b = await pad.boundingBox()
  await M.touchscreen.tap(b.x + b.width * 0.5, b.y + b.height * 0.5)
  await draw(M)
  await until(() => M.locator('.alive-toggle').isVisible(), '画活开关', 5000)
  need(await noOverflow(M), '落笔页横向溢出')
  await M.locator('.inspire').scrollIntoViewIfNeeded()
  await M.screenshot({ path: path.join(SHOT, 'v4_12_手机_落笔.png') })
  return '无横向溢出'
})
await check('m-garden', '手机：纸庭 HUD 与拍一张', async () => {
  await M.goto(M.url().replace(/\/write.*$/, '/garden'))
  await until(() => M.locator('.garden canvas').isVisible(), '纸庭')
  await sleep(2500)
  await M.screenshot({ path: path.join(SHOT, 'v4_13_手机_纸庭.png') })
  await M.click('text=拍一张')
  await until(() => M.locator('.pc-img').evaluate(i => i.complete && i.naturalWidth > 1000), '手机明信片', 12000)
  await M.screenshot({ path: path.join(SHOT, 'v4_14_手机_明信片.png') })
  await M.click('.pc-modal >> text=先不要')
  need(await noOverflow(M), '纸庭横向溢出')
  return '明信片可生成'
})
await check('m-help', '手机：帮助', async () => {
  await M.click('.help-entry')
  await until(() => M.locator('.help-sec').first().isVisible(), '帮助')
  await M.locator('.help-q').filter({ hasText: '小玩法' }).click()
  await M.screenshot({ path: path.join(SHOT, 'v4_15_手机_帮助.png') })
  return '已截图'
})
await check('home', '首页：原封面仍在，新增「还有这些小事」', async () => {
  await M.goto(BASE + '/#/')
  await until(() => M.locator('.hero h1').isVisible(), '纸鹤封面')
  need((await M.locator('.steps.more .step').count()) === 4, '「还有这些小事」应有 4 张')
  await M.locator('.steps.more').scrollIntoViewIfNeeded()
  await M.screenshot({ path: path.join(SHOT, 'v4_16_手机_首页小事.png') })
  return '封面 + 4 张小卡'
})

await browser.close()
const pass = R.filter(r => r.ok).length, fail = R.length - pass
console.log(`\n合计：PASS ${pass} / FAIL ${fail}`)
console.log(errs.length ? '页面错误：\n' + errs.join('\n') : '页面错误：无')
process.exit(fail || errs.length ? 1 : 0)
