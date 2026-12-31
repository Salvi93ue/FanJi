// 凡几 v5 · 服务端 SQLite + 认证鉴权 + 零知识信箱 + 纸匣防越权 + AI 代理与熔断集成测试
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { createFanjiServer } from '../server/server.mjs'
import { openFanjiDb } from '../server/db.mjs'
import { buildFeedbackMime } from '../server/mailer.mjs'
import { sanitizeCustomPolys } from '../server/ai.mjs'

const proofOf = (key) => crypto.createHash('sha256').update('fanji-pact-auth:' + key).digest('hex')

test('Workbench SQLite 快照能从只读连接备份 WAL 中已提交的数据', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fanji-backup-test-'))
  const source = path.join(dir, 'live.db')
  const snap = path.join(dir, 'backup.db')
  const writer = new DatabaseSync(source)
  try {
    writer.exec('PRAGMA journal_mode = WAL; CREATE TABLE sample (id INTEGER); INSERT INTO sample VALUES (1)')
    const reader = new DatabaseSync(source, { readOnly: true })
    try { reader.prepare('VACUUM INTO ?').run(snap) } finally { reader.close() }
    const backup = new DatabaseSync(snap, { readOnly: true })
    try { assert.equal(backup.prepare('SELECT COUNT(*) AS total FROM sample').get().total, 1) } finally { backup.close() }
  } finally { writer.close(); fs.rmSync(dir, { recursive: true, force: true }) }
})

test('AI 参数化折纸几何消毒器：归一化脚底 y=0、过滤零面积与非法字段', () => {
  const res = sanitizeCustomPolys([
    { role: 'm', pts: [-20, -40, 20, -40, 20, 10, -20, 10], part: 'head' },
    { role: 'INVALID_ROLE', pts: [-5, -55, 5, -55, 0, -40], flat: true },
    { role: 'r', pts: [0, 0, 1, 0, 2, 0] }, // 退化零面积多边形必须被过滤
  ])
  assert.ok(Array.isArray(res) && res.length === 2)
  assert.equal(res[1].role, 'm')
  const maxY = Math.max(...res.flatMap(p => p.pts.filter((_, i) => i % 2 === 1)))
  assert.equal(maxY, 0)
  assert.equal(sanitizeCustomPolys([{ role: 'm', pts: [0, 0, 1, 0] }]), null)
})

async function listen(srv) {
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  return `http://127.0.0.1:${srv.address().port}`
}

async function reqJson(base, p, { method = 'GET', body, headers = {} } = {}) {
  const r = await fetch(base + p, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: r.status, json, text }
}

test('凡几 v5 服务端全链路集成测试（SQLite / Auth / 零知识信箱 / 纸匣防越权 / 备份乐观锁 / AI 熔断与 SSRF）', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fanji-v5-srv-'))
  // 写入一份旧版 store.json 验证无损迁移
  fs.writeFileSync(path.join(tmpDir, 'store.json'), JSON.stringify({
    seq: 1,
    boxes: { oldbox1234: { data: 'legacy-cipher', t: Date.now() } },
    mail: {},
  }))

  // 启动 Mock OpenAI 上游
  let mockMode = 'ok'
  let mockCalls = 0
  const mockAi = http.createServer(async (req, res) => {
    mockCalls++
    const chunks = []
    for await (const c of req) chunks.push(c)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
    const userPrompt = body.messages?.[body.messages.length - 1]?.content || ''
    if (mockMode === 'fail') {
      res.writeHead(500, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ error: 'upstream down' }))
    }
    if (mockMode === 'bad_schema') {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ body: 'NON_EXISTENT_XSS', move: 'fly', size: 999 }) } }],
      }))
    }
    let content = '{"ok":true,"word":"千纸鹤"}'
    if (userPrompt.includes('量子水母猫')) {
      content = JSON.stringify({
        name: '量子水母猫',
        body: 'jelly',
        look: { h: 215, s: 72, l: 68, ghost: true },
        move: 'float',
        size: 1.25,
        tags: ['animal', 'cat', 'glow', 'magic', 'ILLEGAL_TAG_IGNORED'],
        eats: ['star'],
        emits: ['magic', 'light', 'ILLEGAL_ELEM'],
        reason: '半透明漂浮的水母猫',
      })
    } else if (userPrompt.includes('纸笺内容')) {
      content = JSON.stringify({
        suggestions: [
          { phrase: '热美式', reason: '陪你撑过加班夜', mood: 'tired', paper: 'amber' },
          { phrase: '月亮船', reason: '早点休息好梦', mood: 'calm', paper: 'mist' },
        ],
      })
    } else if (userPrompt.includes('事件序列')) {
      content = JSON.stringify({ prose: '一阵小雨淋湿了小猫，纸灯笼悄悄亮起把它烘干了。' })
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ model: 'mock-gpt-v5', choices: [{ message: { content } }] }))
  })
  const mockBase = await listen(mockAi)
  let app = null
  t.after(async () => {
    if (app) await app.close()
    await new Promise((r) => mockAi.close(r))
    fs.rmSync(tmpDir, { recursive: true, force: true })
  })

  app = createFanjiServer({
    dataDir: tmpDir,
    env: {
      ...process.env,
      FANJI_SMTP_USER: '',
      FANJI_SMTP_PASS: '',
      ALLOW_LOCAL_AI_URL: '1',
      FANJI_AI_BASE_URL: mockBase + '/v1',
      FANJI_AI_API_KEY: 'sk-mock-secret',
      FANJI_AI_MODEL: 'mock-gpt-v5',
      FANJI_AI_TIMEOUT_MS: '3000',
    },
  })
  const base = await listen(app.server)

  await t.test('1. 旧 store.json 自动迁移与 ping v5', async () => {
    const p = await reqJson(base, '/api/ping')
    assert.equal(p.status, 200)
    assert.equal(p.json.v, 5)
    assert.equal(p.json.ai.serverConfigured, true)
    assert.equal(fs.existsSync(path.join(tmpDir, 'store.json.migrated')), true)
    const oldBox = await reqJson(base, '/api/box/oldbox1234')
    assert.equal(oldBox.status, 200)
    assert.equal(oldBox.json.data, 'legacy-cipher')
    // 迁移旧纸匣严禁被可预测令牌 legacy:<id> 越权吊销
    const legacyRev = await reqJson(base, '/api/box/oldbox1234/revoke', {
      method: 'POST',
      body: { revokeToken: 'legacy:oldbox1234' },
    })
    assert.equal(legacyRev.status, 403)
  })

  let tokenA = '', tokenB = ''
  await t.test('2. 旧账号登录、重复账号、me、登出失效', async () => {
    const r1 = await app.db.register({ username: 'alice_01', password: 'password123', displayName: '阿梨' })
    assert.equal(r1.status, 200)
    assert.equal(r1.user.displayName, '阿梨')
    tokenA = r1.token

    const dup = await app.db.register({ username: 'ALICE_01', password: 'password123' })
    assert.equal(dup.status, 409)

    const badPass = await reqJson(base, '/api/auth/login', {
      method: 'POST',
      body: { username: 'alice_01', password: 'wrongpassword' },
    })
    assert.equal(badPass.status, 401)

    const okLogin = await reqJson(base, '/api/auth/login', {
      method: 'POST',
      body: { username: 'alice_01', password: 'password123' },
    })
    assert.equal(okLogin.status, 200)
    const tempToken = okLogin.json.token

    const me = await reqJson(base, '/api/auth/me', { headers: { authorization: `Bearer ${tempToken}` } })
    assert.equal(me.status, 200)
    assert.equal(me.json.user.username, 'alice_01')

    await reqJson(base, '/api/auth/logout', { method: 'POST', headers: { authorization: `Bearer ${tempToken}` } })
    const afterLogout = await reqJson(base, '/api/auth/me', { headers: { authorization: `Bearer ${tempToken}` } })
    assert.equal(afterLogout.status, 401)

    const r2 = await app.db.register({ username: 'bob_02', password: 'password456', displayName: '阿白' })
    assert.equal(r2.status, 200)
    tokenB = r2.token
  })

  await t.test('3. 信箱零知识 X-Pact-Proof 鉴权与幂等去重', async () => {
    const pactId = 'pact_v5_test1'
    const goodProof = proofOf('secret-key-xyz')
    const badProof = proofOf('wrong-key')

    const noProof = await reqJson(base, `/api/m/${pactId}`)
    assert.equal(noProof.status, 401)

    // GET 读取尚未初始化的信箱必须只读返回空数组，绝不抢注绑定错误的 access_hash
    const probeGet = await reqJson(base, `/api/m/${pactId}`, { headers: { 'x-pact-proof': badProof } })
    assert.equal(probeGet.status, 200)
    assert.deepEqual(probeGet.json, [])

    const post1 = await reqJson(base, `/api/m/${pactId}`, {
      method: 'POST',
      headers: { 'x-pact-proof': goodProof },
      body: { from: 'sender_a1', data: 'cipher-1', clientMsgId: 'mid_0001' },
    })
    assert.equal(post1.status, 200)
    assert.equal(post1.json.dedup, false)

    // 同一 clientMsgId 重发不重复入库
    const postDup = await reqJson(base, `/api/m/${pactId}`, {
      method: 'POST',
      headers: { 'x-pact-proof': goodProof },
      body: { from: 'sender_a1', data: 'cipher-1', clientMsgId: 'mid_0001' },
    })
    assert.equal(postDup.status, 200)
    assert.equal(postDup.json.seq, post1.json.seq)
    assert.equal(postDup.json.dedup, true)

    // 错误 Proof 拒绝读写
    const badGet = await reqJson(base, `/api/m/${pactId}`, { headers: { 'x-pact-proof': badProof } })
    assert.equal(badGet.status, 403)
    const badPost = await reqJson(base, `/api/m/${pactId}`, {
      method: 'POST',
      headers: { 'x-pact-proof': badProof },
      body: { from: 'hacker11', data: 'spam' },
    })
    assert.equal(badPost.status, 403)

    const list = await reqJson(base, `/api/m/${pactId}?after=0`, { headers: { 'x-pact-proof': goodProof } })
    assert.equal(list.status, 200)
    assert.equal(list.json.length, 1)
  })

  await t.test('4. 纸匣防越权吊销（owner / revokeToken 校验）', async () => {
    const created = await reqJson(base, '/api/box', {
      method: 'POST',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { data: 'encrypted-box-payload' },
    })
    assert.equal(created.status, 200)
    const { id, revokeToken } = created.json
    assert.ok(id && revokeToken)

    // 匿名与非创建者 B 尝试吊销均必须 403
    const revAnon = await reqJson(base, `/api/box/${id}/revoke`, { method: 'POST', body: {} })
    assert.equal(revAnon.status, 403)
    const revOther = await reqJson(base, `/api/box/${id}/revoke`, {
      method: 'POST',
      headers: { authorization: `Bearer ${tokenB}` },
      body: { revokeToken: 'fake-token-123456' },
    })
    assert.equal(revOther.status, 403)

    // 用正确 revokeToken 成功吊销
    const revOk = await reqJson(base, `/api/box/${id}/revoke`, {
      method: 'POST',
      body: { revokeToken },
    })
    assert.equal(revOk.status, 200)
    const gone = await reqJson(base, `/api/box/${id}`)
    assert.equal(gone.status, 404)
  })

  await t.test('5. 云端加密备份乐观锁与跨重启持久化', async () => {
    const put1 = await reqJson(base, '/api/backup', {
      method: 'PUT',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { baseRevision: 0, payloadEnc: 'enc-v1', payloadHash: 'h1', schemaVer: 2 },
    })
    assert.equal(put1.status, 200)
    assert.equal(put1.json.revision, 1)

    // 用旧版本 0 覆盖必须返回 409 Conflict
    const conflict = await reqJson(base, '/api/backup', {
      method: 'PUT',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { baseRevision: 0, payloadEnc: 'enc-stale', payloadHash: 'h2', schemaVer: 2 },
    })
    assert.equal(conflict.status, 409)
    assert.equal(conflict.json.currentRevision, 1)

    const put2 = await reqJson(base, '/api/backup', {
      method: 'PUT',
      headers: { authorization: `Bearer ${tokenA}` },
      body: { baseRevision: 1, payloadEnc: 'enc-v2', payloadHash: 'h2', schemaVer: 2 },
    })
    assert.equal(put2.status, 200)
    assert.equal(put2.json.revision, 2)

    const got = await reqJson(base, '/api/backup', { headers: { authorization: `Bearer ${tokenA}` } })
    assert.equal(got.status, 200)
    assert.equal(got.json.payloadEnc, 'enc-v2')
  })

  await t.test('6. 外部 AI 代理：白名单过滤、缓存命中、SSRF 拦截与熔断降级', async () => {
    const beforeCalls = mockCalls
    const c1 = await reqJson(base, '/api/ai/concept', {
      method: 'POST',
      body: { word: '量子水母猫' },
    })
    assert.equal(c1.status, 200)
    assert.equal(c1.json.concept.body, 'jelly')
    assert.equal(c1.json.concept.tags.includes('ILLEGAL_TAG_IGNORED'), false)
    assert.equal(c1.json.concept.emits.includes('ILLEGAL_ELEM'), false)
    assert.equal(c1.json.cached, false)

    // 第二次查询命中 SQLite ai_cache，不再调用上游
    const c2 = await reqJson(base, '/api/ai/concept', {
      method: 'POST',
      body: { word: '量子水母猫' },
    })
    assert.equal(c2.status, 200)
    assert.equal(c2.json.cached, true)
    assert.equal(mockCalls, beforeCalls + 1)

    // SSRF 拦截云元数据地址、IPv4-mapped IPv6 与 CGNAT
    const ssrf = await reqJson(base, '/api/ai/test', {
      method: 'POST',
      body: { custom: { baseUrl: 'http://169.254.169.254/latest/meta-data', apiKey: 'sk-x', model: 'm' } },
    })
    assert.equal(ssrf.status, 400)
    const ssrfV6 = await reqJson(base, '/api/ai/test', {
      method: 'POST',
      body: { custom: { baseUrl: 'http://[::ffff:169.254.169.254]/latest', apiKey: 'sk-x', model: 'm' } },
    })
    assert.equal(ssrfV6.status, 400)

    // 非法 Schema 拒绝并标记 fallback
    mockMode = 'bad_schema'
    const badSchema = await reqJson(base, '/api/ai/concept', {
      method: 'POST',
      body: { word: '乱码异兽', noCache: true },
    })
    assert.equal(badSchema.json.fallback, true)
    assert.equal(badSchema.json.reason, 'schema_invalid')

    // 连续 3 次上游 500 触发熔断器
    mockMode = 'fail'
    for (let i = 0; i < 3; i++) {
      const f = await reqJson(base, '/api/ai/diary', { method: 'POST', body: { events: ['下雨', '淋湿'] } })
      assert.equal(f.json.fallback, true)
    }
    const callsBeforeOpen = mockCalls
    const openRes = await reqJson(base, '/api/ai/diary', { method: 'POST', body: { events: ['下雨', '淋湿'] } })
    assert.equal(openRes.status, 503)
    assert.equal(openRes.json.reason, 'circuit_open')
    assert.equal(mockCalls, callsBeforeOpen) // 熔断期内零上游调用
  })

  await t.test('7. 未配置 SMTP 时不返回演示码，既有手机号密码登录仍可用', async () => {
    const sent = await reqJson(base, '/api/auth/password-reset-code', { method: 'POST', body: { username: 'alice_01', email: 'fanji_user@example.com' } })
    assert.equal(sent.status, 503)
    assert.equal(sent.json.demoCode, undefined)
    const old = await app.db.register({ phone: '13800138000', password: 'password123', displayName: '纸鸢' })
    assert.equal(old.status, 200)
    const login = await reqJson(base, '/api/auth/login', { method: 'POST', body: { account: '13800138000', password: 'password123' } })
    assert.equal(login.status, 200)
    assert.equal(login.json.user.id, old.user.id)
  })

  await t.test('8. 建议与 Bug 反馈：最多3张压缩图校验、防SVG/超大体积、落库与MIME打包', async () => {
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

    // 超过 3 张图片必须 400 拒绝
    const tooMany = await reqJson(base, '/api/feedback', {
      method: 'POST',
      body: { category: 'bug', content: '测试超过三张图片应该拒绝', images: [tinyPng, tinyPng, tinyPng, tinyPng] },
    })
    assert.equal(tooMany.status, 400)

    // 非法 SVG data URL 必须 400 拒绝（防 XSS）
    const badMime = await reqJson(base, '/api/feedback', {
      method: 'POST',
      body: { category: 'bug', content: '测试非法图片格式拦截', images: ['data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='] },
    })
    assert.equal(badMime.status, 400)

    // 正常提交 3 张压缩图成功落库并返回 salll_L@163.com
    const okFb = await reqJson(base, '/api/feedback', {
      method: 'POST',
      body: { category: 'suggestion', content: '很喜欢纸庭的八音盒和慢递飞鸽！', contact: 'test@example.com', images: [tinyPng, tinyPng, tinyPng] },
    })
    assert.equal(okFb.status, 200)
    assert.equal(okFb.json.ok, true)
    assert.equal(okFb.json.targetEmail, 'salll_L@163.com')

    // 验证 MIME 邮件打包包含主题、正文与 3 个图片附件且目标为 salll_L@163.com
    const mime = buildFeedbackMime({
      from: 'salll_L@163.com',
      to: 'salll_L@163.com',
      subject: '[凡几反馈 · 建议与想法] #fb_test',
      text: '测试邮件正文\n.dot-line',
      images: [tinyPng, tinyPng, tinyPng],
    })
    assert.ok(mime.includes('To: <salll_L@163.com>'))
    assert.ok(mime.includes('feedback-1.png') && mime.includes('feedback-3.png'))
    assert.ok(mime.includes('..dot-line') === false || mime.includes('Content-Transfer-Encoding: base64'))
  })
})

test('用户名注册、可选邮箱绑定、密码重置和隔离的管理员会话', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fanji-email-test-'))
  const mailbox = new Map()
  let deliveryFails = false
  const adminEmail = 'owner@example.com'
  const password = 'password123'
  const legacyDb = openFanjiDb(dataDir)
  const seed = await legacyDb.register({ username: 'owner_old', email: adminEmail, password })
  assert.equal(seed.status, 200)
  legacyDb.close()
  const app = createFanjiServer({
    dataDir, makeCaptchaCode: () => 'ABCD',
    env: { FANJI_SMTP_USER: 'sender@example.com', FANJI_SMTP_PASS: 'mock-only', FANJI_ADMIN_USER_ID: seed.user.id, FANJI_ADMIN_EMAIL: adminEmail },
    registrationMailTransport: async ({ to, mime }) => {
      const encoded = mime.split('Content-Transfer-Encoding: base64\r\n\r\n')[1].split('\r\n--')[0]
      const text = Buffer.from(encoded, 'base64').toString('utf8')
      mailbox.set(to, text.match(/\d{6}/)?.[0])
      if (deliveryFails) throw new Error('mock SMTP failure')
    },
  })
  t.after(async () => { await app.close(); fs.rmSync(dataDir, { recursive: true, force: true }) })
  const base = await listen(app.server)
  const headers = token => token ? { authorization: `Bearer ${token}` } : {}
  const call = (endpoint, method, body, token) => reqJson(base, `/api/auth/${endpoint}`, { method, body, headers: headers(token) })
  const post = (endpoint, body, token) => call(endpoint, 'POST', body, token)
  const withCaptcha = async (endpoint, body, token) => {
    const cap = await reqJson(base, '/api/auth/captcha')
    assert.equal(cap.status, 200)
    return post(endpoint, { ...body, captchaId: cap.json.id, captchaCode: 'ABCD' }, token)
  }
  for (const value of ['222', '13800138001', 'person@example.com', 'bad@']) {
    assert.equal((await withCaptcha('register', { username: value, password })).status, 400)
  }
  const username = 'new_user'
  assert.equal((await post('register', { username, password })).status, 400)
  const registered = await withCaptcha('register', { username, password, displayName: '宣纸客' })
  assert.equal(registered.status, 200)
  assert.equal(registered.json.user.email, null)
  assert.equal(registered.json.user.phone, null)
  assert.equal(mailbox.size, 0)
  assert.equal((await withCaptcha('register', { username: 'NEW_USER', password })).status, 409)
  assert.equal((await post('login', { account: 'NEW_USER', password })).status, 200)

  const adminLogin = (secret) => withCaptcha('admin-session', { email: adminEmail, password: secret })
  assert.equal((await adminLogin(password)).status, 401)
  assert.equal((await call('admin-session', 'GET', undefined, registered.json.token)).status, 401)
  const ownerLogin = await post('login', { account: 'owner_old', password })
  assert.equal(ownerLogin.status, 200)
  const ownerToken = ownerLogin.json.token

  const request = await withCaptcha('password-reset-code', { username: 'owner_old', email: adminEmail })
  assert.deepEqual(request.json, { ok: true })
  assert.equal(mailbox.size, 0)

  const bind = await withCaptcha('email-bind-code', { email: adminEmail, password }, ownerToken)
  assert.deepEqual(bind.json, { ok: true })
  const bindCode = mailbox.get(adminEmail)
  assert.match(bindCode, /^\d{6}$/)
  assert.equal((await post('email-bind', { email: adminEmail, password, code: bindCode }, ownerToken)).status, 200)
  assert.equal((await call('me', 'GET', undefined, ownerToken)).json.user.emailVerified, true)

  const admin = await adminLogin(password)
  assert.equal(admin.status, 200)
  assert.equal((await call('admin-session', 'GET', undefined, admin.json.token)).status, 200)
  assert.equal((await call('me', 'GET', undefined, admin.json.token)).status, 401)

  const adminRequest = (endpoint, { method = 'GET', body, token = admin.json.token } = {}) =>
    reqJson(base, `/api/admin/${endpoint}`, { method, body, headers: headers(token) })
  const fbRes = await reqJson(base, '/api/feedback', {
    method: 'POST',
    body: { category: 'suggestion', content: '隔离库中的反馈正文', contact: 'private@example.com', images: [] },
    headers: headers(registered.json.token),
  })
  assert.equal(fbRes.status, 200)
  const fb = fbRes.json
  assert.equal((await reqJson(base, '/api/feedback/mine')).status, 401)
  assert.equal((await reqJson(base, '/api/feedback/mine', { headers: headers(admin.json.token) })).status, 401)
  assert.deepEqual((await reqJson(base, '/api/feedback/mine', { headers: headers(ownerToken) })).json.items, [])
  const mineBefore = await reqJson(base, '/api/feedback/mine', { headers: headers(registered.json.token) })
  assert.equal(mineBefore.status, 200)
  assert.equal(mineBefore.json.items.length, 1)
  assert.equal(mineBefore.json.items[0].processedAt, null)
  assert.equal(mineBefore.json.items[0].adminReply, '')

  assert.equal((await adminRequest('feedback', { token: '' })).status, 401)
  assert.equal((await adminRequest('users', { token: ownerToken })).status, 401)
  assert.equal((await adminRequest(`feedback/${fb.id}/status`, { method: 'PATCH', body: { processed: true }, token: registered.json.token })).status, 401)
  const users = await adminRequest('users')
  assert.equal(users.status, 200)
  assert.deepEqual(Object.keys(users.json.rows[0]).sort(), ['createdAt', 'emailVerified', 'hasEmail', 'hasPhone', 'id', 'username'])
  assert.equal(users.text.includes(adminEmail), false)
  assert.equal((await adminRequest('users?page=0')).status, 400)
  assert.deepEqual((await adminRequest('users?page=2')).json.rows, [])
  const readFeedback = async () => (await adminRequest('feedback')).json.rows.find(record => record.id === fb.id)
  const statusPath = `feedback/${fb.id}/status`
  assert.deepEqual(Object.keys(await readFeedback()).sort(), ['adminReply', 'category', 'content', 'createdAt', 'emailed', 'id', 'images', 'processedAt'])
  assert.equal((await readFeedback()).processedAt, null)
  const stats1 = await adminRequest('stats')
  assert.equal(stats1.status, 200)
  assert.equal(stats1.json.pendingFeedbacks, 1)
  assert.equal((await adminRequest('feedback?status=pending')).json.total, 1)
  assert.equal((await adminRequest('feedback?status=done')).json.total, 0)
  assert.equal((await adminRequest('feedback?status=invalid')).status, 400)
  assert.equal((await adminRequest(statusPath, { method: 'PATCH', body: { processed: true, content: '不允许修改' } })).status, 400)
  assert.equal((await adminRequest(statusPath, { method: 'PATCH', body: { processed: true, reply: 'a'.repeat(301) } })).status, 400)
  assert.equal((await adminRequest(statusPath, { method: 'DELETE' })).status, 404)
  assert.equal((await adminRequest(statusPath, { method: 'PATCH', body: { processed: true, reply: '已修复该问题，谢谢反馈！' } })).status, 200)
  assert.equal((await adminRequest('feedback?status=pending')).json.total, 0)
  assert.equal((await adminRequest('feedback?status=done')).json.total, 1)
  const processed = await readFeedback()
  assert.ok(processed.processedAt > 0)
  assert.equal(processed.content, '隔离库中的反馈正文')
  assert.equal(processed.adminReply, '已修复该问题，谢谢反馈！')
  assert.equal(processed.emailed, false)
  const mineAfter = await reqJson(base, '/api/feedback/mine', { headers: headers(registered.json.token) })
  assert.equal(mineAfter.status, 200)
  assert.ok(mineAfter.json.items[0].processedAt > 0)
  assert.equal(mineAfter.json.items[0].adminReply, '已修复该问题，谢谢反馈！')
  assert.equal((await adminRequest(statusPath, { method: 'PATCH', body: { processed: false } })).status, 200)
  assert.equal((await readFeedback()).processedAt, null)
  assert.equal((await readFeedback()).adminReply, '')
  const mineReverted = await reqJson(base, '/api/feedback/mine', { headers: headers(registered.json.token) })
  assert.equal(mineReverted.json.items[0].processedAt, null)
  assert.equal(mineReverted.json.items[0].adminReply, '')

  await withCaptcha('password-reset-code', { username: 'OWNER_OLD', email: adminEmail })
  const resetCode = mailbox.get(adminEmail)
  const reset = { username: 'owner_old', email: adminEmail, code: resetCode, password: 'new-password456' }
  assert.equal((await post('password-reset', reset)).status, 200)
  assert.equal((await post('password-reset', reset)).status, 400)
  assert.equal((await call('me', 'GET', undefined, ownerToken)).status, 401)
  assert.equal((await call('admin-session', 'GET', undefined, admin.json.token)).status, 401)
  assert.equal((await adminRequest('feedback')).status, 401)
  assert.equal((await post('login', { account: 'owner_old', password })).status, 401)
  const newAdmin = await adminLogin(reset.password)
  assert.equal(newAdmin.status, 200)
  assert.equal((await call('admin-session', 'DELETE', undefined, newAdmin.json.token)).status, 200)

  // 已验证账号自助换绑新邮箱（需原密码 + 新邮箱验证码）
  const firstBind = await withCaptcha('email-bind-code', { email: 'user_v1@example.com', password }, registered.json.token)
  assert.equal(firstBind.status, 200)
  assert.equal((await post('email-bind', { email: 'user_v1@example.com', password, code: mailbox.get('user_v1@example.com') }, registered.json.token)).status, 200)
  assert.equal((await withCaptcha('email-bind-code', { email: 'user_v1@example.com', password }, registered.json.token)).status, 409)
  const rebind = await withCaptcha('email-bind-code', { email: 'user_v2@example.com', password }, registered.json.token)
  assert.equal(rebind.status, 200)
  assert.equal((await post('email-bind', { email: 'user_v2@example.com', password, code: mailbox.get('user_v2@example.com') }, registered.json.token)).status, 200)
  assert.equal((await call('me', 'GET', undefined, registered.json.token)).json.user.email, 'user_v2@example.com')

  // 已验证邮箱可开启「到信无正文邮件轻提醒」
  const notifyOn = await call('me', 'PATCH', { notifyMail: true }, registered.json.token)
  assert.equal(notifyOn.status, 200)
  assert.equal(notifyOn.json.notifyMail, true)
  assert.equal((await call('me', 'GET', undefined, registered.json.token)).json.user.notifyMail, true)

  deliveryFails = true
  const failedAccount = 'failed@example.com'
  const failed = await withCaptcha('email-bind-code', { email: failedAccount, password }, registered.json.token)
  assert.equal(failed.status, 502)
  assert.equal(failed.json.demoCode, undefined)
  assert.equal((await post('email-bind', { email: failedAccount, password, code: mailbox.get(failedAccount) }, registered.json.token)).status, 400)
})
