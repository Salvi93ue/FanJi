// 凡几 v5 · 本地数据与状态管理（localStorage + 账号会话 + 防复活清空）
import type { Drawing } from './drawing'
import type { SceneId } from './engine/scenes'

export interface Profile {
  id: string
  name: string
  created: number
  mode?: 'guest' | 'account'
  userId?: string
  username?: string
}

export interface KeepsakeRec {
  id: string
  kind: 'biyi' | 'bingdi' | 'starbottle' | 'tongxin'
  title: string
  myPhrase: string
  peerPhrase: string
  myAuthor: string
  peerAuthor: string
  at: number
  /** 是否已成功入队或同步给对方（防中途关闭应用导致单边留念） */
  synced?: boolean
}

export interface ReplyBond {
  id: string
  phrase: string
  author: string
}

export interface BlindPromptRec {
  id: string
  kind: 'qa' | 'poem'
  prompt: string
  myAnswer?: string
  peerAnswer?: string
  createdAt: number
}

export interface JarRec {
  id: string
  title: string
  from: 'me' | 'peer'
  author: string
  items: { text: string; phrase: string; drawnDay?: string }[]
  createdAt: number
}

export interface WarmGiftRec {
  id: string
  from: 'me' | 'peer'
  author: string
  kind: 'stove' | 'tea' | 'lantern'
  level: 1 | 2 | 3
  createdAt: number
  openedAt?: number
}

export interface PactRec {
  id: string; key: string; peer: string; peerId?: string
  kind: 'duo' | 'self' | 'demo'
  created: number; seed: number; joined: boolean; since: number
  gentle: boolean
  /** 当前纸庭场景（v5 五境，默认竹溪小院 creek） */
  sceneId?: SceneId
  /** 认识那天（YYYY-MM-DD），双方同步 */
  met?: string
  /** 下次见面（YYYY-MM-DD），双方同步 */
  meet?: string
  /** 今天的心情天气 */
  myWeather?: { k: string; at: number }
  peerWeather?: { k: string; at: number }
  /** 双人同庭合折信物纪念册（双方同步留存） */
  keepsakes?: KeepsakeRec[]
  /** 同题盲答 & 双盲诗 */
  blindPrompts?: BlindPromptRec[]
  /** 早安纸条玻璃瓶 */
  jars?: JarRec[]
  /** 可自主点开的暖手小物（不点开绝不烘干对方院子的雨雪） */
  warmGifts?: WarmGiftRec[]
  /** 双方所在城市（仅选城市名，零 GPS 定位） */
  myCity?: string
  peerCity?: string
  /** 见面愿望折页（必做 / 有空做 / 日常小事） */
  wishlist?: { id: string; tier: 'must' | 'maybe' | 'daily'; text: string; done?: boolean }[]
  /** 邮印簿选中的信封贴票 */
  activeStamp?: string
}

export type NoteStatus = 'draft' | 'sent' | 'arrived' | 'opened' | 'released'
export interface NoteRec {
  id: string; pact: string; from: 'me' | 'peer'; author: string
  text: string; phrase: string; paper: string; cover?: string
  unlockAt?: number; created: number; status: NoteStatus; box?: string
  openedAt?: number; releasedAt?: number
  reply?: string; replyAt?: number; replyBy?: 'me' | 'peer'
  receipt?: { opened?: number; released?: number }
  adventurous?: boolean
  /** 手绘笔画（归一化、已清洗） */
  drawing?: Drawing
  /** 画活了：放进纸庭后，用这张画的样子走来走去 */
  alive?: boolean
  /** 纸笺心情 */
  mood?: string
  /** 八音盒纸孔条旋律（0..7 五声音阶，最多 12 颗音符，端到端加密随信寄送） */
  melody?: number[]
  /** 回折一封 · 两相羁绊：记录这张纸笺在回应哪一只折物 */
  replyTo?: ReplyBond
  /** 慢递相对延时（毫秒，如 15s 体验慢递在寄出瞬间再落定 unlockAt） */
  slowDelayMs?: number
  /** 慢递飞鸽到点落庭是否已提醒 */
  slowLanded?: boolean
  /** 情境拆封信（Open When，如「当你难过时再拆」） */
  openWhen?: string
  /** 暗号小谜题（答对才展信） */
  riddle?: { q: string; a: string }
  /** 不预告藏话日历：未到 unlockAt 前在橱柜隐藏，到点才突然浮现 */
  hideEta?: boolean
  /** 宣纸金箔刮刮暗签：藏在金箔遮罩下的悄悄话 */
  scratchText?: string
  /** 心意兑换券（纯自勾选核销，零真实消费） */
  coupon?: { title: string; detail?: string; redeemedAt?: number }
  /** 信封所贴邮票 ID（关联邮印簿） */
  stampId?: string
}

export const MOOD_CN: Record<string, string> = {
  plain: '平常', happy: '开心', sad: '难过', love: '心动', calm: '平静',
  anxious: '有点不安', tired: '累了', grateful: '感激', hopeful: '期待',
  miss: '想念', wronged: '委屈', shy: '害羞', proud: '骄傲', sorry: '抱歉',
}

export interface BoxRec {
  id: string; pact: string; dir: 'out' | 'in'; notes: string[]; sealed: number
  code?: string; link?: string; recalled?: boolean; slow?: number; from?: string
  /** 服务端一次性防越权吊销令牌 */
  revokeToken?: string
}

export interface OutboxItem { pact: string; msg: any; mid?: string }
interface DB {
  v: 1
  profile: Profile | null
  pacts: PactRec[]
  notes: NoteRec[]
  boxes: BoxRec[]
  outbox: OutboxItem[]
}

const KEY = 'fanji.v1'
const TOKEN_KEY = 'fanji.auth.token'
const REV_KEY = 'fanji.backup.rev'

const load = (): DB => {
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s) } catch {}
  return { v: 1, profile: null, pacts: [], notes: [], boxes: [], outbox: [] }
}
export const db: DB = load()
const subs = new Set<() => void>()
let ver = 0
export const version = () => ver
let lastQuotaWarn = 0
export let lastSaveError = ''
export function save(): boolean {
  ver++
  let ok = true
  try {
    localStorage.setItem(KEY, JSON.stringify(db))
    lastSaveError = ''
  } catch (e) {
    ok = false
    lastSaveError = e instanceof Error ? e.message : '本机存储写入失败'
    console.warn('存储失败', e)
    const now = Date.now()
    if (now - lastQuotaWarn > 10_000) {
      lastQuotaWarn = now
      try {
        window.dispatchEvent(new CustomEvent('fanji-notice', { detail: '本机存储空间已满，改动未能落盘！请先去右上角 ⚙ 设置里导出备份并清理旧数据' }))
      } catch {}
    }
  }
  for (const f of subs) f()
  return ok
}
export function subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } }
export const uid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('')

export const pactOf = (id: string) => db.pacts.find(p => p.id === id)
export const notesOf = (pact: string) => db.notes.filter(n => n.pact === pact)

/** 接收方橱柜里的：已送达、未拆 */
export const inCabinet = (n: NoteRec, p: PactRec, now = Date.now()) => {
  if (n.status !== 'arrived' || !(n.from === 'peer' || p.kind === 'self')) return false
  if (n.hideEta && n.unlockAt && n.unlockAt > now) return false
  return true
}
/** 正在飞来的慢递纸笺（已送达信箱但尚未到邮戳拆封时刻） */
export const isInTransit = (n: NoteRec, p: PactRec, now = Date.now()) => inCabinet(n, p) && !!n.unlockAt && n.unlockAt > now
/** 住进纸庭的：我拆开放进去的，或对方拆开放进去的（回执） */
export const inGarden = (n: NoteRec) => n.status === 'released' || (n.from === 'me' && !!n.receipt?.released)

/** 清洗八音盒音符数组（0..7 整数，最长 12 音） */
export function cleanMelody(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out = raw
    .map(v => Math.floor(Number(v)))
    .filter(v => Number.isFinite(v) && v >= 0 && v <= 7)
    .slice(0, 12)
  return out.length ? out : undefined
}

/** 清洗回折羁绊引用 */
export function cleanReplyBond(raw: unknown): ReplyBond | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' ? o.id.trim().slice(0, 24) : ''
  const phrase = typeof o.phrase === 'string' ? o.phrase.trim().slice(0, 20) : ''
  const author = typeof o.author === 'string' ? o.author.trim().slice(0, 12) : ''
  if (!id || !phrase) return undefined
  return { id, phrase, author: author || 'TA' }
}

// 拆信页点击「回折一封」时暂存目标，落笔页自动读取并挂上羁绊签
const pendingReplies = new Map<string, ReplyBond>()
export const setPendingReply = (pactId: string, bond: ReplyBond | null) => {
  if (!bond) pendingReplies.delete(pactId)
  else pendingReplies.set(pactId, bond)
}
export const consumePendingReply = (pactId: string): ReplyBond | null => {
  const b = pendingReplies.get(pactId) ?? null
  pendingReplies.delete(pactId)
  return b
}

// ---------------- 账号 Token 与备份版本 ----------------
export const getAuthToken = () => { try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' } }
export function setAuthToken(tok: string) {
  try {
    if (!tok) localStorage.removeItem(TOKEN_KEY)
    else localStorage.setItem(TOKEN_KEY, tok)
  } catch {}
  save()
}
const revKeyFor = (userId?: string) => userId ? `${REV_KEY}.${userId}` : REV_KEY
export const getBackupRev = (userId?: string) => {
  try { return Number(localStorage.getItem(revKeyFor(userId || db.profile?.userId)) || 0) || 0 } catch { return 0 }
}
export function setBackupRev(rev: number, userId?: string) {
  try { localStorage.setItem(revKeyFor(userId || db.profile?.userId), String(Math.max(0, Math.floor(rev)))) } catch {}
}

// ---------------- 收藏（本机 + 备份） ----------------
const FAV = 'fanji.favs'
export function favIds(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(FAV) || '[]')
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}
export const isFav = (id: string) => favIds().includes(id)
export function toggleFav(id: string) {
  const a = favIds()
  const i = a.indexOf(id)
  if (i >= 0) a.splice(i, 1)
  else a.unshift(id)
  try { localStorage.setItem(FAV, JSON.stringify(a.slice(0, 800))) } catch {}
  save()
}

// ---------------- 纸庭外来事件队列 ----------------
export interface GardenEvent { kind: 'nudge' | 'weather' | 'fest'; k: string; who: string; mine?: boolean; at: number }
const QK = (pact: string) => `fanji.queue.${pact}`
export function enqueue(pact: string, ev: GardenEvent) {
  try {
    const a = JSON.parse(localStorage.getItem(QK(pact)) || '[]')
    const list = Array.isArray(a) ? a : []
    list.push(ev)
    localStorage.setItem(QK(pact), JSON.stringify(list.slice(-20)))
  } catch {}
}
export function drainQueue(pact: string): GardenEvent[] {
  try {
    const a = JSON.parse(localStorage.getItem(QK(pact)) || '[]')
    localStorage.removeItem(QK(pact))
    return Array.isArray(a) ? a.filter(x => x && typeof x.k === 'string' && typeof x.kind === 'string') : []
  } catch { return [] }
}

export function bumpNudge(pact: string, k: string) {
  try {
    const key = `fanji.nudges.${pact}`
    const o = JSON.parse(localStorage.getItem(key) || '{}') || {}
    o[k] = (Number(o[k]) || 0) + 1
    localStorage.setItem(key, JSON.stringify(o))
  } catch {}
}
export function nudgeCounts(pact: string): Record<string, number> {
  try { const o = JSON.parse(localStorage.getItem(`fanji.nudges.${pact}`) || '{}'); return o && typeof o === 'object' ? o : {} } catch { return {} }
}

export function todayOpened(box: string) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0)
  return db.notes.filter(n => n.box === box && n.openedAt && n.openedAt >= d0.getTime()).length
}

/** 完整导出（v2：纳入收藏、星星计数、轻语统计与所有纸庭存档） */
export function exportData() {
  const gardens = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('fanji.garden.')).map(k => [k, localStorage.getItem(k)]))
  const nudges = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('fanji.nudges.')).map(k => [k, localStorage.getItem(k)]))
  const stars = Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('fanji.stars.')).map(k => [k, localStorage.getItem(k)]))
  return JSON.stringify({ ...db, schemaVer: 2, favs: favIds(), gardens, nudges, stars }, null, 2)
}

// ---------------- 防复活清空钩子（根治 A-04） ----------------
const wipeHooks = new Set<() => void>()
export function onBeforeWipe(fn: () => void) { wipeHooks.add(fn); return () => { wipeHooks.delete(fn) } }

export function wipeLocalOnly() {
  for (const fn of wipeHooks) { try { fn() } catch {} }
  for (const k of Object.keys(localStorage)) if (k.startsWith('fanji')) localStorage.removeItem(k)
  db.profile = null; db.pacts = []; db.notes = []; db.boxes = []; db.outbox = []
}

export function wipe() {
  wipeLocalOnly()
  location.hash = '#/'
  location.reload()
}
