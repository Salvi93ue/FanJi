import { chromium } from 'playwright-core'
import path from 'node:path'

// 注意：根路径 /#/ 现在是封面 Hero；纸约列表单独在 /#/pacts
const U = (process.env.FANJI_URL || 'http://localhost:5178').replace(/\/$/, '')
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const SHOT = (n) => path.resolve(process.cwd(), '../截图', n)
const errs = []
let b = null
let exitCode = 0

try {
  b = await chromium.launch({ executablePath: CHROME, headless: true })
  const p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror', e => errs.push(e.message))
  await p.goto(U + '/#/', { waitUntil: 'domcontentloaded' })
  await p.locator('#start').waitFor({ state: 'visible', timeout: 15000 })
  await p.evaluate(() => document.getElementById('start').scrollIntoView())
  await p.fill('#start input', '测试')
  await p.click('#start button[type=submit]')
  await p.waitForURL(/#\/p\//, { timeout: 20000 })
  await p.click('button[title="设置"]')
  await p.locator('.modal.settings').waitFor({ state: 'visible', timeout: 10000 })
  await p.screenshot({ path: SHOT('15_设置.png') })
  await p.fill('.modal input.input', 'https://demo-fanji.trycloudflare.com')
  await p.click('text=保存')
  await p.waitForTimeout(500)
  await p.goto(U + '/#/play', { waitUntil: 'domcontentloaded' })
  await p.waitForTimeout(300)
  await p.goto(U + '/#/pacts', { waitUntil: 'domcontentloaded' })
  await p.getByRole('button', { name: /结一个纸约/ }).first().waitFor({ state: 'visible', timeout: 15000 })
  await p.click('text=结一个纸约')
  await p.fill('.modal input', '小满')
  await p.click('text=生成邀请')
  await p.locator('.modal .linkbox').waitFor({ state: 'visible', timeout: 10000 })
  const invite = await p.locator('.modal .linkbox').innerText()
  await p.click('text=去落笔')
  await p.locator('.dj-pad').waitFor({ state: 'visible', timeout: 15000 })
  console.log('invite link:', invite)
  await p.fill('textarea', '测试一下对外地址')
  await p.waitForTimeout(500)
  await p.click('text=折好，放上案头')
  await p.waitForTimeout(2600)
  await p.click('text=全部封成纸匣')
  await p.locator('.modal .linkbox').waitFor({ state: 'visible', timeout: 20000 })
  const link = await p.locator('.modal .linkbox').innerText()
  console.log('generated link:', link)
  console.log('errs', errs)
  if (!invite.includes('demo-fanji.trycloudflare.com') || !link.includes('demo-fanji.trycloudflare.com')) {
    console.error('对外地址没有生效')
    exitCode = 1
  }
} catch (e) {
  console.error('设置流程失败：', e instanceof Error ? e.message : e)
  exitCode = 1
} finally {
  if (b) await b.close().catch(() => {})
}
process.exit(exitCode)
