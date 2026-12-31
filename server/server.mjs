// 凡几 v5 · 信使与账号服务（零外部依赖 Node 22 + 原生 node:sqlite）
// 提供：账号注册登录、零知识信箱鉴权、防越权纸匣、端到端加密云备份、可配置外部 AI 安全代理、静态文件托管。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { openFanjiDb } from './db.mjs'
import { createAiProxy } from './ai.mjs'
import { createFeedbackMailer, createRegistrationMailer } from './mailer.mjs'

const __dir = path.dirname(fileURLToPath(import.meta.url))
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
}

const okId = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{4,48}$/.test(s)
const registrationEmail = (s) => {
  if (typeof s !== 'string') return ''
  const email = s.trim().toLowerCase()
  const [local] = email.split('@')
  return email.length <= 254 && local.length <= 64
    && /^[a-z0-9_+%'-]+(?:\.[a-z0-9_+%'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(email) ? email : ''
}
const usernameForRegistration = (s) => typeof s === 'string' && /^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(s) && !/^\d+$/.test(s)
const validPassword = (s) => typeof s === 'string' && s.length >= 8 && s.length <= 128

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, {
    'content-type': type,
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, authorization, x-pact-proof',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'cache-control': 'no-store',
  })
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
}

const readBody = (req, maxBytes = 1e6) => new Promise((ok, bad) => {
  let n = 0
  let settled = false
  const chunks = []
  const fail = (err) => {
    if (settled) return
    settled = true
    try { req.destroy() } catch {}
    bad(err)
  }
  req.on('error', (e) => fail(e))
  req.on('data', (c) => {
    if (settled) return
    n += c.length
    if (n > maxBytes) return fail(Object.assign(new Error('payload too large'), { status: 413 }))
    chunks.push(c)
  })
  req.on('end', () => {
    if (settled) return
    settled = true
    try {
      const raw = Buffer.concat(chunks).toString('utf8')
      ok(raw ? JSON.parse(raw) : {})
    } catch {
      bad(Object.assign(new Error('invalid json'), { status: 400 }))
    }
  })
})

export function createFanjiServer(opts = {}) {
  const DATA = path.resolve(opts.dataDir || process.env.FANJI_DATA || path.join(__dir, 'data'))
  const DIST = path.resolve(opts.distDir || path.join(__dir, '../dist'))
  const TRUST_PROXY = opts.trustProxy ?? (process.env.TRUST_PROXY === '1')
  const env = opts.env || process.env

  const db = openFanjiDb(DATA)
  const ai = createAiProxy({ db, env })
  const mailer = createFeedbackMailer(env)
  const registrationMailer = createRegistrationMailer(env, opts.registrationMailTransport)
  const adminAccount = { id: String(env.FANJI_ADMIN_USER_ID || '').trim(), email: registrationEmail(env.FANJI_ADMIN_EMAIL) }

  // 限流器（内存窗口，支持测试注入/重置）
  const hits = new Map()
  const limit = (key, max, win) => {
    const now = Date.now()
    const h = hits.get(key) || { n: 0, t: now }
    if (now - h.t > win) { h.n = 0; h.t = now }
    h.n++
    hits.set(key, h)
    return h.n <= max
  }

  const pruneTimer = setInterval(() => db.pruneExpired(), 3600e3)
  pruneTimer.unref()
  const hitsTimer = setInterval(() => hits.clear(), 30 * 60e3)
  hitsTimer.unref()

  // ---- 图形验证码与按用途、账号和邮箱隔离的一次性邮件验证码 ----
  const captchas = new Map() // id -> { answer, exp }
  const verifyCodes = new Map() // target -> { code, exp, tries, sentAt }
  const CAPTCHA_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  const createCaptcha = () => {
    const now = Date.now()
    if (captchas.size > 1500) {
      for (const [k, v] of captchas) if (v.exp < now) captchas.delete(k)
    }
    let code = ''
    const bytes = crypto.randomBytes(4)
    for (let i = 0; i < 4; i++) code += CAPTCHA_CHARS[bytes[i] % CAPTCHA_CHARS.length]
    if (opts.makeCaptchaCode) code = opts.makeCaptchaCode()
    const id = crypto.randomBytes(10).toString('base64url')
    captchas.set(id, { answer: code, exp: now + 5 * 60e3 })
    const palette = ['#b84a34', '#3e6b6e', '#7d5a3b', '#52496d']
    const letters = [...code].map((ch, i) => {
      const x = 18 + i * 24 + (crypto.randomBytes(1)[0] % 5 - 2)
      const y = 26 + (crypto.randomBytes(1)[0] % 7 - 3)
      const rot = (crypto.randomBytes(1)[0] % 28) - 14
      const col = palette[(i + bytes[i]) % palette.length]
      return `<text x="${x}" y="${y}" fill="${col}" font-family="Georgia,serif" font-size="22" font-weight="700" transform="rotate(${rot} ${x} ${y})">${ch}</text>`
    }).join('')
    const lines = [0, 1, 2].map(() => {
      const b = crypto.randomBytes(4)
      return `<path d="M${b[0] % 20} ${6 + b[1] % 28} Q ${50 + b[2] % 20} ${4 + b[3] % 32}, ${96 + b[0] % 22} ${6 + b[2] % 28}" stroke="rgba(160,115,80,0.34)" stroke-width="1.2" fill="none"/>`
    }).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="38" viewBox="0 0 120 38"><rect width="120" height="38" rx="6" fill="#f7f1e5" stroke="#d8cbb8"/>${lines}${letters}</svg>`
    return { id, svg }
  }
  const consumeCaptcha = (id, input) => {
    if (typeof id !== 'string' || typeof input !== 'string') return false
    const rec = captchas.get(id)
    captchas.delete(id)
    if (!rec || rec.exp < Date.now()) return false
    return rec.answer.toLowerCase() === input.trim().toLowerCase()
  }
  const consumeVerifyCode = (target, input) => {
    if (typeof input !== 'string' || !/^\d{6}$/.test(input.trim())) return false
    const rec = verifyCodes.get(target)
    if (!rec || rec.pending || !rec.code || rec.exp <= Date.now()) return false
    rec.tries++
    const matches = rec.code === input.trim()
    if (matches || rec.tries >= 5) rec.code = ''
    return matches
  }
  const queueMailCode = (key, email, purpose) => {
    const now = Date.now()
    for (const [k, rec] of verifyCodes) {
      if (!rec.pending && rec.exp <= now && now - rec.sentAt >= 45e3) verifyCodes.delete(k)
    }
    const prev = verifyCodes.get(key)
    if (prev?.pending || (prev && now - prev.sentAt < 45e3)) return null
    if (verifyCodes.size >= 500 || !limit('email-target:' + email, 5, 10 * 60e3) || !limit('auth-mail', 60, 10 * 60e3)) return null
    const code = String(crypto.randomInt(100000, 1000000))
    const rec = { pending: true, code: '', exp: 0, tries: 0, sentAt: now }
    verifyCodes.set(key, rec)
    const deadline = new Promise(resolve => {
      const timeout = setTimeout(() => resolve(false), 15_000)
      timeout.unref()
    })
    return Promise.race([registrationMailer.sendCode(email, code, purpose), deadline]).then(sent => {
      rec.pending = false
      if (sent) { rec.code = code; rec.sentAt = Date.now(); rec.exp = rec.sentAt + 5 * 60e3 }
      return sent
    })
  }

  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://x')
    const fwd = TRUST_PROXY ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() : ''
    const ip = fwd || req.socket.remoteAddress || '?'
    if (req.method === 'OPTIONS') return send(res, 204, '')

    if (url.pathname.startsWith('/api/')) {
      if (!limit('ip:' + ip, 300, 60e3)) return send(res, 429, { error: '请求过于频繁，请稍后再试' })
      const parts = url.pathname.split('/').filter(Boolean) // ['api', ...]
      const auth = db.authFromHeader(req.headers.authorization)

      try {
        // ---- 健康检查 ----
        if (parts[1] === 'ping') {
          return send(res, 200, { ok: true, v: 5, t: Date.now(), ai: ai.status() })
        }

        if (parts[1] === 'admin') {
          const admin = db.authFromHeader(req.headers.authorization, true)
          if (!adminAccount.id || !adminAccount.email || !admin || !admin.emailVerified || admin.id !== adminAccount.id || admin.email !== adminAccount.email) {
            return send(res, 401, { error: '管理员会话无效，请重新登录' })
          }
          const kind = parts[2]
          if (parts.length === 3 && kind === 'stats' && req.method === 'GET') {
            return send(res, 200, db.adminStats())
          }
          if (parts.length === 3 && (kind === 'users' || kind === 'feedback') && req.method === 'GET') {
            const page = Number(url.searchParams.get('page') || '1')
            if (!Number.isInteger(page) || page < 1 || page > 100000) return send(res, 400, { error: '页码无效' })
            const status = url.searchParams.get('status') || 'all'
            if (kind === 'feedback' && !['all', 'pending', 'done'].includes(status)) {
              return send(res, 400, { error: '筛选状态无效' })
            }
            return send(res, 200, db.adminPage(kind, page, 20, status))
          }
          if (kind === 'feedback' && parts.length === 5 && parts[4] === 'status' && okId(parts[3]) && req.method === 'PATCH') {
            const b = await readBody(req, 4096)
            const keys = b && typeof b === 'object' ? Object.keys(b) : []
            if (typeof b?.processed !== 'boolean' || keys.some(k => k !== 'processed' && k !== 'reply')) {
              return send(res, 400, { error: '只允许更新处理状态和回复内容' })
            }
            if (b.reply !== undefined && (typeof b.reply !== 'string' || b.reply.length > 300)) {
              return send(res, 400, { error: '处理回复最多 300 字' })
            }
            return db.setFeedbackProcessed(parts[3], b.processed, b.reply) ? send(res, 200, { ok: true }) : send(res, 404, { error: '未找到这条反馈' })
          }
          return send(res, 404, { error: '不支持此管理操作' })
        }

        // ---- 认证：验证码 / 注册 / 登录 / 登出 / 个人信息 ----
        if (parts[1] === 'auth') {
          if (parts[2] === 'admin-session' && parts.length === 3) {
            if (!adminAccount.id || !adminAccount.email) return send(res, 404, { error: '管理员入口尚未启用' })
            if (req.method === 'POST') {
              if (!limit('admin-login:' + ip, 8, 10 * 60e3) || !limit('admin-login-total', 50, 10 * 60e3)) return send(res, 429, { error: '尝试过于频繁，请稍后再试' })
              const b = await readBody(req, 8e3)
              if (!consumeCaptcha(b?.captchaId, b?.captchaCode)) return send(res, 400, { error: '图形验证码不正确或已过期' })
              if (typeof b.password !== 'string' || b.password.length > 128) return send(res, 401, { error: '管理员账号或密码不正确' })
              const r = await db.login({ account: registrationEmail(b.email), password: b.password }, adminAccount)
              return r.error ? send(res, 401, { error: '管理员账号或密码不正确' }) : send(res, 200, { ok: true, token: r.token })
            }
            const admin = db.authFromHeader(req.headers.authorization, true)
            if (!admin || !admin.emailVerified || admin.id !== adminAccount.id || admin.email !== adminAccount.email) return send(res, 401, { error: '管理员会话无效，请重新登录' })
            if (req.method === 'DELETE') db.logout(admin.tokenHash)
            else if (req.method !== 'GET') return send(res, 405, { error: '不支持此请求' })
            return send(res, 200, { ok: true })
          }
          if (parts[2] === 'captcha' && req.method === 'GET') {
            if (!limit('cap:' + ip, 60, 60e3)) return send(res, 429, { error: '获取验证码太快了，请稍候' })
            return send(res, 200, createCaptcha())
          }
          if (['email-bind-code', 'password-reset-code'].includes(parts[2]) && req.method === 'POST') {
            const binding = parts[2] === 'email-bind-code'
            if (binding && !auth) return send(res, 401, { error: '请先登录' })
            if (!limit('code:' + ip, 20, 10 * 60e3)) return send(res, 429, { error: '发送验证码过于频繁，请稍后再试' })
            const b = await readBody(req, 8e3)
            const email = registrationEmail(b?.email)
            const username = typeof b?.username === 'string' ? b.username.trim().slice(0, 254) : ''
            if (!email || (!binding && !username)) return send(res, 400, { error: '请填写正确的邮箱及账号信息' })
            if (binding && auth.emailVerified && auth.email === email) return send(res, 409, { error: '该邮箱已是当前已验证邮箱' })
            if (!registrationMailer.configured()) return send(res, 503, { error: '邮箱验证码服务暂不可用，请稍后再试' })
            if (!consumeCaptcha(b.captchaId, b.captchaCode)) {
              return send(res, 400, { error: '图形验证码不正确或已过期，请刷新后重试' })
            }
            if (binding) {
              if (!(await db.verifyEmailBindingPassword(auth.id, b.password))) return send(res, 403, { error: '请检查当前密码及邮箱绑定状态' })
              const queued = queueMailCode(`bind:${auth.id}:${email}`, email, 'bind')
              if (!queued) return send(res, 429, { error: '请稍后再获取验证码' })
              return (await queued) ? send(res, 200, { ok: true }) : send(res, 502, { error: '邮件发送失败，请稍后再试' })
            }
            const owner = db.verifiedEmailOwner(username, email)
            if (owner) void queueMailCode(`reset:${owner}:${email}`, email, 'reset')
            return send(res, 200, { ok: true })
          }
          if (parts[2] === 'email-bind' && req.method === 'POST') {
            if (!auth) return send(res, 401, { error: '请先登录' })
            if (!limit(`bind:${auth.id}`, 15, 10 * 60e3)) return send(res, 429, { error: '操作过于频繁' })
            const b = await readBody(req, 8e3)
            const email = registrationEmail(b?.email)
            const passHash = email && await db.verifyEmailBindingPassword(auth.id, b.password)
            if (!passHash || !consumeVerifyCode(`bind:${auth.id}:${email}`, b.code)) return send(res, 400, { error: '密码或验证码不正确，或邮箱已绑定' })
            return db.bindEmail(auth.id, email, passHash) ? send(res, 200, { ok: true }) : send(res, 409, { error: '邮箱无法绑定，可能已被使用' })
          }
          if (parts[2] === 'password-reset' && req.method === 'POST') {
            if (!limit('reset:' + ip, 20, 10 * 60e3)) return send(res, 429, { error: '操作过于频繁' })
            const b = await readBody(req, 8e3)
            if (!validPassword(b?.password)) return send(res, 400, { error: '新密码长度需在 8~128 位之间' })
            const email = registrationEmail(b.email)
            const owner = email && typeof b.username === 'string' && db.verifiedEmailOwner(b.username.trim(), email)
            if (!owner || !consumeVerifyCode(`reset:${owner}:${email}`, b.code) || !(await db.resetPassword(owner, email, b.password))) {
              return send(res, 400, { error: '账号信息或验证码无效，请检查后重试' })
            }
            return send(res, 200, { ok: true })
          }
          if (parts[2] === 'register' && req.method === 'POST') {
            if (!limit('reg:' + ip, 20, 10 * 60e3)) return send(res, 429, { error: '注册过于频繁，请稍候' })
            const b = await readBody(req, 16e3)
            const account = typeof (b?.username ?? b?.account) === 'string' ? (b.username ?? b.account).trim() : ''
            if (!usernameForRegistration(account)) return send(res, 400, { error: '用户名需为 2~20 位中英文、数字或下划线，不能全是数字' })
            if (!validPassword(b.password)) return send(res, 400, { error: '密码长度需在 8~128 位之间' })
            if (!consumeCaptcha(b.captchaId, b.captchaCode)) return send(res, 400, { error: '图形验证码不正确或已过期' })
            const r = await db.register({ account, password: b.password, displayName: typeof b.displayName === 'string' ? b.displayName : undefined })
            return r.error ? send(res, r.status, { error: r.error }) : send(res, 200, { user: r.user, token: r.token })
          }
          if (parts[2] === 'login' && req.method === 'POST') {
            const b = await readBody(req, 16e3)
            const uname = String(b.account || b.username || '').trim().toLowerCase()
            if (!limit(`login:${ip}:${uname}`, 25, 10 * 60e3)) return send(res, 429, { error: '尝试次数过多，请稍后再试' })
            if (b.captchaId !== undefined) {
              if (!consumeCaptcha(b.captchaId, b.captchaCode)) {
                return send(res, 400, { error: '图形验证码不对或已过期，请点击图片刷新' })
              }
            }
            const r = await db.login(b)
            return r.error ? send(res, r.status, { error: r.error }) : send(res, 200, { user: r.user, token: r.token })
          }
          if (parts[2] === 'logout' && req.method === 'POST') {
            if (auth) db.logout(auth.tokenHash)
            return send(res, 200, { ok: true })
          }
          if (parts[2] === 'me') {
            if (!auth) return send(res, 401, { error: '请先登录名印' })
            if (req.method === 'GET') {
              const bk = db.getBackup(auth.id)
              return send(res, 200, {
                user: { id: auth.id, username: auth.username, displayName: auth.displayName, email: auth.email, emailVerified: auth.emailVerified, notifyMail: auth.notifyMail, phone: auth.phone, createdAt: auth.createdAt },
                backup: bk ? { revision: bk.revision, updatedAt: bk.updatedAt, schemaVer: bk.schemaVer } : null,
              })
            }
            if (req.method === 'PATCH') {
              const b = await readBody(req, 8e3)
              if (typeof b.notifyMail === 'boolean') {
                const nr = db.setNotifyMail(auth.id, b.notifyMail)
                if (nr.error) return send(res, nr.status, { error: nr.error })
                if (b.displayName === undefined) return send(res, 200, { ok: true, notifyMail: nr.notifyMail })
              }
              const r = db.updateDisplayName(auth.id, b.displayName)
              return r.error ? send(res, r.status, { error: r.error }) : send(res, 200, { user: r.user })
            }
          }
          return send(res, 404, { error: 'no auth route' })
        }

        // ---- 云端加密个人备份（乐观锁） ----
        if (parts[1] === 'backup') {
          if (!auth) return send(res, 401, { error: '请先登录名印后再同步云端备份' })
          if (req.method === 'GET') {
            const bk = db.getBackup(auth.id)
            return bk ? send(res, 200, bk) : send(res, 404, { error: '尚无云端备份' })
          }
          if (req.method === 'PUT') {
            const b = await readBody(req, 3e6)
            if (typeof b.payloadEnc !== 'string' || !b.payloadEnc || typeof b.payloadHash !== 'string') {
              return send(res, 400, { error: '备份格式有误' })
            }
            const r = db.putBackup(auth.id, {
              baseRevision: b.baseRevision ?? 0,
              payloadEnc: b.payloadEnc,
              payloadHash: b.payloadHash.slice(0, 128),
              schemaVer: Number(b.schemaVer) || 2,
            })
            return send(res, r.status, r.status === 200 ? { ok: true, revision: r.revision, updatedAt: r.updatedAt } : r)
          }
          return send(res, 405, { error: 'method not allowed' })
        }

        // ---- 双人纸约密文信箱（共享密钥哈希鉴权 X-Pact-Proof；GET 只读不抢注） ----
        if (parts[1] === 'm' && okId(parts[2])) {
          const pactId = parts[2]
          const proof = String(req.headers['x-pact-proof'] || '')
          if (req.method === 'POST') {
            const b = await readBody(req, 1.2e6)
            if (typeof b.data !== 'string' || !okId(b.from)) return send(res, 400, { error: 'bad' })
            const chk = db.verifyPactProof(pactId, proof, b.from, auth?.id || null, { createIfMissing: true })
            if (!chk.ok) return send(res, chk.status, { error: chk.error })
            const mid = typeof b.clientMsgId === 'string' && okId(b.clientMsgId) ? b.clientMsgId : null
            const r = db.postMail({ pactId, from: b.from, data: b.data, clientMsgId: mid })
            if (!r.error && !r.dedup && registrationMailer.configured()) {
              for (const to of db.listNotifiableMembers(pactId, auth?.id || null)) {
                if (limit(`letter-notice:${to}`, 1, 3600e3)) void registrationMailer.sendLetterNotice(to)
              }
            }
            return send(res, r.status, r.error ? { error: r.error } : { seq: r.seq, dedup: !!r.dedup })
          }
          if (req.method === 'GET') {
            const chk = db.verifyPactProof(pactId, proof, auth?.id || null, auth?.id || null, { createIfMissing: false })
            if (!chk.ok) return send(res, chk.status, { error: chk.error })
            if (chk.empty) return send(res, 200, [])
            const after = Number(url.searchParams.get('after') || 0)
            return send(res, 200, db.listMail(pactId, after))
          }
          return send(res, 405, { error: 'method not allowed' })
        }

        // ---- 端到端加密纸匣（防越权吊销） ----
        if (parts[1] === 'box') {
          if (req.method === 'POST' && !parts[2]) {
            const b = await readBody(req, 1.2e6)
            if (typeof b.data !== 'string' || !b.data) return send(res, 400, { error: 'bad' })
            const created = db.createBox({ data: b.data, ownerUserId: auth?.id || null })
            return send(res, 200, created)
          }
          if (okId(parts[2]) && parts[3] === 'revoke' && req.method === 'POST') {
            const b = await readBody(req, 8e3).catch(() => ({}))
            const r = db.revokeBox(parts[2], {
              userId: auth?.id || null,
              revokeToken: typeof b?.revokeToken === 'string' ? b.revokeToken : '',
            })
            return send(res, r.status, r.error ? { error: r.error } : { ok: true })
          }
          if (okId(parts[2]) && req.method === 'GET') {
            if (!limit(`box:${ip}:${parts[2]}`, 20, 10 * 60e3)) return send(res, 429, { error: 'too many tries' })
            const b = db.getBox(parts[2])
            return b ? send(res, 200, b) : send(res, 404, { error: 'gone' })
          }
          return send(res, 404, { error: 'no box route' })
        }

        // ---- 意见建议与 Bug 反馈（文字 + ≤3 张压缩图，落库防丢 + 直发 salll_L@163.com） ----
        if (parts[1] === 'feedback' && parts[2] === 'mine' && parts.length === 3 && req.method === 'GET') {
          if (!auth) return send(res, 401, { error: '请先登录名印查看我的反馈' })
          return send(res, 200, { items: db.listUserFeedbacks(auth.id) })
        }
        if (parts[1] === 'feedback' && parts.length === 2 && req.method === 'POST') {
          if (!limit('fb:' + ip, 5, 10 * 60e3)) {
            return send(res, 429, { error: '提交太频繁啦，请过几分钟再发' })
          }
          const b = await readBody(req, 1.1e6)
          const saved = db.createFeedback({
            category: b.category,
            content: b.content,
            contact: b.contact,
            authorName: b.authorName || auth?.displayName || '',
            images: Array.isArray(b.images) ? b.images : [],
            userId: auth?.id || null,
            ip,
          })
          if (saved.error) return send(res, saved.status, { error: saved.error })
          const mailRes = await mailer.sendFeedback({
            id: saved.id,
            category: saved.category,
            content: saved.content,
            contact: b.contact,
            images: saved.images,
            authorName: b.authorName || auth?.displayName || '',
          })
          if (mailRes.sent) db.markFeedbackEmailed(saved.id)
          return send(res, 200, {
            ok: true,
            id: saved.id,
            emailed: !!mailRes.sent,
            targetEmail: mailer.targetEmail(),
            message: mailRes.sent
              ? `反馈已收到并同步发送至 ${mailer.targetEmail()}，谢谢你！`
              : `反馈已稳妥存入信箱（#${saved.id}），作者会及时查收；如需直接发邮件也可联系 ${mailer.targetEmail()}。`,
          })
        }

        // ---- 外部 AI 增强代理（灵思） ----
        if (parts[1] === 'ai') {
          if (parts[2] === 'status' && req.method === 'GET') {
            return send(res, 200, ai.status())
          }
          if (req.method === 'POST' && parts[2]) {
            const rateKey = auth ? `ai:u:${auth.id}` : `ai:ip:${ip}`
            if (!limit(rateKey, auth ? 30 : 15, 60e3)) {
              return send(res, 429, { ok: false, fallback: true, error: '灵思请求过于频繁，请稍候' })
            }
            const b = await readBody(req, 64e3)
            const r = await ai.handleTask(parts[2], b)
            return send(res, r.status || (r.ok ? 200 : 500), r)
          }
          return send(res, 404, { error: 'no ai route' })
        }

        return send(res, 404, { error: 'no route' })
      } catch (e) {
        const code = Number(e?.status) || 400
        return send(res, code, { error: String(e?.message || e) })
      }
    }

    // ---- 静态文件 + SPA 回落 ----
    let p
    try { p = path.join(DIST, decodeURIComponent(url.pathname)) } catch { return send(res, 400, 'bad', 'text/plain') }
    const rel = path.relative(DIST, p)
    if (rel.startsWith('..') || path.isAbsolute(rel)) return send(res, 403, 'no', 'text/plain')
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(DIST, 'index.html')
    const isAsset = url.pathname.startsWith('/assets/')
    fs.readFile(p, (err, buf) => {
      if (err) return send(res, 404, 'not built, run npm run build', 'text/plain')
      if (isAsset) {
        res.writeHead(200, {
          'content-type': MIME[path.extname(p)] || 'application/octet-stream',
          'cache-control': 'public, max-age=31536000, immutable',
        })
        return res.end(buf)
      }
      send(res, 200, buf, MIME[path.extname(p)] || 'application/octet-stream')
    })
  })

  srv.on('clientError', (_e, sock) => { try { sock.destroy() } catch {} })

  return {
    server: srv,
    db,
    ai,
    close() {
      clearInterval(pruneTimer)
      clearInterval(hitsTimer)
      return new Promise((resolve) => {
        srv.close(() => {
          try { db.close() } catch {}
          resolve()
        })
      })
    },
  }
}

// 直接运行入口
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (isMain) {
  const PORT = Number(process.env.PORT || 5178)
  const HOST = process.env.HOST || '0.0.0.0'
  process.on('unhandledRejection', (e) => console.error(e))
  process.on('uncaughtException', (e) => console.error(e))
  const app = createFanjiServer()
  app.server.listen(PORT, HOST, () => {
    console.log(`凡几 v5 信使已启动：http://localhost:${PORT}  数据库：${app.db.dbPath}`)
  })
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      app.close().finally(() => process.exit(0))
    })
  }
}
