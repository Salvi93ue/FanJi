// 双人流程：A 建纸约 → 封纸匣 → B 用链接+口令收下 → 拆开放进纸庭 → A 收到回执、纸庭里出现
// 注意：根路径 /#/ 现在是封面 Hero；纸约列表在 /#/pacts
import { chromium } from 'playwright-core'
import path from 'node:path'

const U = (process.env.FANJI_URL || 'http://localhost:5178').replace(/\/$/, '') + '/'
const SHOT = (n) => path.resolve(process.cwd(), '../截图', n)
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const errs = []
let b = null
let exitCode = 0

try {
  b = await chromium.launch({ executablePath: CHROME, headless: true })
  const mk = async (name) => {
    const c = await b.newContext({ viewport: { width: 1280, height: 820 } })
    const p = await c.newPage()
    p.setDefaultTimeout(15000)
    p.on('pageerror', e => errs.push(name + ' ' + e.message))
    await p.goto(U, { waitUntil: 'domcontentloaded' })
    await p.evaluate(() => document.getElementById('start').scrollIntoView())
    await p.fill('#start input', name)
    await p.click('#start button[type=submit]')
    await p.waitForURL(/#\/p\//, { timeout: 20000 })
    await p.locator('.cabinet').first().waitFor({ state: 'visible', timeout: 20000 })
    return p
  }
  const A = await mk('阿南'), B = await mk('小北')
  await A.goto(U + '#/pacts', { waitUntil: 'domcontentloaded' })
  await A.getByRole('button', { name: /结一个纸约/ }).first().waitFor({ state: 'visible', timeout: 15000 })
  await A.getByRole('button', { name: /结一个纸约/ }).first().click()
  await A.fill('.modal input', '小北')
  await A.click('text=生成邀请')
  const invite = await A.locator('.modal .linkbox').innerText()
  await A.click('text=去落笔')
  await A.locator('.dj-pad').waitFor({ state: 'visible', timeout: 15000 })
  for (const t of ['今晚月亮好圆，替我看看你。', '下大雨了，你那边有没有带伞？']) {
    await A.fill('textarea', t)
    await A.waitForTimeout(600)
    await A.click('text=折好，放上案头')
    await A.waitForTimeout(2800)
  }
  await A.click('text=全部封成纸匣')
  await A.locator('.modal .code').waitFor({ state: 'visible', timeout: 20000 })
  const code = await A.locator('.modal .code').innerText()
  const link = await A.locator('.modal .linkbox').innerText()
  console.log('invite', invite.slice(0, 60), '\nlink', link.slice(0, 80), 'code', code)
  await A.screenshot({ path: SHOT('12_封纸匣.png') })
  await A.click('.modal >> text=好')
  // B 打开纸匣
  await B.goto(link, { waitUntil: 'domcontentloaded' })
  await B.locator('input.code').waitFor({ state: 'visible', timeout: 20000 })
  await B.fill('input.code', '000000')
  await B.click('text=解开红绳')
  await B.locator('text=口令不对').first().waitFor({ state: 'visible', timeout: 10000 })
  const wrong = await B.locator('text=口令不对').count()
  await B.fill('input.code', code)
  await B.click('text=解开红绳')
  await B.locator('text=收进我的橱柜').waitFor({ state: 'visible', timeout: 20000 })
  await B.screenshot({ path: SHOT('13_收纸匣.png') })
  await B.click('text=收进我的橱柜')
  await B.waitForURL(/#\/p\/.+\/cabinet/, { timeout: 20000 })
  await B.locator('.cabinet, .col').first().waitFor({ state: 'visible', timeout: 20000 })
  await B.waitForTimeout(400)
  const cab = await B.locator('.cabinet .item').count()
  await B.locator('.cabinet .item').first().click()
  await B.locator('.modal.letter').waitFor({ state: 'visible', timeout: 20000 })
  await B.locator('.letter input').waitFor({ state: 'visible', timeout: 15000 })
  await B.fill('.letter input', '带了，别担心。')
  await B.click('text=写上')
  await B.locator('text=你在背面写了').first().waitFor({ state: 'visible', timeout: 10000 })
  await B.click('text=放它去纸庭')
  await B.locator('.garden canvas').waitFor({ state: 'visible', timeout: 20000 })
  const bEnts = await B.evaluate(() => document.querySelector('.hud.tl')?.textContent)
  // A 等回执
  await A.goto(A.url().replace(/\/(write|cabinet|garden|book).*$/, '/book'), { waitUntil: 'domcontentloaded' })
  await A.locator('.dj-book-bar').waitFor({ state: 'visible', timeout: 20000 })
  await A.click('text=送出的')
  await A.waitForTimeout(14000)
  const sentTxt = await A.locator('.notes-list').innerText()
  await A.goto(A.url().replace(/\/book.*$/, '/garden'), { waitUntil: 'domcontentloaded' })
  await A.locator('.garden canvas').waitFor({ state: 'visible', timeout: 20000 })
  const aHud = await A.evaluate(() => document.querySelector('.hud.tl')?.textContent)
  await A.screenshot({ path: SHOT('14_回执后A的纸庭.png') })
  const receiptOk = /收到|回信|拆/.test(sentTxt)
  console.log({ wrongCodeRejected: wrong === 1, bCabinet: cab, bHud: bEnts, aSent: sentTxt.replace(/\n/g, ' | '), aHud, receiptOk, errs })
} catch (e) {
  console.error('流程失败：', e instanceof Error ? e.message : e)
  exitCode = 1
} finally {
  if (b) await b.close().catch(() => {})
}
process.exit(exitCode)
