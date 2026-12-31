// 凡几 v5 · SQLite 持久化层（基于 Node 22 原生 node:sqlite，零第三方编译依赖）
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const sha256Hex = (s) => crypto.createHash('sha256').update(String(s)).digest('hex')
const timingEqHex = (a, b) => {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'))
  } catch {
    return false
  }
}

// 异步 scrypt + 并发门禁（防止高并发登录/注册阻塞事件循环或打满 CPU）
let activeScrypt = 0
const MAX_SCRYPT_CONCURRENCY = 4
const scryptWaiters = []
function runScryptLimited(password, salt, keylen, opts) {
  return new Promise((resolve, reject) => {
    const start = () => {
      activeScrypt++
      crypto.scrypt(String(password), salt, keylen, opts, (err, derived) => {
        activeScrypt--
        const next = scryptWaiters.shift()
        if (next) next()
        if (err) reject(err)
        else resolve(derived)
      })
    }
    if (activeScrypt < MAX_SCRYPT_CONCURRENCY) start()
    else scryptWaiters.push(start)
  })
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16)
  const N = 16384, r = 8, p = 1
  const key = await runScryptLimited(password, salt, 32, { N, r, p })
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored.startsWith('scrypt$')) return false
  const parts = stored.split('$')
  if (parts.length !== 6) return false
  const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3])
  const salt = Buffer.from(parts[4], 'base64')
  const expected = Buffer.from(parts[5], 'base64')
  try {
    const derived = await runScryptLimited(password, salt, expected.length, { N, r, p })
    return crypto.timingSafeEqual(derived, expected)
  } catch {
    return false
  }
}

const SESSION_TTL_MS = 30 * 864e5
const BOX_TTL_MS = 30 * 864e5
const MAIL_TTL_MS = 90 * 864e5

export function openFanjiDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true })
  const dbPath = path.join(dataDir, 'fanji.db')
  const db = new DatabaseSync(dbPath)

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name  TEXT NOT NULL,
      pass_hash     TEXT NOT NULL,
      created_at    INTEGER NOT NULL,
      updated_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash    TEXT PRIMARY KEY,
      user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_label  TEXT DEFAULT '',
      expires_at    INTEGER NOT NULL,
      created_at    INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS pact_registry (
      pact_id       TEXT PRIMARY KEY,
      access_hash   TEXT NOT NULL,
      scene_id      TEXT NOT NULL DEFAULT 'creek',
      created_by    TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pact_members (
      pact_id       TEXT NOT NULL REFERENCES pact_registry(pact_id) ON DELETE CASCADE,
      member_id     TEXT NOT NULL,
      user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
      joined_at     INTEGER NOT NULL,
      PRIMARY KEY (pact_id, member_id)
    );

    CREATE TABLE IF NOT EXISTS mail_messages (
      seq           INTEGER PRIMARY KEY AUTOINCREMENT,
      pact_id       TEXT NOT NULL,
      from_id       TEXT NOT NULL,
      client_msg_id TEXT,
      ciphertext    TEXT NOT NULL,
      created_at    INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mail_pact_seq ON mail_messages(pact_id, seq);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_mail_dedup ON mail_messages(pact_id, client_msg_id) WHERE client_msg_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS boxes (
      id                TEXT PRIMARY KEY,
      ciphertext        TEXT NOT NULL,
      owner_user_id     TEXT REFERENCES users(id) ON DELETE SET NULL,
      revoke_token_hash TEXT NOT NULL,
      revoked           INTEGER NOT NULL DEFAULT 0,
      created_at        INTEGER NOT NULL,
      expires_at        INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_backups (
      user_id       TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      schema_ver    INTEGER NOT NULL DEFAULT 2,
      revision      INTEGER NOT NULL DEFAULT 1,
      payload_enc   TEXT NOT NULL,
      payload_hash  TEXT NOT NULL,
      updated_at    INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_cache (
      cache_key     TEXT PRIMARY KEY,
      task          TEXT NOT NULL,
      result_json   TEXT NOT NULL,
      model         TEXT NOT NULL,
      created_at    INTEGER NOT NULL,
      hits          INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS feedbacks (
      id            TEXT PRIMARY KEY,
      category      TEXT NOT NULL,
      content       TEXT NOT NULL,
      contact       TEXT DEFAULT '',
      author_name   TEXT DEFAULT '',
      images_json   TEXT NOT NULL DEFAULT '[]',
      user_id       TEXT REFERENCES users(id) ON DELETE SET NULL,
      ip_hash       TEXT NOT NULL,
      emailed       INTEGER NOT NULL DEFAULT 0,
      created_at    INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_feedbacks_created ON feedbacks(created_at DESC);
  `)

  // 无损升级 users 表：补充 email / phone 列与唯一索引（支持手机/邮箱/用户名三合一登录）
  const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map(c => c.name))
  if (!userCols.has('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT')
  if (!userCols.has('phone')) db.exec('ALTER TABLE users ADD COLUMN phone TEXT')
  if (!userCols.has('email_verified_at')) db.exec('ALTER TABLE users ADD COLUMN email_verified_at INTEGER')
  if (!userCols.has('notify_mail')) db.exec('ALTER TABLE users ADD COLUMN notify_mail INTEGER NOT NULL DEFAULT 0')
  const feedbackCols = new Set(db.prepare('PRAGMA table_info(feedbacks)').all().map(c => c.name))
  if (!feedbackCols.has('processed_at')) db.exec('ALTER TABLE feedbacks ADD COLUMN processed_at INTEGER')
  if (!feedbackCols.has('admin_reply')) db.exec("ALTER TABLE feedbacks ADD COLUMN admin_reply TEXT NOT NULL DEFAULT ''")
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL;
  `)

  // 若存在旧版 store.json 且新库为空，执行一次性无损迁移
  const legacyFile = path.join(dataDir, 'store.json')
  if (fs.existsSync(legacyFile)) {
    const mailCount = db.prepare('SELECT COUNT(*) AS n FROM mail_messages').get().n
    const boxCount = db.prepare('SELECT COUNT(*) AS n FROM boxes').get().n
    if (mailCount === 0 && boxCount === 0) {
      try {
        const old = JSON.parse(fs.readFileSync(legacyFile, 'utf8'))
        const now = Date.now()
        const insBox = db.prepare(
          'INSERT OR IGNORE INTO boxes (id, ciphertext, owner_user_id, revoke_token_hash, revoked, created_at, expires_at) VALUES (?, ?, NULL, ?, 0, ?, ?)'
        )
        const insMail = db.prepare(
          'INSERT INTO mail_messages (pact_id, from_id, client_msg_id, ciphertext, created_at) VALUES (?, ?, NULL, ?, ?)'
        )
        db.exec('BEGIN')
        try {
          if (old.boxes && typeof old.boxes === 'object') {
            for (const [id, b] of Object.entries(old.boxes)) {
              if (!b || typeof b.data !== 'string') continue
              const t = typeof b.t === 'number' ? b.t : now
              if (now - t > BOX_TTL_MS) continue
              insBox.run(id, b.data, sha256Hex(crypto.randomBytes(24).toString('hex')), t, t + BOX_TTL_MS)
            }
          }
          if (old.mail && typeof old.mail === 'object') {
            for (const [pid, list] of Object.entries(old.mail)) {
              if (!Array.isArray(list)) continue
              for (const m of list) {
                if (!m || typeof m.data !== 'string') continue
                const t = typeof m.t === 'number' ? m.t : now
                if (now - t > MAIL_TTL_MS) continue
                insMail.run(pid, String(m.from || 'legacy'), m.data, t)
              }
            }
          }
          db.exec('COMMIT')
          fs.renameSync(legacyFile, legacyFile + '.migrated')
        } catch (err) {
          db.exec('ROLLBACK')
          console.warn('迁移旧 store.json 失败，已跳过：', err)
        }
      } catch {}
    }
  }

  // ---------------- 预编译语句 ----------------
  const st = {
    getUserByName: db.prepare('SELECT * FROM users WHERE username = ?'),
    getUserByLogin: db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE OR email = ? COLLATE NOCASE OR phone = ?'),
    getUserAuth: db.prepare('SELECT * FROM users WHERE id = ?'),
    getVerifiedOwner: db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE AND email = ? AND email_verified_at IS NOT NULL'),
    bindVerifiedEmail: db.prepare('UPDATE users SET email = ?, email_verified_at = ?, updated_at = ? WHERE id = ? AND pass_hash = ?'),
    resetVerifiedPassword: db.prepare('UPDATE users SET pass_hash = ?, updated_at = ? WHERE id = ? AND email = ? AND email_verified_at IS NOT NULL'),
    deleteUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
    getUserById: db.prepare('SELECT id, username, display_name, email, phone, created_at, updated_at FROM users WHERE id = ?'),
    insUser: db.prepare('INSERT INTO users (id, username, display_name, email, phone, pass_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    updUserName: db.prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?'),
    insSession: db.prepare('INSERT INTO sessions (token_hash, user_id, device_label, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'),
    getSession: db.prepare(`
      SELECT s.token_hash, s.user_id, s.expires_at, s.device_label, u.username, u.display_name, u.email, u.email_verified_at, u.notify_mail, u.phone, u.created_at AS user_created_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `),
    updNotifyMail: db.prepare('UPDATE users SET notify_mail = ?, updated_at = ? WHERE id = ?'),
    listNotifiableMembers: db.prepare(`
      SELECT DISTINCT u.id, u.email
      FROM pact_members pm JOIN users u ON u.id = pm.user_id
      WHERE pm.pact_id = ? AND u.notify_mail = 1 AND u.email IS NOT NULL AND u.email_verified_at IS NOT NULL
    `),
    touchSession: db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?'),
    delSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),

    getPactReg: db.prepare('SELECT * FROM pact_registry WHERE pact_id = ?'),
    insPactReg: db.prepare('INSERT INTO pact_registry (pact_id, access_hash, scene_id, created_by, created_at) VALUES (?, ?, ?, ?, ?)'),
    upsertMember: db.prepare('INSERT OR IGNORE INTO pact_members (pact_id, member_id, user_id, joined_at) VALUES (?, ?, ?, ?)'),

    mailSize: db.prepare('SELECT COALESCE(SUM(LENGTH(ciphertext)), 0) AS total, COUNT(*) AS cnt FROM mail_messages WHERE pact_id = ?'),
    findMailDedup: db.prepare('SELECT seq FROM mail_messages WHERE pact_id = ? AND client_msg_id = ?'),
    insMail: db.prepare('INSERT INTO mail_messages (pact_id, from_id, client_msg_id, ciphertext, created_at) VALUES (?, ?, ?, ?, ?)'),
    listMail: db.prepare('SELECT seq, from_id AS "from", ciphertext AS data, created_at AS t FROM mail_messages WHERE pact_id = ? AND seq > ? ORDER BY seq ASC LIMIT 200'),
    trimMail: db.prepare(`
      DELETE FROM mail_messages WHERE pact_id = ? AND seq NOT IN (
        SELECT seq FROM mail_messages WHERE pact_id = ? ORDER BY seq DESC LIMIT 2000
      )
    `),

    insBox: db.prepare('INSERT INTO boxes (id, ciphertext, owner_user_id, revoke_token_hash, revoked, created_at, expires_at) VALUES (?, ?, ?, ?, 0, ?, ?)'),
    getBox: db.prepare('SELECT id, ciphertext, owner_user_id, revoke_token_hash, revoked, created_at, expires_at FROM boxes WHERE id = ?'),
    revokeBox: db.prepare("UPDATE boxes SET revoked = 1, ciphertext = '' WHERE id = ?"),

    getBackup: db.prepare('SELECT schema_ver, revision, payload_enc, payload_hash, updated_at FROM user_backups WHERE user_id = ?'),
    insBackup: db.prepare('INSERT INTO user_backups (user_id, schema_ver, revision, payload_enc, payload_hash, updated_at) VALUES (?, ?, 1, ?, ?, ?)'),
    updBackup: db.prepare('UPDATE user_backups SET schema_ver = ?, revision = revision + 1, payload_enc = ?, payload_hash = ?, updated_at = ? WHERE user_id = ? AND revision = ?'),

    getAiCache: db.prepare('SELECT result_json, model FROM ai_cache WHERE cache_key = ?'),
    hitAiCache: db.prepare('UPDATE ai_cache SET hits = hits + 1 WHERE cache_key = ?'),
    setAiCache: db.prepare('INSERT OR REPLACE INTO ai_cache (cache_key, task, result_json, model, created_at, hits) VALUES (?, ?, ?, ?, ?, 1)'),

    insFeedback: db.prepare('INSERT INTO feedbacks (id, category, content, contact, author_name, images_json, user_id, ip_hash, emailed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)'),
    markFeedbackEmailed: db.prepare('UPDATE feedbacks SET emailed = 1 WHERE id = ?'),
    countFeedbacks: db.prepare('SELECT COUNT(*) AS n FROM feedbacks'),
    countUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
    listAdminUsers: db.prepare(`
      SELECT id, username, COALESCE(email, '') <> '' AS hasEmail, email_verified_at IS NOT NULL AS emailVerified,
        COALESCE(phone, '') <> '' AS hasPhone, created_at AS createdAt
      FROM users ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `),
    listAdminFeedback: db.prepare(`
      SELECT id, category, content, images_json AS imagesJson, emailed, created_at AS createdAt, processed_at AS processedAt, admin_reply AS adminReply
      FROM feedbacks ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `),
    listAdminFeedbackPending: db.prepare(`
      SELECT id, category, content, images_json AS imagesJson, emailed, created_at AS createdAt, processed_at AS processedAt, admin_reply AS adminReply
      FROM feedbacks WHERE processed_at IS NULL ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `),
    listAdminFeedbackDone: db.prepare(`
      SELECT id, category, content, images_json AS imagesJson, emailed, created_at AS createdAt, processed_at AS processedAt, admin_reply AS adminReply
      FROM feedbacks WHERE processed_at IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `),
    countFeedbacksPending: db.prepare('SELECT COUNT(*) AS n FROM feedbacks WHERE processed_at IS NULL'),
    countFeedbacksDone: db.prepare('SELECT COUNT(*) AS n FROM feedbacks WHERE processed_at IS NOT NULL'),
    countFeedbacksRecent: db.prepare('SELECT COUNT(*) AS n FROM feedbacks WHERE created_at >= ?'),
    countFeedbacksEmailed: db.prepare('SELECT COUNT(*) AS n FROM feedbacks WHERE emailed = 1'),
    listUserFeedbacks: db.prepare(`
      SELECT id, category, content, created_at AS createdAt, processed_at AS processedAt, admin_reply AS adminReply
      FROM feedbacks WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 50
    `),
    setFeedbackProcessed: db.prepare('UPDATE feedbacks SET processed_at = ?, admin_reply = ? WHERE id = ?'),
  }

  return {
    dbPath,
    close() { db.close() },

    // ---- 用户与会话（支持手机号 / 邮箱 / 用户名三合一注册登录） ----
    async register({ account, username, email, phone, password, displayName }) {
      const rawAcct = String(account || username || email || phone || '').trim()
      const isPhone = /^1[3-9]\d{9}$/.test(rawAcct)
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawAcct)
      const isName = /^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(rawAcct)
      if (!isPhone && !isEmail && !isName) {
        return { error: '账号需为 11 位手机号、邮箱地址，或 2~20 位中英文/数字/下划线', status: 400 }
      }
      const normEmail = isEmail ? rawAcct.toLowerCase() : (typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) ? email.trim().toLowerCase() : null)
      const normPhone = isPhone ? rawAcct : (typeof phone === 'string' && /^1[3-9]\d{9}$/.test(phone.trim()) ? phone.trim() : null)
      const u = isEmail ? rawAcct.toLowerCase() : rawAcct
      const dn = String(displayName || (isEmail ? rawAcct.split('@')[0] : isPhone ? `纸友${rawAcct.slice(-4)}` : rawAcct)).trim().slice(0, 16)
      if (!dn) {
        return { error: '请填写纸笺昵称（1~16 字）', status: 400 }
      }
      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        return { error: '密码长度需在 6~128 位之间', status: 400 }
      }
      if (st.getUserByLogin.get(u, normEmail || u, normPhone || u)) {
        return { error: '该手机号 / 邮箱 / 账号已被注册，请直接登录', status: 409 }
      }
      const passHash = await hashPassword(password)
      const now = Date.now()
      const id = 'u_' + crypto.randomBytes(6).toString('hex')
      try {
        st.insUser.run(id, u, dn, normEmail, normPhone, passHash, now, now)
      } catch {
        return { error: '该手机号 / 邮箱 / 账号已被注册', status: 409 }
      }
      const token = crypto.randomBytes(32).toString('base64url')
      st.insSession.run(sha256Hex(token), id, 'web', now + SESSION_TTL_MS, now)
      return {
        status: 200,
        user: { id, username: u, displayName: dn, email: normEmail, phone: normPhone, createdAt: now },
        token,
      }
    },

    async login({ account, username, password, deviceLabel = 'web' }, admin = null) {
      const key = String(account || username || '').trim()
      if (!key) return { error: '请输入手机号、邮箱或账号', status: 400 }
      const candidate = admin ? st.getUserAuth.get(admin.id) : st.getUserByLogin.get(key, key.toLowerCase(), key)
      const row = admin && (key.toLowerCase() !== admin.email || candidate?.email !== admin.email || !candidate?.email_verified_at) ? null : candidate
      if (!row || !(await verifyPassword(password, row.pass_hash))) {
        return { error: '账号或密码不对', status: 401 }
      }
      const now = Date.now()
      const token = crypto.randomBytes(32).toString('base64url')
      if (st.getUserAuth.get(row.id)?.pass_hash !== row.pass_hash) return { error: '账号或密码不对', status: 401 }
      const label = admin ? 'admin' : String(deviceLabel).slice(0, 40) === 'admin' ? 'web' : String(deviceLabel).slice(0, 40)
      st.insSession.run(sha256Hex(token), row.id, label, now + (admin ? 30 * 60e3 : SESSION_TTL_MS), now)
      return {
        status: 200,
        user: { id: row.id, username: row.username, displayName: row.display_name, email: row.email || null, phone: row.phone || null, createdAt: row.created_at },
        token,
      }
    },

    authFromHeader(authHeader, adminOnly = false) {
      if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null
      const token = authHeader.slice(7).trim()
      if (token.length < 20) return null
      const th = sha256Hex(token)
      const row = st.getSession.get(th)
      if (!row) return null
      if ((row.device_label === 'admin') !== adminOnly) return null
      const now = Date.now()
      if (row.expires_at < now) {
        st.delSession.run(th)
        return null
      }
      if (!adminOnly && row.expires_at - now < SESSION_TTL_MS * 0.5) {
        st.touchSession.run(now + SESSION_TTL_MS, th)
      }
      return {
        tokenHash: th,
        id: row.user_id,
        username: row.username,
        displayName: row.display_name,
        email: row.email || null,
        emailVerified: !!row.email_verified_at,
        notifyMail: !!row.notify_mail,
        phone: row.phone || null,
        createdAt: row.user_created_at,
      }
    },

    logout(tokenHash) {
      if (tokenHash) st.delSession.run(tokenHash)
    },

    verifiedEmailOwner(username, email) {
      return st.getVerifiedOwner.get(username, email)?.id || ''
    },

    async verifyEmailBindingPassword(userId, password) {
      const row = st.getUserAuth.get(userId)
      return row && typeof password === 'string' && password.length <= 128
        && await verifyPassword(password, row.pass_hash) ? row.pass_hash : ''
    },

    bindEmail(userId, email, passHash) {
      const occupied = st.getUserByLogin.get(email, email, email)
      if (occupied && occupied.id !== userId) return false
      const now = Date.now()
      return st.bindVerifiedEmail.run(email, now, now, userId, passHash).changes === 1
    },

    async resetPassword(userId, email, password) {
      const passHash = await hashPassword(password)
      db.exec('BEGIN IMMEDIATE')
      try {
        const changed = st.resetVerifiedPassword.run(passHash, Date.now(), userId, email).changes === 1
        if (changed) st.deleteUserSessions.run(userId)
        db.exec('COMMIT')
        return changed
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },

    updateDisplayName(userId, displayName) {
      const dn = String(displayName || '').trim().slice(0, 16)
      if (!dn) return { error: '名号不能为空', status: 400 }
      st.updUserName.run(dn, Date.now(), userId)
      const row = st.getUserById.get(userId)
      return { status: 200, user: { id: row.id, username: row.username, displayName: row.display_name, email: row.email || null, phone: row.phone || null, createdAt: row.created_at } }
    },

    setNotifyMail(userId, enabled) {
      const row = st.getUserAuth.get(userId)
      if (!row) return { error: '账号不存在', status: 404 }
      if (enabled && (!row.email || !row.email_verified_at)) {
        return { error: '请先验证绑定邮箱后再开启到信邮件提醒', status: 400 }
      }
      st.updNotifyMail.run(enabled ? 1 : 0, Date.now(), userId)
      return { status: 200, notifyMail: !!enabled }
    },

    listNotifiableMembers(pactId, excludeUserId = null) {
      return st.listNotifiableMembers.all(pactId).filter(r => r.id !== excludeUserId).map(r => r.email)
    },

    // ---- 纸约共享密钥哈希鉴权与信箱（GET 只读不绑定，仅 POST 首次初始化） ----
    verifyPactProof(pactId, proof, memberId = null, userId = null, { createIfMissing = false } = {}) {
      if (typeof proof !== 'string' || !/^[a-fA-F0-9]{64}$/.test(proof)) {
        return { ok: false, status: 401, error: 'missing pact proof' }
      }
      const norm = proof.toLowerCase()
      const reg = st.getPactReg.get(pactId)
      const now = Date.now()
      if (!reg) {
        if (!createIfMissing) return { ok: true, empty: true }
        st.insPactReg.run(pactId, norm, 'creek', userId || null, now)
      } else if (!timingEqHex(reg.access_hash, norm)) {
        return { ok: false, status: 403, error: 'invalid pact proof' }
      }
      if (memberId && (reg || createIfMissing)) {
        st.upsertMember.run(pactId, String(memberId).slice(0, 40), userId || null, now)
      }
      return { ok: true }
    },

    postMail({ pactId, from, data, clientMsgId = null }) {
      const stat = st.mailSize.get(pactId)
      if (stat.total > 4e6) return { status: 413, error: 'mailbox full' }
      if (clientMsgId) {
        const dup = st.findMailDedup.get(pactId, clientMsgId)
        if (dup) return { status: 200, seq: dup.seq, dedup: true }
      }
      const res = st.insMail.run(pactId, from, clientMsgId || null, data, Date.now())
      if (stat.cnt >= 2000) st.trimMail.run(pactId, pactId)
      return { status: 200, seq: Number(res.lastInsertRowid) }
    },

    listMail(pactId, after = 0) {
      return st.listMail.all(pactId, Number(after) || 0)
    },

    // ---- 纸匣 ----
    createBox({ data, ownerUserId = null }) {
      const id = crypto.randomBytes(9).toString('base64url')
      const revokeToken = crypto.randomBytes(18).toString('base64url')
      const now = Date.now()
      st.insBox.run(id, data, ownerUserId, sha256Hex(revokeToken), now, now + BOX_TTL_MS)
      return { id, revokeToken }
    },

    getBox(id) {
      const row = st.getBox.get(id)
      if (!row || row.revoked || row.expires_at < Date.now()) return null
      return { data: row.ciphertext }
    },

    revokeBox(id, { userId = null, revokeToken = '' } = {}) {
      const row = st.getBox.get(id)
      if (!row || row.revoked) return { status: 404, error: 'gone' }
      const ownerMatch = !!(userId && row.owner_user_id && row.owner_user_id === userId)
      const tokenMatch = typeof revokeToken === 'string' && revokeToken.length >= 12 && timingEqHex(sha256Hex(revokeToken), row.revoke_token_hash)
      if (!ownerMatch && !tokenMatch) return { status: 403, error: 'forbidden' }
      st.revokeBox.run(id)
      return { status: 200, ok: true }
    },

    // ---- 云端加密备份（乐观锁） ----
    getBackup(userId) {
      const row = st.getBackup.get(userId)
      if (!row) return null
      return {
        schemaVer: row.schema_ver,
        revision: row.revision,
        payloadEnc: row.payload_enc,
        payloadHash: row.payload_hash,
        updatedAt: row.updated_at,
      }
    },

    putBackup(userId, { baseRevision, payloadEnc, payloadHash, schemaVer = 2 }) {
      const now = Date.now()
      const existing = st.getBackup.get(userId)
      if (!existing) {
        if (baseRevision && Number(baseRevision) !== 0) {
          return { status: 409, error: 'revision conflict', currentRevision: 0 }
        }
        st.insBackup.run(userId, schemaVer, payloadEnc, payloadHash, now)
        return { status: 200, revision: 1, updatedAt: now }
      }
      if (Number(baseRevision) !== existing.revision) {
        return {
          status: 409,
          error: 'revision conflict',
          currentRevision: existing.revision,
          updatedAt: existing.updated_at,
        }
      }
      const upd = st.updBackup.run(schemaVer, payloadEnc, payloadHash, now, userId, existing.revision)
      if (!upd || upd.changes === 0) {
        const latest = st.getBackup.get(userId)
        return {
          status: 409,
          error: 'revision conflict',
          currentRevision: latest ? latest.revision : existing.revision,
          updatedAt: latest ? latest.updated_at : existing.updated_at,
        }
      }
      return { status: 200, revision: existing.revision + 1, updatedAt: now }
    },

    // ---- AI 缓存 ----
    getAiCache(cacheKey) {
      const row = st.getAiCache.get(cacheKey)
      if (!row) return null
      st.hitAiCache.run(cacheKey)
      try { return { result: JSON.parse(row.result_json), model: row.model, cached: true } } catch { return null }
    },

    setAiCache(cacheKey, task, result, model) {
      st.setAiCache.run(cacheKey, task, JSON.stringify(result), String(model || 'unknown').slice(0, 64), Date.now())
    },

    // ---- 用户反馈（限体积、落库留档防丢 + 邮件送达状态） ----
    createFeedback({ category, content, contact = '', authorName = '', images = [], userId = null, ip = '' }) {
      const cat = ['suggestion', 'bug', 'other'].includes(category) ? category : 'suggestion'
      const text = String(content || '').trim().slice(0, 1000)
      if (text.length < 4) return { status: 400, error: '反馈内容请至少写 4 个字' }
      if (!Array.isArray(images) || images.length > 3) {
        return { status: 400, error: '最多只能上传 3 张图片' }
      }
      const cleanImages = []
      let totalImgBytes = 0
      for (const raw of images) {
        if (typeof raw !== 'string') return { status: 400, error: '图片格式有误' }
        if (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(raw)) {
          return { status: 400, error: '仅支持上传 WebP / JPEG / PNG 压缩图片' }
        }
        if (raw.length > 290_000) {
          return { status: 400, error: '单张图片过大（压缩后需 ≤ 210 KB）' }
        }
        totalImgBytes += raw.length
        cleanImages.push(raw)
      }
      if (totalImgBytes > 820_000) return { status: 400, error: '3 张图片总大小超限，请减少张数或再压缩一下' }
      const id = 'fb_' + crypto.randomBytes(6).toString('hex')
      const now = Date.now()
      st.insFeedback.run(
        id,
        cat,
        text,
        String(contact || '').trim().slice(0, 80),
        String(authorName || '').trim().slice(0, 20),
        JSON.stringify(cleanImages),
        userId || null,
        sha256Hex('fb-ip:' + ip).slice(0, 24),
        now,
      )
      // 保留最近 500 条反馈防止长期撑爆磁盘
      if (st.countFeedbacks.get().n > 500) {
        db.exec('DELETE FROM feedbacks WHERE id NOT IN (SELECT id FROM feedbacks ORDER BY created_at DESC LIMIT 500)')
      }
      return { status: 200, id, category: cat, content: text, images: cleanImages, createdAt: now }
    },

    markFeedbackEmailed(id) {
      st.markFeedbackEmailed.run(id)
    },

    adminStats() {
      const weekAgo = Date.now() - 7 * 864e5
      return {
        totalUsers: st.countUsers.get().n,
        totalFeedbacks: st.countFeedbacks.get().n,
        pendingFeedbacks: st.countFeedbacksPending.get().n,
        recent7dFeedbacks: st.countFeedbacksRecent.get(weekAgo).n,
        emailedFeedbacks: st.countFeedbacksEmailed.get().n,
      }
    },

    adminPage(kind, page, size, statusFilter = 'all') {
      const offset = (page - 1) * size
      if (kind === 'users') {
        const rows = st.listAdminUsers.all(size, offset).map(row => ({ ...row,
          username: row.username.includes('@') ? '（邮箱账号）' : /^\d{11}$/.test(row.username) ? '（旧手机号账号）' : row.username,
          hasEmail: !!row.hasEmail, emailVerified: !!row.emailVerified, hasPhone: !!row.hasPhone,
        }))
        return { rows, total: st.countUsers.get().n, page, size }
      }
      const query = statusFilter === 'pending'
        ? st.listAdminFeedbackPending
        : statusFilter === 'done'
          ? st.listAdminFeedbackDone
          : st.listAdminFeedback
      const total = statusFilter === 'pending'
        ? st.countFeedbacksPending.get().n
        : statusFilter === 'done'
          ? st.countFeedbacksDone.get().n
          : st.countFeedbacks.get().n
      const rows = query.all(size, offset).map(row => {
        let images = []
        try {
          const parsed = JSON.parse(row.imagesJson || '[]')
          if (Array.isArray(parsed)) {
            images = parsed.filter(u => typeof u === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(u)).slice(0, 3)
          }
        } catch {}
        return {
          id: row.id,
          category: row.category,
          content: row.content,
          emailed: row.emailed === 1,
          createdAt: row.createdAt,
          processedAt: row.processedAt,
          adminReply: row.adminReply || '',
          images,
        }
      })
      return { rows, total, page, size }
    },

    listUserFeedbacks(userId) {
      return st.listUserFeedbacks.all(userId).map(row => ({
        id: row.id,
        category: row.category,
        content: row.content,
        createdAt: row.createdAt,
        processedAt: row.processedAt ?? null,
        adminReply: row.adminReply || '',
      }))
    },

    setFeedbackProcessed(id, processed, reply = '') {
      const at = processed ? Date.now() : null
      const note = processed ? String(reply || '').trim().slice(0, 300) : ''
      return st.setFeedbackProcessed.run(at, note, id).changes === 1
    },

    // ---- 过期清理 ----
    pruneExpired() {
      const now = Date.now()
      db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now)
      db.prepare('DELETE FROM boxes WHERE expires_at < ? OR (revoked = 1 AND created_at < ?)').run(now, now - 7 * 864e5)
      db.prepare('DELETE FROM mail_messages WHERE created_at < ?').run(now - MAIL_TTL_MS)
      db.prepare('DELETE FROM ai_cache WHERE created_at < ?').run(now - 30 * 864e5)
      db.prepare('DELETE FROM feedbacks WHERE created_at < ?').run(now - 180 * 864e5)
    },
  }
}
