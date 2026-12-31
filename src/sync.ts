// 凡几 v5 · 信使、账号认证、零知识信箱同步、纸匣与端到端加密云备份
import {
  db, save, uid, pactOf, enqueue, bumpNudge, exportData,
  getAuthToken, setAuthToken, getBackupRev, setBackupRev, wipeLocalOnly,
  cleanMelody, cleanReplyBond,
  type NoteRec, type PactRec, type BoxRec, type KeepsakeRec, type ReplyBond,
  type BlindPromptRec, type JarRec, type WarmGiftRec,
} from './store'
import { NUDGE_OF, WEATHER_OF } from './prompts'
import { sealBox, openBox, sealMsg, openMsg, randKey, randCode, sha, pactProof } from './crypto'
import { cleanDrawing, drawingChars, type Drawing } from './drawing'
import { normalizeSceneId, SCENES, type SceneId } from './engine/scenes'

export let online = false
const listeners = new Set<(m: string) => void>()
export const onNotice = (f: (m: string) => void) => { listeners.add(f); return () => { listeners.delete(f) } }
const notice = (m: string) => {
  for (const f of listeners) f(m)
  try { if (document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('凡几', { body: m }) } catch {}
}

// 运行时可配信使 API 地址（支持 App/答辩现场免重新构建直接切换后端地址）
const BUILD_API = (import.meta.env.VITE_API as string | undefined) ?? ''
const PUBLIC = import.meta.env.VITE_PUBLIC_URL as string | undefined

export const apiBase = () => {
  try {
    const custom = localStorage.getItem('fanji.apiBase')
    if (custom) return custom.replace(/\/+$/, '')
    if (BUILD_API) return BUILD_API.replace(/\/+$/, '')
    // 移动端 APK (Capacitor) 或本机预览时，若已配置公网「对外地址」，自动联动其 origin 作为信使 API 地址
    const pub = localStorage.getItem('fanji.publicBase') || PUBLIC
    if (pub && isLocalUrl(location.origin)) {
      const u = new URL(pub)
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.origin
    }
  } catch {}
  return ''
}
export const setApiBase = (u: string) => {
  const v = u.trim().replace(/\/+$/, '')
  if (!v) localStorage.removeItem('fanji.apiBase')
  else localStorage.setItem('fanji.apiBase', v)
}

export const publicBase = () => localStorage.getItem('fanji.publicBase') || PUBLIC || (location.origin + location.pathname)
export const setPublicBase = (u: string) => {
  const v = u.trim().replace(/#.*$/, '')
  if (!v) localStorage.removeItem('fanji.publicBase')
  else localStorage.setItem('fanji.publicBase', v.endsWith('/') ? v : v + '/')
}
export const isLocalUrl = (u: string) => /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u) || u.startsWith('.') || u.startsWith('capacitor:')
const base = () => publicBase()
export const me = () => db.profile!

const authHeaders = (extra: Record<string, string> = {}): Record<string, string> => {
  const tok = getAuthToken()
  return { ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...extra }
}

export async function ping() {
  try { const r = await fetch(apiBase() + '/api/ping', { cache: 'no-store' }); online = r.ok } catch { online = false }
  return online
}

// ---------------- 账号注册 / 登录 / 验证码 / 端到端加密云备份 ----------------
export interface AuthUser {
  id: string
  username: string
  displayName: string
  email?: string | null
  emailVerified?: boolean
  notifyMail?: boolean
  phone?: string | null
  createdAt: number
}

export async function fetchCaptcha(): Promise<{ id: string; svg: string }> {
  const r = await fetch(`${apiBase()}/api/auth/captcha`, { cache: 'no-store' })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.id || !d.svg) throw new Error(d.error || '获取图形验证码失败，请检查信使服务是否在线')
  return d
}

export async function submitEmailAccess(action: 'email-bind-code' | 'email-bind' | 'password-reset-code' | 'password-reset', params: Record<string, string>): Promise<void> {
  const r = await fetch(`${apiBase()}/api/auth/${action}`, {
    method: 'POST',
    headers: action.startsWith('email-bind') ? authHeaders({ 'content-type': 'application/json' }) : { 'content-type': 'application/json' },
    body: JSON.stringify(params),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || d.ok !== true) throw new Error(d.error || '操作失败，请稍后再试')
}

export async function authRegister(
  opts: { username: string; password: string; displayName: string; captchaId: string; captchaCode: string },
): Promise<AuthUser> {
  const r = await fetch(`${apiBase()}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(opts),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || '注册失败')
  setAuthToken(d.token)
  // 游客一键转正：保留本地 profile.id 以不破坏已有纸约，同时绑定云账号信息
  if (!db.profile) {
    db.profile = { id: d.user.id, name: d.user.displayName, created: d.user.createdAt, mode: 'account', userId: d.user.id, username: d.user.username }
  } else {
    db.profile = { ...db.profile, name: d.user.displayName, mode: 'account', userId: d.user.id, username: d.user.username }
  }
  save()
  notice(`名印已立：${d.user.displayName}`)
  return d.user
}

export async function authLogin(
  accountOrOpts: string | { account: string; password: string; captchaId?: string; captchaCode?: string },
  password?: string,
): Promise<AuthUser> {
  const payload = typeof accountOrOpts === 'string'
    ? { account: accountOrOpts, username: accountOrOpts, password: password || '' }
    : { account: accountOrOpts.account, username: accountOrOpts.account, password: accountOrOpts.password, captchaId: accountOrOpts.captchaId, captchaCode: accountOrOpts.captchaCode }
  const r = await fetch(`${apiBase()}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || '登录失败')
  setAuthToken(d.token)
  if (!db.profile) {
    db.profile = { id: d.user.id, name: d.user.displayName, created: d.user.createdAt, mode: 'account', userId: d.user.id, username: d.user.username }
  } else {
    db.profile = { ...db.profile, name: d.user.displayName, mode: 'account', userId: d.user.id, username: d.user.username }
  }
  save()
  notice(`欢迎归来，${d.user.displayName}`)
  return d.user
}

export async function authLogout(clearLocal = false) {
  const tok = getAuthToken()
  if (tok) {
    await fetch(`${apiBase()}/api/auth/logout`, { method: 'POST', headers: authHeaders() }).catch(() => {})
  }
  setAuthToken('')
  setBackupRev(0)
  if (clearLocal) {
    wipeLocalOnly()
    location.hash = '#/'
    location.reload()
    return
  }
  if (db.profile) {
    db.profile = { id: db.profile.id, name: db.profile.name, created: db.profile.created, mode: 'guest' }
    save()
  }
  notice('已退出名印，本机数据保留')
}

export async function updateNotifyMail(enabled: boolean): Promise<boolean> {
  const r = await fetch(`${apiBase()}/api/auth/me`, {
    method: 'PATCH',
    headers: authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ notifyMail: enabled }),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || '更新邮件提醒设置失败')
  return !!d.notifyMail
}

export async function authMe(): Promise<{ user: AuthUser; backup: { revision: number; updatedAt: number } | null } | null> {
  if (!getAuthToken()) return null
  try {
    const r = await fetch(`${apiBase()}/api/auth/me`, { headers: authHeaders(), cache: 'no-store' })
    if (r.status === 401) { setAuthToken(''); return null }
    if (!r.ok) return null
    return await r.json()
  } catch { return null }
}

/** 端到端加密云备份：用客户端口令派生密钥加密后上传，严格尊重服务端 409 乐观锁，绝不自动覆写更新版本 */
export async function pushCloudBackup(passphrase: string): Promise<{ revision: number; updatedAt: number }> {
  if (!getAuthToken() || !db.profile?.userId) throw new Error('请先登录名印')
  const uid0 = db.profile.userId
  const raw = exportData()
  const saltScope = `fanji-sync-v5:${uid0}`
  const payloadEnc = await sealBox({ raw }, saltScope, passphrase)
  const payloadHash = await sha(raw)
  const r = await fetch(`${apiBase()}/api/backup`, {
    method: 'PUT',
    headers: authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ baseRevision: getBackupRev(uid0), payloadEnc, payloadHash, schemaVer: 2 }),
  })
  const d = await r.json().catch(() => ({}))
  if (r.status === 409) {
    const curRev = typeof d.currentRevision === 'number' ? ` v${d.currentRevision}` : ''
    throw new Error(`云匣已有更新版本${curRev}（可能来自你的另一台设备）。请先点「从云端解密恢复 → 合并进本机」，再重新上传，避免覆盖数据。`)
  }
  if (!r.ok) throw new Error(d.error || '云端同步失败')
  setBackupRev(d.revision, uid0)
  notice('云匣已同步（端到端加密）')
  return { revision: d.revision, updatedAt: d.updatedAt }
}

export async function pullCloudBackup(passphrase: string): Promise<{ raw: string; revision: number }> {
  if (!getAuthToken() || !db.profile?.userId) throw new Error('请先登录名印')
  const r = await fetch(`${apiBase()}/api/backup`, { headers: authHeaders(), cache: 'no-store' })
  if (r.status === 404) throw new Error('云匣里还没有备份记录')
  if (!r.ok) throw new Error('拉取云端备份失败')
  const d = await r.json()
  const saltScope = `fanji-sync-v5:${db.profile.userId}`
  try {
    const opened = await openBox<{ raw: string }>(d.payloadEnc, saltScope, passphrase)
    return { raw: opened.raw, revision: Number(d.revision) || 1 }
  } catch {
    throw new Error('同步密语不对，解不开这份云匣')
  }
}

// ---------------- 纸约 ----------------
export function createPact(peer: string, kind: PactRec['kind'] = 'duo'): PactRec {
  const p: PactRec = { id: uid(16), key: randKey(), peer, kind, created: Date.now(), seed: Math.floor(Math.random() * 1e9), joined: kind !== 'duo', since: 0, gentle: true, sceneId: 'creek' }
  db.pacts.push(p); save()
  return p
}
export const inviteLink = (p: PactRec) => `${base()}#/j/${p.id}/${p.key}/${encodeURIComponent(me().name)}/${p.seed}/${p.sceneId || 'creek'}`

export async function joinPact(id: string, key: string, peer: string, seed: number, sceneId?: string) {
  const sid = normalizeSceneId(sceneId)
  let p = pactOf(id)
  if (!p) { p = { id, key, peer, kind: 'duo', created: Date.now(), seed, joined: true, since: 0, gentle: true, sceneId: sid }; db.pacts.push(p) }
  else if (sceneId && !p.sceneId) p.sceneId = sid
  p.joined = true; save()
  await send(p, { t: 'hello', name: me().name })
  return p
}

// ---------------- 信箱 ----------------
type Msg =
  | { t: 'hello'; name: string }
  | { t: 'box'; box: { id: string; sealed: number; slow?: number; notes: WireNote[] } }
  | { t: 'plane'; note: WireNote }
  | { t: 'receipt'; note: string; opened?: number; released?: number }
  | { t: 'reply'; note: string; text: string; at: number }
  | { t: 'recall'; box: string }
  | { t: 'star' }
  | { t: 'nudge'; k: string }
  | { t: 'weather'; k: string; at: number }
  | { t: 'dates'; met?: string; meet?: string }
  | { t: 'scene'; sceneId: SceneId }
  | { t: 'keepsake'; item: KeepsakeRec }
  | { t: 'coupon'; id: string; at: number }
  | { t: 'blind'; id: string; kind: 'qa' | 'poem'; prompt: string; answer?: string; createdAt: number }
  | { t: 'jar'; item: Omit<JarRec, 'from'> }
  | { t: 'warm_gift'; item: Omit<WarmGiftRec, 'from'> }
  | { t: 'city'; city: string }
  | { t: 'wishlist'; items: NonNullable<PactRec['wishlist']> }
export interface WireNote {
  id: string; text: string; phrase: string; paper: string; cover?: string
  unlockAt?: number; created: number; author: string; adventurous?: boolean
  drawing?: Drawing; mood?: string; alive?: boolean
  melody?: number[]; replyTo?: ReplyBond
  openWhen?: string; riddle?: { q: string; a: string }; hideEta?: boolean
  scratchText?: string; coupon?: { title: string; detail?: string; redeemedAt?: number }
  stampId?: string
}

export async function send(p: PactRec, msg: Msg) {
  if (p.kind !== 'duo') return false
  const data = await sealMsg(msg, p.key)
  db.outbox.push({ pact: p.id, msg: data, mid: uid(12) })
  if (!save()) throw new Error('本机存储空间不足，无法写入发件箱，请先导出备份清理空间')
  return flush()
}

// 单飞互斥锁 + 按稳定 mid 逐条移除，彻底消除并发 flush 覆盖新入队消息的竞态
let flushing: Promise<boolean> | null = null
let needReflush = false

export async function flush(): Promise<boolean> {
  if (flushing) {
    needReflush = true
    return flushing
  }
  flushing = (async () => {
    try {
      do {
        needReflush = false
        if (!db.outbox.length) return true
        if (!online && !(await ping())) return false
        const snapshot = db.outbox.slice()
        for (const o of snapshot) {
          const mid = o.mid || (o.mid = uid(12))
          const p = pactOf(o.pact)
          if (!p) {
            db.outbox = db.outbox.filter(x => x.mid !== mid)
            save()
            continue
          }
          try {
            const proof = await pactProof(p.key)
            const r = await fetch(`${apiBase()}/api/m/${o.pact}`, {
              method: 'POST',
              headers: authHeaders({ 'content-type': 'application/json', 'x-pact-proof': proof }),
              body: JSON.stringify({ from: me().id, data: o.msg, clientMsgId: mid }),
            })
            if (r.ok) {
              db.outbox = db.outbox.filter(x => x.mid !== mid)
              save()
            }
          } catch {}
        }
      } while (needReflush && db.outbox.length > 0)
      return db.outbox.length === 0
    } finally {
      flushing = null
    }
  })()
  return flushing
}

let polling: Promise<void> | null = null
export async function poll() {
  if (polling) return polling
  polling = (async () => {
    try {
      if (!db.profile) return
      if (!online && !(await ping())) return
      await flush()
      for (const p of db.pacts) {
        if (p.kind !== 'duo') continue
        syncPendingKeepsakes(p)
        try {
          const proof = await pactProof(p.key)
          for (let page = 0; page < 10; page++) {
            const r = await fetch(`${apiBase()}/api/m/${p.id}?after=${p.since}`, {
              cache: 'no-store',
              headers: authHeaders({ 'x-pact-proof': proof }),
            })
            if (!r.ok) break
            const list: { seq: number; from: string; data: string }[] = await r.json()
            for (const m of list) {
              if (m.seq <= p.since) continue
              if (m.from !== me().id) { try { handle(p, m.from, await openMsg<Msg>(m.data, p.key)) } catch (e) { console.warn('解不开的消息，跳过', e) } }
              p.since = Math.max(p.since, m.seq)
            }
            save()
            if (list.length < 200) break
          }
        } catch { online = false }
      }
    } finally {
      polling = null
    }
  })()
  return polling
}

function handle(p: PactRec, from: string, m: Msg) {
  switch (m.t) {
    case 'hello': if (p.peer !== m.name || !p.peerId) { p.peer = m.name; p.peerId = from; p.joined = true; notice(`${m.name} 接受了纸约`) } break
    case 'box': {
      if (!m.box || !Array.isArray(m.box.notes) || db.boxes.some(b => b.id === m.box.id)) break
      m.box.notes = m.box.notes.filter(n => n && typeof n === 'object').slice(0, MAXN)
      db.boxes.push({ id: m.box.id, pact: p.id, dir: 'in', notes: m.box.notes.map(n => n.id), sealed: m.box.sealed, slow: m.box.slow, from: p.peer })
      for (const n of m.box.notes) addIncoming(p, n, m.box.id)
      notice(`${p.peer} 给你封了一个纸匣，里面有 ${m.box.notes.length} 只折物`)
      break
    }
    case 'plane': {
      addIncoming(p, m.note)
      if (m.note?.unlockAt && m.note.unlockAt > Date.now()) {
        notice(`🕊️ 飞鸽在途：${p.peer} 寄来一封慢递纸笺，将于 ${new Date(m.note.unlockAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} 解封`)
      } else if (m.note?.replyTo) {
        notice(`⇄ 两相回折：${p.peer} 回应你的「${m.note.replyTo.phrase}」，折来一只${m.note.phrase}`)
      } else {
        notice(`一只纸飞机飞来了：${p.peer} 给你折了一只${m.note.phrase}`)
      }
      break
    }
    case 'receipt': {
      const n = db.notes.find(x => x.pact === p.id && x.id === m.note && x.from === 'me'); if (!n) break
      const prev = n.receipt ?? {}
      const opened = m.opened ? (prev.opened ? Math.min(prev.opened, m.opened) : m.opened) : prev.opened
      const released = m.released ? (prev.released ? Math.min(prev.released, m.released) : m.released) : prev.released
      n.receipt = { ...(opened ? { opened } : {}), ...(released ? { released } : {}) }
      notice(m.released ? `${p.peer} 把你写的${n.phrase}放进了纸庭` : `${p.peer} 拆开了你写的${n.phrase}`)
      break
    }
    case 'reply': {
      const n = db.notes.find(x => x.pact === p.id && x.id === m.note && x.from === 'me')
      if (n && typeof m.text === 'string' && (typeof m.at !== 'number' || m.at >= (n.replyAt ?? 0))) {
        n.reply = m.text.slice(0, 100); n.replyAt = typeof m.at === 'number' ? m.at : Date.now(); n.replyBy = 'peer'
        notice(`${p.peer} 在${n.phrase}的背面写了一句话`)
      }
      break
    }
    case 'recall': {
      const b = db.boxes.find(x => x.id === m.box && x.dir === 'in'); if (!b) break
      const ns = db.notes.filter(n => n.box === b.id)
      if (ns.some(n => n.status !== 'arrived')) break
      db.notes = db.notes.filter(n => n.box !== b.id); b.recalled = true
      notice(`${p.peer} 收回了一个还没拆的纸匣`)
      break
    }
    case 'nudge': {
      const k = String(m.k).slice(0, 12)
      const nd = NUDGE_OF(k)
      if (!nd) break
      enqueue(p.id, { kind: 'nudge', k, who: p.peer, mine: true, at: Date.now() })
      bumpNudge(p.id, k)
      notice(`${p.peer} ${nd.say}`)
      break
    }
    case 'weather': {
      const k = String(m.k).slice(0, 12)
      const wt = WEATHER_OF(k)
      if (!wt) break
      p.peerWeather = { k, at: typeof m.at === 'number' ? m.at : Date.now() }
      enqueue(p.id, { kind: 'weather', k, who: p.peer, at: Date.now() })
      notice(`${p.peer} 今天的天气：${wt.n}`)
      break
    }
    case 'dates': {
      const ok = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
      if (m.met === '' || ok(m.met)) p.met = m.met || undefined
      if (m.meet === '' || ok(m.meet)) p.meet = m.meet || undefined
      notice(`${p.peer} 改了你们的日子`)
      break
    }
    case 'scene': {
      const sid = normalizeSceneId(m.sceneId)
      p.sceneId = sid
      const liveW = (globalThis as unknown as { __fanjiWorlds?: Map<string, { setScene: (s: SceneId, sync?: boolean) => void }> }).__fanjiWorlds?.get(p.id)
      if (liveW) liveW.setScene(sid, true)
      notice(`${p.peer} 把纸庭换到了「${SCENES[sid].name}」`)
      break
    }
    case 'star': {
      enqueue(p.id, { kind: 'nudge', k: 'star', who: p.peer, mine: true, at: Date.now() })
      bumpNudge(p.id, 'star')
      localStorage.setItem(`fanji.stars.${p.id}`, String(Number(localStorage.getItem(`fanji.stars.${p.id}`) || 0) + 1))
      notice(`${p.peer} 给你叠了一颗星星，落进了纸庭`)
      break
    }
    case 'keepsake': {
      if (!m.item || typeof m.item !== 'object') break
      const raw = m.item
      const validKinds = ['biyi', 'bingdi', 'starbottle', 'tongxin']
      if (typeof raw.id !== 'string' || !validKinds.includes(raw.kind)) break
      // 对端发来的 my/peer 视角在本端互换，确保两端看「我 / TA」都准确对应
      const swapped: KeepsakeRec = {
        id: raw.id.slice(0, 60),
        kind: raw.kind,
        title: String(raw.title || '合折信物').slice(0, 16),
        myPhrase: String(raw.peerPhrase || '纸笺').slice(0, 20),
        peerPhrase: String(raw.myPhrase || '纸笺').slice(0, 20),
        myAuthor: String(raw.peerAuthor || me().name).slice(0, 12),
        peerAuthor: String(raw.myAuthor || p.peer).slice(0, 12),
        at: typeof raw.at === 'number' ? raw.at : Date.now(),
      }
      if (recordKeepsake(p, swapped, false)) {
        notice(`💞 你们的折物在纸庭合折成了双人信物「${swapped.title}」！`)
      }
      break
    }
    case 'coupon': {
      const n = db.notes.find(x => x.id === m.id && x.pact === p.id)
      if (n && n.coupon && !n.coupon.redeemedAt) {
        n.coupon = { ...n.coupon, redeemedAt: typeof m.at === 'number' ? m.at : Date.now() }
        save()
        notice(`🎟️ ${p.peer} 撕下并兑现了你的心意券「${n.coupon.title}」`)
      }
      break
    }
    case 'blind': {
      if (typeof m.id !== 'string' || typeof m.prompt !== 'string') break
      if (!p.blindPrompts) p.blindPrompts = []
      const ex = p.blindPrompts.find(x => x.id === m.id)
      const ans = typeof m.answer === 'string' && m.answer.trim() ? m.answer.trim().slice(0, 200) : undefined
      if (ex) {
        if (ans) ex.peerAnswer = ans
      } else {
        p.blindPrompts.unshift({
          id: m.id.slice(0, 32),
          kind: m.kind === 'poem' ? 'poem' : 'qa',
          prompt: m.prompt.slice(0, 80),
          peerAnswer: ans,
          createdAt: typeof m.createdAt === 'number' ? m.createdAt : Date.now(),
        })
        p.blindPrompts = p.blindPrompts.slice(0, 30)
      }
      save()
      notice(ex?.myAnswer && ans ? `✨ 与 ${p.peer} 的「${ex.kind === 'poem' ? '双盲诗' : '同题盲答'}」已双双交卷，可以揭晓啦！` : `📜 ${p.peer} 递来一道${m.kind === 'poem' ? '双盲诗' : '同题盲答'}，等你写下你的那一半`)
      break
    }
    case 'jar': {
      if (!m.item || typeof m.item.id !== 'string' || !Array.isArray(m.item.items)) break
      if (!p.jars) p.jars = []
      if (p.jars.some(j => j.id === m.item.id)) break
      const items = m.item.items
        .filter(x => x && typeof x.text === 'string' && x.text.trim())
        .slice(0, 30)
        .map(x => ({ text: x.text.trim().slice(0, 120), phrase: String(x.phrase || '星星').slice(0, 16) }))
      if (!items.length) break
      p.jars.unshift({
        id: m.item.id.slice(0, 32),
        title: String(m.item.title || '早安纸条瓶').slice(0, 24),
        from: 'peer',
        author: String(m.item.author || p.peer).slice(0, 12),
        items,
        createdAt: typeof m.item.createdAt === 'number' ? m.item.createdAt : Date.now(),
      })
      p.jars = p.jars.slice(0, 12)
      save()
      notice(`🫙 ${p.peer} 寄来一罐「${p.jars[0].title}」（内含 ${items.length} 张小纸条，每天可摇出一只）`)
      break
    }
    case 'warm_gift': {
      if (!m.item || typeof m.item.id !== 'string') break
      if (!p.warmGifts) p.warmGifts = []
      if (p.warmGifts.some(g => g.id === m.item.id)) break
      const kind = m.item.kind === 'tea' || m.item.kind === 'lantern' ? m.item.kind : 'stove'
      const level = m.item.level === 3 ? 3 : m.item.level === 2 ? 2 : 1
      p.warmGifts.unshift({
        id: m.item.id.slice(0, 32),
        from: 'peer',
        author: String(m.item.author || p.peer).slice(0, 12),
        kind,
        level,
        createdAt: typeof m.item.createdAt === 'number' ? m.item.createdAt : Date.now(),
      })
      p.warmGifts = p.warmGifts.slice(0, 20)
      save()
      notice(`🔥 ${p.peer} 送来一只未拆的暖手小物（不点开不会烘干你的雨雪）`)
      break
    }
    case 'city': {
      if (typeof m.city === 'string') { p.peerCity = m.city.trim().slice(0, 24); save() }
      break
    }
    case 'wishlist': {
      if (Array.isArray(m.items)) {
        p.wishlist = m.items
          .filter(x => x && typeof x.id === 'string' && typeof x.text === 'string' && x.text.trim())
          .slice(0, 30)
          .map(x => ({
            id: x.id.slice(0, 24),
            tier: x.tier === 'must' || x.tier === 'daily' ? x.tier : 'maybe',
            text: x.text.trim().slice(0, 48),
            done: !!x.done,
          }))
        save()
      }
      break
    }
  }
}

const clean = (n: WireNote): WireNote | null => {
  if (!n || typeof n !== 'object') return null
  const drawing = n.drawing ? cleanDrawing(n.drawing) : null
  const riddle = n.riddle && typeof n.riddle.q === 'string' && typeof n.riddle.a === 'string' && n.riddle.q.trim() && n.riddle.a.trim()
    ? { q: n.riddle.q.trim().slice(0, 60), a: n.riddle.a.trim().slice(0, 24) }
    : undefined
  const coupon = n.coupon && typeof n.coupon.title === 'string' && n.coupon.title.trim()
    ? {
        title: n.coupon.title.trim().slice(0, 28),
        detail: n.coupon.detail ? String(n.coupon.detail).trim().slice(0, 60) : undefined,
        redeemedAt: typeof n.coupon.redeemedAt === 'number' ? n.coupon.redeemedAt : undefined,
      }
    : undefined
  return {
    id: String(n.id).slice(0, 24),
    text: String(n.text ?? '').slice(0, 500),
    phrase: String(n.phrase ?? '纸').slice(0, 20),
    paper: String(n.paper ?? 'plain').slice(0, 10),
    cover: n.cover ? String(n.cover).slice(0, 12) : undefined,
    unlockAt: typeof n.unlockAt === 'number' ? n.unlockAt : undefined,
    created: typeof n.created === 'number' ? n.created : Date.now(),
    author: String(n.author ?? '').slice(0, 12),
    adventurous: !!n.adventurous,
    mood: n.mood ? String(n.mood).slice(0, 16) : undefined,
    drawing: drawing ?? undefined,
    alive: !!n.alive && !!drawing,
    melody: cleanMelody(n.melody),
    replyTo: cleanReplyBond(n.replyTo),
    openWhen: n.openWhen ? String(n.openWhen).trim().slice(0, 32) : undefined,
    riddle,
    hideEta: !!n.hideEta,
    scratchText: n.scratchText ? String(n.scratchText).trim().slice(0, 100) : undefined,
    coupon,
    stampId: n.stampId ? String(n.stampId).slice(0, 24) : undefined,
  }
}
const MAXN = 80
export const MAX_BOX_CHARS = 240000
export const MAX_PLANE_CHARS = 60000
function addIncoming(p: PactRec, n0: WireNote, box?: string) {
  const n = clean(n0)
  if (!n) return
  if (db.notes.some(x => x.id === n.id)) return
  const alreadyUnlocked = !n.unlockAt || n.unlockAt <= Date.now()
  db.notes.push({
    id: n.id, pact: p.id, from: 'peer', author: n.author || p.peer, text: n.text, phrase: n.phrase,
    paper: n.paper, cover: n.cover, unlockAt: n.unlockAt, created: n.created, status: 'arrived', box,
    adventurous: n.adventurous, drawing: n.drawing, mood: n.mood, alive: n.alive,
    melody: n.melody, replyTo: n.replyTo, slowLanded: alreadyUnlocked,
    openWhen: n.openWhen, riddle: n.riddle, hideEta: n.hideEta, scratchText: n.scratchText, coupon: n.coupon, stampId: n.stampId,
  })
}
const wire = (n: NoteRec): WireNote => ({
  id: n.id, text: n.text, phrase: n.phrase, paper: n.paper, cover: n.cover, unlockAt: n.unlockAt,
  created: n.created, author: n.author, adventurous: n.adventurous, drawing: n.drawing, mood: n.mood, alive: n.alive,
  melody: cleanMelody(n.melody), replyTo: cleanReplyBond(n.replyTo),
  openWhen: n.openWhen, riddle: n.riddle, hideEta: n.hideEta, scratchText: n.scratchText, coupon: n.coupon, stampId: n.stampId,
})

export function redeemCoupon(n: NoteRec) {
  if (!n.coupon || n.coupon.redeemedAt) return
  const at = Date.now()
  n.coupon = { ...n.coupon, redeemedAt: at }
  save()
  const p = pactOf(n.pact)
  if (p) void send(p, { t: 'coupon', id: n.id, at })
}

export async function sendBlindPrompt(p: PactRec, item: BlindPromptRec) {
  return send(p, { t: 'blind', id: item.id, kind: item.kind, prompt: item.prompt, answer: item.myAnswer, createdAt: item.createdAt })
}

export async function sendMorningJar(p: PactRec, item: JarRec) {
  const { from: _, ...rest } = item
  return send(p, { t: 'jar', item: rest })
}

export async function sendWarmGift(p: PactRec, item: WarmGiftRec) {
  const { from: _, ...rest } = item
  return send(p, { t: 'warm_gift', item: rest })
}

export async function sendCity(p: PactRec, city: string) {
  p.myCity = city.trim().slice(0, 24)
  save()
  return send(p, { t: 'city', city: p.myCity })
}

export async function sendWishlist(p: PactRec, items: NonNullable<PactRec['wishlist']>) {
  p.wishlist = items
  save()
  return send(p, { t: 'wishlist', items })
}

// ---------------- 纸匣 ----------------
export interface SealResult { box: BoxRec; link: string; code: string; delivered: boolean }

export async function sealAndSend(p: PactRec, noteIds: string[], slow?: number): Promise<SealResult> {
  const notes = db.notes.filter(n => noteIds.includes(n.id))
  const id = uid(8)
  const code = randCode()
  const secret = randKey()
  const sealed = Date.now()
  // 相对延时慢递（如 15 秒体验档）在寄出瞬间才起算 unlockAt，避免案头放一会儿就提前过期
  for (const n of notes) {
    if (n.slowDelayMs && n.slowDelayMs > 0) {
      n.unlockAt = sealed + n.slowDelayMs
      n.slowLanded = false
    }
  }
  const wireNotes = notes.map(wire)
  const chars = wireNotes.reduce((a, n) => a + JSON.stringify(n).length, 0)
  if (chars > MAX_BOX_CHARS) throw new Error('这只纸匣太鼓了：手绘笔画太多，分几只装吧')
  const payload = { v: 1, pact: { id: p.id, key: p.key, seed: p.seed, from: me().name, fromId: me().id, sceneId: p.sceneId || 'creek' }, box: { id, sealed, slow, notes: wireNotes }, hash: await sha(notes.map(n => n.id + n.text + drawingChars(n.drawing)).join('|')) }
  const enc = await sealBox(payload, secret, code)
  let ref = 'd:' + enc
  let revokeToken: string | undefined
  if (online || await ping()) {
    try {
      const r = await fetch(apiBase() + '/api/box', { method: 'POST', headers: authHeaders({ 'content-type': 'application/json' }), body: JSON.stringify({ data: enc }) })
      if (r.ok) {
        const resJson = await r.json()
        ref = 's:' + resJson.id
        revokeToken = resJson.revokeToken
      }
    } catch {}
  }
  const link = `${base()}#/box/${secret}/${ref}`
  const box: BoxRec = { id, pact: p.id, dir: 'out', notes: noteIds, sealed, code, link, slow, revokeToken }
  db.boxes.push(box)
  for (const n of notes) { n.status = 'sent'; n.box = id }
  save()
  let delivered = false
  if (p.joined && p.kind === 'duo') delivered = await send(p, { t: 'box', box: payload.box })
  return { box, link, code, delivered }
}

export async function sendPlane(p: PactRec, noteId: string) {
  const n = db.notes.find(x => x.id === noteId)!
  if (!p.joined) return false
  if (n.slowDelayMs && n.slowDelayMs > 0) {
    n.unlockAt = Date.now() + n.slowDelayMs
    n.slowLanded = false
  }
  const w = wire(n)
  if (JSON.stringify(w).length > MAX_PLANE_CHARS) throw new Error('这张画的笔画太多，纸飞机载不动，封成纸匣寄吧')
  const ok = await send(p, { t: 'plane', note: w })
  n.status = 'sent'; n.box = 'plane:' + n.id; save()
  return ok
}

export function canRecall(b: BoxRec) {
  return b.dir === 'out' && !b.recalled && Date.now() - b.sealed < 24 * 3600e3 && db.notes.filter(n => n.box === b.id).every(n => !n.receipt?.opened)
}
export async function recall(b: BoxRec): Promise<{ ok: boolean; serverRevoked: boolean; message: string }> {
  const p = pactOf(b.pact)!
  const sid = b.link?.match(/\/s:([\w-]+)$/)?.[1]
  let serverRevoked = false
  if (sid) {
    try {
      const r = await fetch(`${apiBase()}/api/box/${sid}/revoke`, {
        method: 'POST',
        headers: authHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ revokeToken: b.revokeToken || '' }),
      })
      if (r.ok || r.status === 404) {
        serverRevoked = true
      } else {
        const d = await r.json().catch(() => ({}))
        return { ok: false, serverRevoked: false, message: d.error || `服务端未能撤回公开件（HTTP ${r.status}），请稍后重试` }
      }
    } catch {
      return { ok: false, serverRevoked: false, message: '当前离线或连不上信使，公开纸匣链接尚未销毁，请联网后再点收回' }
    }
  }
  b.recalled = true
  for (const n of db.notes.filter(n => n.box === b.id)) { n.status = 'draft'; n.box = undefined }
  save()
  await send(p, { t: 'recall', box: b.id })
  if (sid && serverRevoked) {
    return { ok: true, serverRevoked: true, message: '纸匣已收回案头，服务端公开链接已确认销毁' }
  }
  return { ok: true, serverRevoked: false, message: '纸匣已收回案头并通知同庭对方（离线直链不含服务端副本，无法远程销毁已复制的直链）' }
}

export async function fetchBox(ref: string) {
  if (ref.startsWith('d:')) return ref.slice(2)
  const r = await fetch(`${apiBase()}/api/box/${ref.slice(2)}`)
  if (r.status === 429) throw new Error('试得太频繁了，请稍等一会儿再输入口令')
  if (!r.ok) throw new Error('这个纸匣不在信使这里了（可能已过期）')
  return (await r.json()).data as string
}
export async function claimBox(enc: string, secret: string, code: string) {
  const data = await openBox<any>(enc, secret, code)
  return data as { pact: { id: string; key: string; seed: number; from: string; fromId: string; sceneId?: string }; box: { id: string; sealed: number; slow?: number; notes: WireNote[] } }
}
export async function acceptBox(d: Awaited<ReturnType<typeof claimBox>>) {
  if (d.pact.fromId === me().id) throw new Error('这是你自己封的纸匣，换个设备或发给对方试试')
  d.box.notes = (Array.isArray(d.box.notes) ? d.box.notes : []).filter(n => n && typeof n === 'object').slice(0, MAXN)
  const sid = normalizeSceneId(d.pact.sceneId)
  let p = pactOf(d.pact.id)
  if (p && (p.key !== d.pact.key || (p.peerId && p.peerId !== d.pact.fromId))) throw new Error('这个纸匣和已有的纸约对不上，没有收下')
  if (!p) { p = { id: d.pact.id, key: d.pact.key, peer: d.pact.from, peerId: d.pact.fromId, kind: 'duo', created: Date.now(), seed: d.pact.seed, joined: true, since: 0, gentle: true, sceneId: sid }; db.pacts.push(p) }
  if (!db.boxes.some(b => b.id === d.box.id)) {
    db.boxes.push({ id: d.box.id, pact: p.id, dir: 'in', notes: d.box.notes.map(n => n.id), sealed: d.box.sealed, slow: d.box.slow, from: d.pact.from })
    for (const n of d.box.notes) addIncoming(p, n, d.box.id)
  }
  save()
  send(p, { t: 'hello', name: me().name })
  return p
}

export async function receipt(n: NoteRec, kind: 'opened' | 'released') {
  const p = pactOf(n.pact); if (!p || n.from !== 'peer') return
  await send(p, { t: 'receipt', note: n.id, [kind]: Date.now() } as Msg)
}
export async function reply(n: NoteRec, text: string) {
  n.reply = text; n.replyAt = Date.now(); n.replyBy = 'me'; save()
  const p = pactOf(n.pact); if (p) await send(p, { t: 'reply', note: n.id, text, at: n.replyAt })
}
export async function sendStar(p: PactRec) { await send(p, { t: 'star' }) }
export async function sendNudge(p: PactRec, k: string) { return send(p, { t: 'nudge', k }) }
export async function sendWeather(p: PactRec, k: string) { p.myWeather = { k, at: Date.now() }; save(); return send(p, { t: 'weather', k, at: p.myWeather.at }) }
export async function sendDates(p: PactRec) { return send(p, { t: 'dates', met: p.met ?? '', meet: p.meet ?? '' }) }
export async function sendScene(p: PactRec, sceneId: SceneId) { p.sceneId = normalizeSceneId(sceneId); save(); return send(p, { t: 'scene', sceneId: p.sceneId }) }

/** 记录双人合折纪念册，并在双人纸约中持久化待同步标记、自动补发防止单边留念 */
export function recordKeepsake(p: PactRec, item: KeepsakeRec, syncToPeer = true): boolean {
  if (!p.keepsakes) p.keepsakes = []
  if (p.keepsakes.some(k => k.id === item.id)) return false
  const rec: KeepsakeRec = { ...item, synced: !(syncToPeer && p.kind === 'duo' && p.joined) }
  p.keepsakes.push(rec)
  save()
  if (!rec.synced) syncPendingKeepsakes(p)
  return true
}

const keepsakeSending = new Set<string>()
export function syncPendingKeepsakes(p: PactRec) {
  if (p.kind !== 'duo' || !p.joined || !p.keepsakes?.length) return
  for (const k of p.keepsakes) {
    if (k.synced !== false) continue
    const sk = `${p.id}:${k.id}`
    if (keepsakeSending.has(sk)) continue
    keepsakeSending.add(sk)
    void send(p, { t: 'keepsake', item: { ...k, synced: true } })
      .then(() => { k.synced = true; save() })
      .catch(() => {})
      .finally(() => { keepsakeSending.delete(sk) })
  }
}

export interface MyFeedbackItem {
  id: string
  category: 'suggestion' | 'bug' | 'other'
  content: string
  createdAt: number
  processedAt: number | null
  adminReply: string
}

/** 读取当前登录账号提交过的反馈及其处理状态与作者回复 */
export async function fetchMyFeedbacks(): Promise<MyFeedbackItem[]> {
  if (!getAuthToken()) return []
  const r = await fetch(`${apiBase()}/api/feedback/mine`, {
    headers: authHeaders(),
    cache: 'no-store',
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || '读取反馈记录失败')
  return Array.isArray(d.items) ? d.items : []
}

/** 提交意见建议或 Bug 反馈（文字 + 最多 3 张前端压缩图） */
export async function submitFeedback(payload: {
  category: 'suggestion' | 'bug' | 'other'
  content: string
  contact?: string
  authorName?: string
  images: string[]
}): Promise<{ ok: boolean; id: string; emailed: boolean; message: string }> {
  const r = await fetch(`${apiBase()}/api/feedback`, {
    method: 'POST',
    headers: authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify(payload),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || '提交反馈失败，请稍后再试')
  return d
}

let timer: number | undefined
export function startSync() {
  if (timer) return
  ping().then(poll)
  timer = window.setInterval(poll, 6000)
  window.addEventListener('online', () => poll())
}
