import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { subscribe, version, db, exportData, wipe, save, getAuthToken, setBackupRev, cleanMelody, cleanReplyBond } from './store'
import type { BoxRec, NoteRec, PactRec, Profile, KeepsakeRec } from './store'
import { cleanDrawing } from './drawing'
import { Home } from './pages/Home'
import { PactPage } from './pages/Pact'
import { Join, Receive, Play } from './pages/Other'
import {
  startSync, onNotice, publicBase, setPublicBase, apiBase, setApiBase, ping, isLocalUrl,
  authLogin, authLogout, authMe, updateNotifyMail, pushCloudBackup, pullCloudBackup, fetchMyFeedbacks,
  type AuthUser,
} from './sync'
import { generateChineseMnemonic } from './mnemonic'
import { normalizeSceneId } from './engine/scenes'
import { AI_PRESETS, getAiConfig, setAiConfig, fetchAiStatus, testAiConnection, type AiConfig } from './ai'
import { Help, AUTHOR_EMAIL } from './ui/Help'
import { AuthModal } from './ui/AuthModal'
import { FeedbackModal } from './ui/FeedbackModal'
import { EmailAccess } from './ui/EmailAccess'
import { AdminLogin } from './ui/AdminLogin'
import { refreshDemo, ensureDemo } from './demo'
import './drawing.css'
import './upgrade.css'
import './v4.css'
import './v5.css'
import './polish.css'

// 工信部 ICP 备案号（可在构建时用 VITE_ICP 覆盖；留空则不显示页脚）
const ICP_NO = ((import.meta.env.VITE_ICP as string | undefined) ?? '浙ICP备2026115153号').trim()

export const go = (path: string) => { location.hash = '#' + path; scrollTo({ top: 0 }) }
export const useStore = () => useSyncExternalStore(subscribe, version)

let pushToast: (m: string) => void = () => {}
export const toast = (m: string) => pushToast(m)

const useRoute = () => {
  const [h, setH] = useState(location.hash.slice(1) || '/')
  useEffect(() => { const f = () => setH(location.hash.slice(1) || '/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h
}

// ---------------- 显示偏好（减少动画，兼容系统设置） ----------------
type Motion = 'auto' | 'reduce'
const MOTION_KEY = 'fanji.motion'
const readMotion = (): Motion => { try { return localStorage.getItem(MOTION_KEY) === 'reduce' ? 'reduce' : 'auto' } catch { return 'auto' } }
const applyMotion = (m: Motion) => { document.documentElement.dataset.motion = m === 'reduce' ? 'reduce' : 'auto' }

// ---------------- 备份校验与恢复（兼容 v1 与 v2 云匣/收藏/轻语/星星） ----------------
const NOTE_STATUS = ['draft', 'sent', 'arrived', 'opened', 'released']
interface Backup {
  v: 1
  profile: Profile | null
  pacts: PactRec[]
  notes: NoteRec[]
  boxes: BoxRec[]
  gardens: Record<string, string>
  favs?: string[]
  nudges?: Record<string, string>
  stars?: Record<string, string>
}
type ParseResult = { ok: true; data: Backup; drawings: number } | { ok: false; error: string }
const bad = (error: string): ParseResult => ({ ok: false, error })

/** 严格校验：任何一处不合法就整份拒绝，绝不半途改本机数据 */
function parseBackup(text: string): ParseResult {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { return bad('这不是一个 JSON 备份文件。') }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bad('备份内容不是一个对象。')
  const o = raw as Record<string, unknown>
  if (Number(o.v) !== 1) return bad('备份版本不认识：需要 v: 1 的凡几备份。')

  let profile: Profile | null = null
  if (o.profile !== undefined && o.profile !== null) {
    if (typeof o.profile !== 'object' || Array.isArray(o.profile)) return bad('profile 字段损坏。')
    const p = o.profile as Record<string, unknown>
    if (typeof p.id !== 'string' || !p.id) return bad('profile 缺少 id。')
    if (typeof p.name !== 'string' || !p.name) return bad('profile 缺少名字。')
    profile = { id: p.id, name: p.name.slice(0, 24), created: typeof p.created === 'number' && Number.isFinite(p.created) ? p.created : Date.now() }
  }

  if (!Array.isArray(o.pacts)) return bad('pacts 不是列表。')
  const pacts: PactRec[] = []
  for (let i = 0; i < o.pacts.length; i++) {
    const p = o.pacts[i] as Record<string, unknown>
    const at = `第 ${i + 1} 个纸约`
    if (!p || typeof p !== 'object' || Array.isArray(p)) return bad(`${at}不是对象。`)
    if (typeof p.id !== 'string' || !p.id) return bad(`${at}缺少 id。`)
    if (typeof p.peer !== 'string') return bad(`${at}缺少对方名字。`)
    if (p.kind !== 'duo' && p.kind !== 'self' && p.kind !== 'demo') return bad(`${at}的类型不认识。`)
    if (p.kind !== 'demo' && (typeof p.key !== 'string' || !p.key)) return bad(`${at}缺少钥匙。`)
    if (p.kind === 'demo' && typeof p.key !== 'string') p.key = ''
    if (typeof p.created !== 'number' || !Number.isFinite(p.created)) return bad(`${at}的时间损坏。`)
    if (typeof p.seed !== 'number' || !Number.isFinite(p.seed)) return bad(`${at}的种子损坏。`)
    p.joined = typeof p.joined === 'boolean' ? p.joined : p.kind !== 'duo'
    p.since = typeof p.since === 'number' && Number.isFinite(p.since) ? p.since : 0
    p.gentle = typeof p.gentle === 'boolean' ? p.gentle : true
    p.sceneId = normalizeSceneId(typeof p.sceneId === 'string' ? p.sceneId : undefined)
    if (Array.isArray(p.keepsakes)) {
      p.keepsakes = p.keepsakes.filter((k: any) => k && typeof k === 'object' && typeof k.id === 'string' && typeof k.title === 'string')
    } else {
      delete p.keepsakes
    }
    pacts.push(p as unknown as PactRec)
  }
  const pactIds = new Set(pacts.map(p => p.id))
  if (pactIds.size !== pacts.length) return bad('备份里有重复的纸约。')

  if (!Array.isArray(o.notes)) return bad('notes 不是列表。')
  if (o.notes.length > 5000) return bad('纸笺超过 5000 张，先确认这是凡几的备份。')
  const notes: NoteRec[] = []
  let drawings = 0
  for (let i = 0; i < o.notes.length; i++) {
    const n = o.notes[i] as Record<string, unknown>
    const at = `第 ${i + 1} 张纸笺`
    if (!n || typeof n !== 'object' || Array.isArray(n)) return bad(`${at}不是对象。`)
    if (typeof n.id !== 'string' || !n.id) return bad(`${at}缺少 id。`)
    if (typeof n.pact !== 'string' || !n.pact) return bad(`${at}缺少所属纸约。`)
    if (n.from !== 'me' && n.from !== 'peer') return bad(`${at}的来源不认识。`)
    if (typeof n.text !== 'string' || typeof n.phrase !== 'string') return bad(`${at}的文字损坏。`)
    if (typeof n.author !== 'string') return bad(`${at}缺少作者。`)
    if (typeof n.created !== 'number' || !Number.isFinite(n.created)) return bad(`${at}的时间损坏。`)
    if (typeof n.status !== 'string' || !NOTE_STATUS.includes(n.status)) return bad(`${at}的状态不认识。`)
    if (n.paper !== undefined && typeof n.paper !== 'string') return bad(`${at}的纸色损坏。`)
    if (typeof n.paper !== 'string' || !n.paper) n.paper = 'plain'
    if (!pactIds.has(n.pact as string)) return bad(`${at}找不到所属的纸约。`)
    if (n.drawing !== undefined && n.drawing !== null) {
      const src = n.drawing as Record<string, unknown>
      const empty = !!src && typeof src === 'object' && !Array.isArray(src) && src.v === 1 && Array.isArray(src.s) && src.s.length === 0
      const d = cleanDrawing(n.drawing)
      if (d) { n.drawing = d; drawings++ }
      else if (empty) { delete n.drawing }
      else return bad(`${at}的手绘格式不对，已停止恢复（本机数据没有改动）。`)
    }
    n.melody = cleanMelody(n.melody)
    n.replyTo = cleanReplyBond(n.replyTo)
    notes.push(n as unknown as NoteRec)
  }

  if (o.boxes !== undefined) {
    if (!Array.isArray(o.boxes)) return bad('boxes 不是列表。')
    for (let i = 0; i < o.boxes.length; i++) {
      const b = o.boxes[i] as Record<string, unknown>
      const at = `第 ${i + 1} 个纸匣`
      if (!b || typeof b !== 'object' || Array.isArray(b)) return bad(`${at}不是对象。`)
      if (typeof b.id !== 'string' || !b.id || typeof b.pact !== 'string') return bad(`${at}缺少 id 或纸约。`)
      if (b.dir !== 'out' && b.dir !== 'in') return bad(`${at}的方向不认识。`)
      if (!Array.isArray(b.notes) || typeof b.sealed !== 'number' || !Number.isFinite(b.sealed)) return bad(`${at}的折物或时间损坏。`)
      if (!pactIds.has(b.pact as string)) return bad(`${at}找不到所属的纸约。`)
    }
  }

  const gardens: Record<string, string> = {}
  if (o.gardens !== undefined) {
    if (!o.gardens || typeof o.gardens !== 'object' || Array.isArray(o.gardens)) return bad('gardens 损坏。')
    for (const [k, v] of Object.entries(o.gardens as Record<string, unknown>)) {
      if (!k.startsWith('fanji.garden.')) return bad(`不认识的数据键：${k}`)
      if (typeof v !== 'string') return bad(`纸庭「${k}」不是文本。`)
      try {
        const g = JSON.parse(v)
        if (!g || typeof g !== 'object' || Array.isArray(g)) throw new Error('x')
        if (typeof g.t !== 'number' || !Number.isFinite(g.t) || typeof g.seed !== 'number' || !Number.isFinite(g.seed) || !Array.isArray(g.ents)) throw new Error('x')
      } catch { return bad(`纸庭「${k}」的存档结构损坏，已停止恢复。`) }
      gardens[k] = v
    }
  }

  const favs = Array.isArray(o.favs) ? o.favs.filter((x): x is string => typeof x === 'string') : undefined
  const readStrMap = (src: unknown, prefix: string) => {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return undefined
    const out: Record<string, string> = {}
    for (const [k, v] of Object.entries(src as Record<string, unknown>)) {
      if (k.startsWith(prefix) && typeof v === 'string') out[k] = v
    }
    return out
  }
  const nudges = readStrMap(o.nudges, 'fanji.nudges.')
  const stars = readStrMap(o.stars, 'fanji.stars.')

  return { ok: true, data: { v: 1, profile, pacts, notes, boxes: (o.boxes as BoxRec[] | undefined) ?? [], gardens, favs, nudges, stars }, drawings }
}

function writeGardens(gardens: Record<string, string>, replace: boolean) {
  let n = 0
  if (replace) for (const k of Object.keys(localStorage)) if (k.startsWith('fanji.garden.')) localStorage.removeItem(k)
  for (const [k, v] of Object.entries(gardens)) {
    if (replace || !localStorage.getItem(k)) {
      try { localStorage.setItem(k, v); n++ } catch {}
    }
  }
  return n
}

function writeExtras(data: Backup, replace: boolean) {
  if (data.favs) {
    try {
      const cur: string[] = replace ? [] : JSON.parse(localStorage.getItem('fanji.favs') || '[]')
      const merged = Array.from(new Set([...(Array.isArray(cur) ? cur : []), ...data.favs])).slice(0, 800)
      localStorage.setItem('fanji.favs', JSON.stringify(merged))
    } catch {}
  }
  for (const map of [data.nudges, data.stars]) {
    if (!map) continue
    for (const [k, v] of Object.entries(map)) {
      if (replace || !localStorage.getItem(k)) {
        try { localStorage.setItem(k, v) } catch {}
      }
    }
  }
}

function mergeBackup(data: Backup) {
  const pMap = new Map(db.pacts.map(p => [p.id, p]))
  let pacts = 0
  for (const p of data.pacts) {
    const cur = pMap.get(p.id)
    if (!cur) { db.pacts.push(p); pMap.set(p.id, p); pacts++ }
    else {
      if (p.joined && !cur.joined) cur.joined = true
      if (p.peerId && !cur.peerId) cur.peerId = p.peerId
      if (p.sceneId && (!cur.sceneId || cur.sceneId === 'creek')) cur.sceneId = p.sceneId
      if (p.met && !cur.met) cur.met = p.met
      if (p.meet && !cur.meet) cur.meet = p.meet
      if (p.keepsakes?.length) {
        cur.keepsakes = cur.keepsakes ?? []
        const seen = new Set(cur.keepsakes.map((k: KeepsakeRec) => k.id))
        for (const k of p.keepsakes) if (!seen.has(k.id)) { cur.keepsakes.push(k); seen.add(k.id) }
      }
    }
  }
  const nMap = new Map(db.notes.map(n => [n.id, n]))
  let notes = 0
  for (const n of data.notes) {
    const cur = nMap.get(n.id)
    if (!cur) { db.notes.push(n); nMap.set(n.id, n); notes++ }
    else {
      if (n.receipt) cur.receipt = { ...cur.receipt, ...n.receipt }
      if (n.reply && (!cur.reply || (n.replyAt ?? 0) > (cur.replyAt ?? 0))) {
        cur.reply = n.reply; cur.replyAt = n.replyAt; cur.replyBy = n.replyBy
      }
      if (!cur.melody && n.melody) cur.melody = n.melody
      if (!cur.replyTo && n.replyTo) cur.replyTo = n.replyTo
      if (n.status === 'released' && cur.status !== 'released') { cur.status = 'released'; cur.releasedAt = n.releasedAt }
      else if (n.status === 'opened' && cur.status === 'arrived') { cur.status = 'opened'; cur.openedAt = n.openedAt }
    }
  }
  const bIds = new Set(db.boxes.map(b => b.id))
  let boxes = 0
  for (const b of data.boxes) if (!bIds.has(b.id)) { db.boxes.push(b); bIds.add(b.id); boxes++ }
  const gardens = writeGardens(data.gardens, false)
  writeExtras(data, false)
  let gotProfile = false
  if (!db.profile && data.profile) { db.profile = data.profile; gotProfile = true }
  save()
  return { pacts, notes, boxes, gardens, gotProfile }
}

function replaceBackup(data: Backup) {
  db.profile = data.profile
  db.pacts = data.pacts
  db.notes = data.notes
  db.boxes = data.boxes
  // 保留指向仍存在纸约的待发信件，避免替换备份时意外丢弃离线待发消息
  const pactIds = new Set(data.pacts.map(p => p.id))
  db.outbox = db.outbox.filter(o => pactIds.has(o.pact))
  writeGardens(data.gardens, true)
  writeExtras(data, true)
  save()
}

function downloadText(text: string, name: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const backupName = (tag = '') => `凡几备份-${new Date().toISOString().slice(0, 10)}${tag}.json`

export default function App() {
  const route = useRoute()
  useStore()
  const [toasts, setToasts] = useState<{ id: number; m: string }[]>([])
  const [settings, setSettings] = useState(false)
  const [authModal, setAuthModal] = useState<'login' | 'register' | null>(null)
  const [feedback, setFeedback] = useState(false)
  const [fbUnread, setFbUnread] = useState(false)
  const [help, setHelp] = useState(false)
  const [motion, setMotionState] = useState<Motion>(readMotion)
  const hasAccount = !!getAuthToken() && db.profile?.mode === 'account'
  const fbSeenKey = db.profile?.userId ? `fanji.fbSeenAt:${db.profile.userId}` : 'fanji.fbSeenAt'
  const backupCountKey = db.profile?.userId ? `fanji.lastBackupCount:${db.profile.userId}` : 'fanji.lastBackupCount'
  const lastBackupCount = (() => { try { return Number(localStorage.getItem(backupCountKey) || '0') } catch { return 0 } })()
  const needsBackupHint = hasAccount && db.notes.length >= 3 && (db.notes.length - lastBackupCount >= 3)

  useEffect(() => {
    if (route === '/admin/login' || !hasAccount) { setFbUnread(false); return }
    let active = true
    const check = () => {
      void fetchMyFeedbacks().then(items => {
        if (!active) return
        const latest = items.reduce((max, item) => Math.max(max, item.processedAt || 0), 0)
        const seen = Number(localStorage.getItem(fbSeenKey) || '0')
        setFbUnread(latest > seen)
      }).catch(() => {})
    }
    check()
    const timer = window.setInterval(check, 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [route, hasAccount, fbSeenKey])

  const setMotion = (m: Motion) => {
    setMotionState(m)
    try { localStorage.setItem(MOTION_KEY, m) } catch {}
    applyMotion(m)
  }

  useEffect(() => { applyMotion(motion) }, [motion])

  // 顶部朱砂阅读丝线 & 全站宣纸滚动浮现 (Scroll Reveal)
  useEffect(() => {
    let raf = 0
    const updateScroll = () => {
      raf = 0
      const el = document.documentElement
      const max = Math.max(1, el.scrollHeight - el.clientHeight)
      const p = Math.min(1, Math.max(0, window.scrollY / max))
      el.style.setProperty('--scroll-p', max <= 4 ? '0' : p.toFixed(4))
    }
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(updateScroll) }
    updateScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })

    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.reveal'))
    let io: IntersectionObserver | null = null
    if ('IntersectionObserver' in window && nodes.length) {
      io = new IntersectionObserver((entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            en.target.classList.add('in')
            io?.unobserve(en.target)
          }
        }
      }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' })
      for (const n of nodes) {
        const rect = n.getBoundingClientRect()
        if (rect.top < window.innerHeight * 0.96) n.classList.add('in')
        else io.observe(n)
      }
    } else {
      for (const n of nodes) n.classList.add('in')
    }
    // 兜底：避免极端视口或异步高度变化导致元素长期不可见
    const fallback = window.setTimeout(() => {
      for (const n of document.querySelectorAll<HTMLElement>('.reveal')) n.classList.add('in')
    }, 1800)

    return () => {
      if (raf) cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      io?.disconnect()
      window.clearTimeout(fallback)
    }
  }, [route])

  useEffect(() => {
    pushToast = (m) => { const id = Math.random(); setToasts(t => [...t, { id, m }].slice(-3)); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3600) }
    const off = onNotice(m => pushToast(m))
    const f = (e: Event) => pushToast((e as CustomEvent).detail)
    addEventListener('fanji-notice', f)
    startSync()
    refreshDemo()
    if ('Notification' in window && Notification.permission === 'default' && db.profile) setTimeout(() => Notification.requestPermission().catch(() => {}), 8000)
    return () => { off(); removeEventListener('fanji-notice', f) }
  }, [])

  // 对话框：body 滚动锁、纸庭交互锁、role/aria、Esc 退出、Tab 焦点环
  useEffect(() => {
    const enhance = () => {
      const masks = Array.from(document.querySelectorAll<HTMLElement>('.mask'))
      document.body.classList.toggle('modal-open', masks.length > 0)
      for (const mask of masks) {
        if (!mask.hasAttribute('role')) mask.setAttribute('role', 'presentation')
        const modal = mask.querySelector<HTMLElement>('.modal')
        if (!modal) continue
        if (!modal.hasAttribute('role')) modal.setAttribute('role', 'dialog')
        modal.setAttribute('aria-modal', 'true')
        if (!modal.hasAttribute('aria-label') && !modal.hasAttribute('aria-labelledby')) {
          const label = modal.querySelector('h2,h3,h4')?.textContent?.trim().slice(0, 40)
          if (label) modal.setAttribute('aria-label', label)
        }
        if (!modal.hasAttribute('tabindex')) modal.tabIndex = -1
      }
      const top = masks[masks.length - 1]
      const modal = top?.querySelector<HTMLElement>('.modal')
      if (modal && !modal.contains(document.activeElement)) modal.focus({ preventScroll: true })
    }
    const obs = new MutationObserver(enhance)
    obs.observe(document.body, { childList: true, subtree: true })
    const onKey = (e: KeyboardEvent) => {
      const masks = Array.from(document.querySelectorAll<HTMLElement>('.mask'))
      if (!masks.length) return
      const top = masks[masks.length - 1]
      if (e.key === 'Escape') {
        const closer = top.querySelector<HTMLElement>('.x, [data-modal-close]')
        if (closer) { e.preventDefault(); closer.click() }
        else {
          const btns = top.querySelectorAll<HTMLElement>('.modal .btn')
          if (btns.length) { e.preventDefault(); btns[btns.length - 1].click() }
        }
        return
      }
      if (e.key === 'Tab') {
        const items = Array.from(top.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
          .filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null)
        if (!items.length) return
        const first = items[0], last = items[items.length - 1]
        if (e.shiftKey && (document.activeElement === first || document.activeElement === top.querySelector('.modal'))) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    enhance()
    return () => {
      obs.disconnect()
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('modal-open')
    }
  }, [])

  if (route === '/admin/login') return <AdminLogin />
  const seg = route.split('/').filter(Boolean)
  let page: ReactNode
  if (seg[0] === 'p' && seg[1]) page = <PactPage id={seg[1]} tab={seg[2] || 'cabinet'} focus={seg[3]} />
  else if (seg[0] === 'j') page = <Join id={seg[1]} k={seg[2]} peer={seg[3] || 'TA'} seed={Number(seg[4]) || 1} sceneId={seg[5]} />
  else if (seg[0] === 'box') page = <Receive secret={seg[1]} refStr={seg.slice(2).join('/')} />
  else if (seg[0] === 'play') page = <Play />
  else if (seg[0] === 'pacts') page = <Home showPacts />
  else page = <Home />
  const landing = seg.length === 0
  return (
    <div className="app">
      <div className="scroll-thread" aria-hidden="true" />
      <header className={'top' + (landing ? ' on-hero' : '')}>
        <button type="button" className="logo" onClick={() => go('/')} aria-label="凡几 · 回首页">凡几<small>FANJI</small></button>
        <nav className="tabs" aria-label="主要页面">
          <button className={landing ? 'on' : ''} aria-current={landing ? 'page' : undefined} onClick={() => go('/')}>首页</button>
          <button className={seg[0] === 'play' ? 'on' : ''} aria-current={seg[0] === 'play' ? 'page' : undefined} onClick={() => go('/play')}>试纸台</button>
          {db.profile && <button className={seg[0] === 'pacts' ? 'on' : ''} aria-current={seg[0] === 'pacts' ? 'page' : undefined} onClick={() => go('/pacts')}>纸约</button>}
        </nav>
        <div className="top-actions">
          {hasAccount ? (
            <button
              type="button"
              className="user-pill"
              onClick={() => setSettings(true)}
              title={`已登录：${db.profile?.name}（点此管理名印与加密云匣）`}
            >
              <span className="seal user-seal">{(db.profile?.name || '我').slice(0, 1)}</span>
              <span className="user-name">{db.profile?.name}</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn zhu sm auth-top-btn"
              onClick={() => setAuthModal('login')}
            >登录 / 注册</button>
          )}
          <button
            type="button"
            className={'help-entry' + (fbUnread ? ' has-unread' : '')}
            onClick={() => setFeedback(true)}
            aria-haspopup="dialog"
            aria-expanded={feedback}
            title={fbUnread ? '你的反馈已处理，点此查看回复' : '建议与 Bug 反馈'}
          >
            <span className="help-ico" aria-hidden="true">✎</span><span className="help-txt">反馈</span>
            {fbUnread && <i className="acct-dot" aria-hidden="true" />}
          </button>
          <button type="button" className="help-entry" onClick={() => setHelp(true)} aria-haspopup="dialog" aria-expanded={help} title="怎么玩">
            <span className="help-ico" aria-hidden="true">?</span><span className="help-txt">怎么玩</span>
          </button>
          <button
            type="button"
            className={'gear' + (hasAccount ? ' signed' : '')}
            onClick={() => setSettings(true)}
            aria-haspopup="dialog"
            aria-label="设置"
            title={needsBackupHint ? '有新的纸笺尚未上传加密云匣，点此打开设置' : '设置'}
          >⚙{(hasAccount || needsBackupHint) && <i className="acct-dot" aria-hidden="true" />}</button>
        </div>
      </header>
      <div key={route} className="route-stage">{page}</div>
      {ICP_NO && (
        <footer className="site-icp">
          <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">{ICP_NO}</a>
        </footer>
      )}
      {help && <Help open onClose={() => setHelp(false)} />}
      {feedback && (
        <FeedbackModal
          initialTab={fbUnread ? 'mine' : 'submit'}
          onViewedMine={(latest) => {
            if (latest > 0) {
              try { localStorage.setItem(fbSeenKey, String(latest)) } catch {}
            }
            setFbUnread(false)
          }}
          onClose={() => setFeedback(false)}
        />
      )}
      {authModal && (
        <AuthModal
          defaultTab={authModal}
          onClose={() => setAuthModal(null)}
          onSuccess={() => {
            if (!db.pacts.length) ensureDemo()
          }}
        />
      )}
      {settings && <Settings onClose={() => setSettings(false)} onOpenAuth={() => { setSettings(false); setAuthModal('register') }} onOpenFeedback={() => { setSettings(false); setFeedback(true) }} motion={motion} onMotion={setMotion} />}
      <div className="toast-wrap" role="status" aria-live="polite">{toasts.map(t => <div className="toast" key={t.id}>{t.m}</div>)}</div>
    </div>
  )
}

function Settings({ onClose, onOpenAuth, onOpenFeedback, motion, onMotion }: { onClose: () => void; onOpenAuth: () => void; onOpenFeedback: () => void; motion: Motion; onMotion: (m: Motion) => void }) {
  const [base, setBase] = useState(publicBase())
  const [apiUrl, setApiUrl] = useState(() => localStorage.getItem('fanji.apiBase') || '')
  const [urlErr, setUrlErr] = useState('')
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [preview, setPreview] = useState<{ data: Backup; name: string; drawings: number; cloudRev?: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const cur = location.origin + location.pathname
  const curLocal = isLocalUrl(cur)

  // 名印账号与端到端加密云匣
  const [authUser, setAuthUser] = useState<AuthUser | null>(
    getAuthToken() && db.profile?.userId && db.profile.username
      ? { id: db.profile.userId, username: db.profile.username, displayName: db.profile.name, createdAt: db.profile.created }
      : null,
  )
  const [cloudMeta, setCloudMeta] = useState<{ revision: number; updatedAt: number } | null>(null)
  const [uname, setUname] = useState('')
  const [pwd, setPwd] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [bindingEmail, setBindingEmail] = useState(false)
  const [authNote, setAuthNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [passphrase, setPassphrase] = useState('')
  const [mnemonicCard, setMnemonicCard] = useState('')
  const [cloudBusy, setCloudBusy] = useState(false)

  // 灵思 AI 配置
  const [ai, setAi] = useState<AiConfig>(() => getAiConfig())
  const [serverAi, setServerAi] = useState<{ serverConfigured: boolean; defaultModel: string }>({ serverConfigured: false, defaultModel: '' })
  const [aiNote, setAiNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [aiTesting, setAiTesting] = useState(false)
  const [showAiKey, setShowAiKey] = useState(false)

  useEffect(() => {
    void authMe().then(res => {
      if (res) { setAuthUser(res.user); setCloudMeta(res.backup) }
      else if (!getAuthToken()) { setAuthUser(null); setCloudMeta(null) }
    })
    void fetchAiStatus().then(setServerAi)
  }, [])

  const saveBase = () => {
    const v = base.trim()
    const a = apiUrl.trim()
    // 两个地址先完整校验，全部通过后再原子写入，防止半更新
    let parsedApi = ''
    let parsedPub = ''
    if (a) {
      let ua: URL
      try { ua = new URL(a) } catch { setUrlErr('信使服务地址要写完整，例如 https://fanji.example.com'); return }
      if (ua.protocol !== 'http:' && ua.protocol !== 'https:') { setUrlErr('信使服务地址只接受 http:// 或 https:// 开头。'); return }
      parsedApi = ua.origin
    }
    if (v) {
      let u: URL
      try { u = new URL(v) } catch { setUrlErr('地址要写完整，例如 https://abc.trycloudflare.com/'); return }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') { setUrlErr('只接受 http:// 或 https:// 开头的地址。'); return }
      if (!u.hostname) { setUrlErr('这个地址缺少域名。'); return }
      parsedPub = u.href
    }
    setUrlErr('')
    setApiBase(parsedApi)
    setPublicBase(parsedPub)
    void ping()
    toast(parsedPub || parsedApi ? '对外与信使地址已保存' : '连接地址已重置')
    onClose()
  }

  const submitAuth = async () => {
    if (!uname.trim() || !pwd) { setAuthNote({ ok: false, text: '请先填好名印账号与口令。' }); return }
    setAuthBusy(true); setAuthNote(null)
    try {
      const u = await authLogin(uname.trim(), pwd)
      setAuthUser(u); setPwd('')
      setAuthNote({ ok: true, text: `欢迎回来，${u.displayName}。` })
      const me = await authMe()
      if (me) setCloudMeta(me.backup)
    } catch (e) {
      setAuthNote({ ok: false, text: e instanceof Error ? e.message : '操作失败，请检查信使服务是否在线。' })
    } finally {
      setAuthBusy(false)
    }
  }

  const doCloudPush = async () => {
    if (passphrase.trim().length < 4) { setAuthNote({ ok: false, text: '云匣密语请至少写 4 个字符。' }); return }
    setCloudBusy(true); setAuthNote(null)
    try {
      const r = await pushCloudBackup(passphrase.trim())
      setCloudMeta(r)
      try {
        const k = db.profile?.userId ? `fanji.lastBackupCount:${db.profile.userId}` : 'fanji.lastBackupCount'
        localStorage.setItem(k, String(db.notes.length))
      } catch {}
      setAuthNote({ ok: true, text: `已端到端加密上传（版本 v${r.revision}），服务端只存密文。` })
    } catch (e) {
      setAuthNote({ ok: false, text: e instanceof Error ? e.message : '云端上传失败' })
    } finally {
      setCloudBusy(false)
    }
  }

  const doCloudPull = async () => {
    if (passphrase.trim().length < 4) { setAuthNote({ ok: false, text: '请输入当初设定的云匣密语来解密。' }); return }
    setCloudBusy(true); setAuthNote(null)
    try {
      const { raw, revision } = await pullCloudBackup(passphrase.trim())
      const parsed = parseBackup(raw)
      if (!parsed.ok) { setAuthNote({ ok: false, text: parsed.error }); return }
      setPreview({ data: parsed.data, name: `云匣加密备份（@${authUser?.username || 'cloud'} · v${revision}）`, drawings: parsed.drawings, cloudRev: revision })
      setNote({ ok: true, text: '云匣已在本地解密并通过校验，请在下方选择「合并」或「替换」。' })
      setAuthNote({ ok: true, text: '云匣解密成功！请在下方「数据」区确认恢复方式。' })
      toast('云匣已解密，请确认合并或替换')
    } catch (e) {
      setAuthNote({ ok: false, text: e instanceof Error ? e.message : '云端拉取失败' })
    } finally {
      setCloudBusy(false)
    }
  }

  const updateAi = (patch: Partial<AiConfig>) => {
    const next = setAiConfig(patch)
    setAi(next)
  }

  const doTestAi = async () => {
    setAiTesting(true); setAiNote(null)
    const r = await testAiConnection(ai)
    setAiTesting(false)
    if (r.ok) {
      const ch = r.via === 'direct' ? '浏览器直连' : '服务端代理'
      setAiNote({ ok: true, text: `灵思已接通（${r.model || ai.model} · ${r.latencyMs ?? 0}ms · ${ch}）。` })
    } else {
      setAiNote({ ok: false, text: r.error || '未能连通，不影响本地纸性引擎照常使用。' })
    }
  }

  const doExport = () => {
    const name = backupName()
    downloadText(exportData(), name)
    setNote({ ok: true, text: `已导出备份：${name}。文件在浏览器的下载目录里。` })
    toast('备份文件已导出')
  }

  const onPick = async (file?: File) => {
    if (!file) return
    if (file.size > 12 * 1024 * 1024) { setPreview(null); setNote({ ok: false, text: '文件超过 12MB，不像是凡几的备份。' }); return }
    let text = ''
    try { text = await file.text() } catch { setPreview(null); setNote({ ok: false, text: '这个文件读不出来。' }); return }
    const r = parseBackup(text)
    if (!r.ok) { setPreview(null); setNote({ ok: false, text: r.error }); return }
    setPreview({ data: r.data, name: file.name, drawings: r.drawings })
    setNote({ ok: true, text: '校验通过，还没有改动本机数据。' })
  }

  const doMerge = () => {
    if (!preview) return
    const r = mergeBackup(preview.data)
    if (preview.cloudRev && authUser?.id) setBackupRev(preview.cloudRev, authUser.id)
    const parts = [
      r.pacts ? `纸约 +${r.pacts}` : '',
      r.notes ? `纸笺 +${r.notes}` : '',
      r.boxes ? `纸匣 +${r.boxes}` : '',
      r.gardens ? `纸庭 +${r.gardens}` : '',
      r.gotProfile ? '补上了名字' : '',
    ].filter(Boolean)
    setPreview(null)
    setNote({
      ok: true,
      text: parts.length ? `合并完成：${parts.join('、')}。本机原有数据没有被改动。` : '备份里的内容本机都已经有了，没有新增。',
    })
    toast(parts.length ? '备份已合并进本机' : '没有需要合并的新内容')
  }

  const doReplace = () => {
    if (!preview) return
    const outboxTip = db.outbox.length > 0 ? `\n\n注意：当前发件箱里还有 ${db.outbox.length} 条待发出消息，指向已有纸约的将会保留。` : ''
    const ok = confirm(`会用这份备份替换这台设备上的纸约、纸笺、纸匣和纸庭。${outboxTip}\n\n替换前会先自动导出当前数据作备份；备份有任一格式不对就不会走到这一步。\n\n确定替换吗？`)
    if (!ok) return
    const current = exportData()
    downloadText(current, backupName('-替换前'))
    try { localStorage.setItem('fanji.backup.beforeRestore', current) } catch {}
    replaceBackup(preview.data)
    if (preview.cloudRev && authUser?.id) setBackupRev(preview.cloudRev, authUser.id)
    setPreview(null)
    setNote({ ok: true, text: '已替换。替换前的数据已经导出成文件，页面马上刷新。' })
    toast('已恢复备份，正在刷新…')
    setTimeout(() => location.reload(), 900)
  }

  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title" tabIndex={-1}>
        <button className="x" onClick={onClose} aria-label="关闭设置">×</button>
        <h3 id="settings-title">设置</h3>

        <h4>对外与信使地址</h4>
        <div className="field">
          <label htmlFor="set-base">别人打开你发的链接时用的网址（公网地址）</label>
          <input
            id="set-base"
            className="input"
            value={base}
            onChange={e => { setBase(e.target.value); if (urlErr) setUrlErr('') }}
            placeholder="https://xxxx.trycloudflare.com/"
            inputMode="url"
            spellCheck={false}
            aria-invalid={!!urlErr}
            aria-describedby={urlErr ? 'set-base-err' : undefined}
          />
        </div>
        <div className="field" style={{ marginTop: '.5rem' }}>
          <label htmlFor="set-api">信使服务 API 地址（可选，留空时手机端自动同上）</label>
          <input
            id="set-api"
            className="input"
            value={apiUrl}
            onChange={e => { setApiUrl(e.target.value); if (urlErr) setUrlErr('') }}
            placeholder={apiBase() || '留空默认跟随上方公网域名'}
            inputMode="url"
            spellCheck={false}
          />
        </div>
        {urlErr && <div className="err" id="set-base-err" role="alert">{urlErr}</div>}
        <div className="hint">
          现在你正用 <b>{cur}</b> 访问。{curLocal ? '这是本机或手机 App 内置地址，异地收发纸约/纸匣时，请把云服务器或内网穿透地址填到上面，网页链接与手机端 API 会自动联动。' : '已经是公网地址，一般不用改。'}
        </div>
        <div className="row" style={{ marginTop: '.6rem' }}>
          <button className="btn zhu" onClick={saveBase}>保存地址</button>
          <button className="btn ghost sm" onClick={() => { setBase(cur); setUrlErr('') }}>用当前地址</button>
          <button className="btn ghost sm" onClick={() => { setBase(''); setApiUrl(''); setUrlErr(''); toast('已清空，点保存后生效') }}>清空</button>
        </div>

        <h4>名印与端到端加密云匣</h4>
        {!authUser ? (
          <div className="cloud-box">
            <div className="hint" style={{ marginTop: 0 }}>
              当前全部数据保存在本机，<b>无需账号也能安心使用</b>；如需换设备或云端留底，可立一个名印并开启端到端加密云匣。
            </div>
            <div className="cloud-form">
              <div className="field">
                <label htmlFor="acct-u">手机号 / 邮箱 / 账号名</label>
                <input id="acct-u" className="input" value={uname} onChange={e => setUname(e.target.value)} placeholder="11 位手机号、邮箱或用户名" autoComplete="username" />
              </div>
              <div className="field">
                <label htmlFor="acct-p">登录密码（至少 6 位）</label>
                <input id="acct-p" className="input" type="password" value={pwd} onChange={e => setPwd(e.target.value)} placeholder="输入密码" autoComplete="current-password" />
              </div>
              <div className="row" style={{ marginTop: '.4rem', gap: '.45rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn zhu sm" disabled={authBusy} onClick={() => void submitAuth()}>
                  {authBusy ? '正在登录…' : '登录名印'}
                </button>
                <button type="button" className="btn ghost sm" onClick={onOpenAuth}>用用户名注册 →</button>
              </div>
            </div>
          </div>
        ) : (
          <div className="cloud-box signed">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div>
                <span className="seal" style={{ marginRight: 8 }}>{authUser.displayName.slice(0, 1)}</span>
                <b>{authUser.displayName}</b> <span className="faint">@{authUser.username}</span>
                {cloudMeta && <div className="faint" style={{ marginTop: '.2rem' }}>云匣版本 v{cloudMeta.revision} · 更新于 {new Date(cloudMeta.updatedAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>}
              </div>
              <button type="button" className="btn ghost sm" onClick={() => { void authLogout(false).then(() => { setAuthUser(null); setCloudMeta(null); setAuthNote({ ok: true, text: '已退出名印，本机纸笺与纸庭都完好留着。' }) }) }}>退出名印</button>
            </div>
            <div className="field" style={{ marginTop: '.7rem' }}>
              {bindingEmail ? (
                <EmailAccess mode="bind" onClose={() => setBindingEmail(false)} onDone={() => {
                  setBindingEmail(false)
                  setAuthNote({ ok: true, text: '邮箱已验证并绑定，可用于找回密码。' })
                  void authMe().then(result => { if (result) setAuthUser(result.user) })
                }} />
              ) : authUser.emailVerified ? (
                <div className="col" style={{ gap: '.35rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="hint" style={{ margin: 0 }}>找回密码邮箱已验证。</span>
                    <button className="btn ghost sm" type="button" onClick={() => setBindingEmail(true)}>更换绑定邮箱</button>
                  </div>
                  <label className="row faint" style={{ cursor: 'pointer', fontSize: '.84rem' }}>
                    <input
                      type="checkbox"
                      checked={!!authUser.notifyMail}
                      onChange={async e => {
                        const next = e.target.checked
                        try {
                          const ok = await updateNotifyMail(next)
                          setAuthUser(u => u ? { ...u, notifyMail: ok } : u)
                          setAuthNote({ ok: true, text: ok ? '已开启到信轻提醒（仅通知有新信，绝不含正文，每小时最多 1 封）。' : '已关闭到信邮件提醒。' })
                        } catch (ex) {
                          setAuthNote({ ok: false, text: ex instanceof Error ? ex.message : '设置失败' })
                        }
                      }}
                    />
                    <span>到信无正文邮件轻提醒（每小时最多 1 封，零隐私泄露）</span>
                  </label>
                </div>
              ) : <button className="btn ghost sm" type="button" onClick={() => setBindingEmail(true)}>绑定找回密码邮箱（可选）</button>}
            </div>
            <div className="field" style={{ marginTop: '.7rem' }}>
              <label htmlFor="cloud-pass">端到端加密云匣密语（服务端不可见；可用自设密语或 12 词中文助记词）</label>
              <div className="row" style={{ gap: '.4rem' }}>
                <input id="cloud-pass" className="input grow" type="password" value={passphrase} onChange={e => setPassphrase(e.target.value)} placeholder="输入同步密语（≥4位）或粘贴 12 词助记词" />
                <button
                  type="button"
                  className="btn ghost sm"
                  title="生成 12 个古风中文词作为云匣备用救命钥匙，请抄录保存"
                  onClick={() => {
                    const phrase = generateChineseMnemonic(12)
                    setPassphrase(phrase)
                    setMnemonicCard(phrase)
                    toast('已生成 12 词中文纸签助记词，请务必复制或抄录保存')
                  }}
                >生成 12 词助记词</button>
              </div>
              {mnemonicCard && (
                <div className="paper" style={{ marginTop: '.45rem', padding: '.65rem .75rem', borderColor: 'var(--zhu)' }}>
                  <div className="faint" style={{ fontSize: '.78rem' }}>✦ 你的 12 词中文纸签助记词（抄录留底，可用于换设备解密云匣）：</div>
                  <div style={{ fontFamily: 'var(--serif)', fontSize: '.96rem', margin: '.35rem 0', lineHeight: 1.65 }}>{mnemonicCard}</div>
                  <div className="row" style={{ gap: '.4rem' }}>
                    <button type="button" className="btn sm" onClick={() => { navigator.clipboard?.writeText(mnemonicCard); toast('12 词助记词已复制') }}>复制 12 词</button>
                    <button type="button" className="btn ghost sm" onClick={() => setMnemonicCard('')}>我已记好，收起</button>
                  </div>
                </div>
              )}
            </div>
            <div className="row" style={{ marginTop: '.55rem' }}>
              <button type="button" className="btn zhu sm" disabled={cloudBusy} onClick={() => void doCloudPush()}>{cloudBusy ? '加密处理中…' : '☁ 一键加密上传'}</button>
              <button type="button" className="btn sm" disabled={cloudBusy} onClick={() => void doCloudPull()}>从云端解密恢复</button>
            </div>
          </div>
        )}
        {authNote && <div className={'settings-note ' + (authNote.ok ? 'ok' : 'bad')} role="status">{authNote.text}</div>}

        <h4>灵思 AI 增强（外部大模型网站 + 密钥接入）</h4>
        <div className="hint">开启后支持「AI 参数化造新折纸」「灵犀一折推荐」与纸庭日记润色；未开启或断网时自动秒级回退本地纸性引擎。</div>
        <label className="row" style={{ cursor: 'pointer', marginBottom: '.5rem' }}>
          <input type="checkbox" checked={ai.enabled} onChange={e => updateAi({ enabled: e.target.checked })} />
          <span><b>启用灵思 AI</b></span>
          <span className="tag" style={{ marginLeft: 'auto' }}>{serverAi.serverConfigured ? `服务端就绪 · ${serverAi.defaultModel || '默认模型'}` : '浏览器直连可用'}</span>
        </label>
        {ai.enabled && (
          <div className="cloud-box">
            <div className="seg" role="group" aria-label="灵思模式" style={{ marginBottom: '.6rem' }}>
              <button type="button" aria-pressed={ai.mode === 'custom'} onClick={() => updateAi({ mode: 'custom' })}>自有网站 + 密钥</button>
              <button type="button" aria-pressed={ai.mode === 'server'} onClick={() => updateAi({ mode: 'server' })}>服务端默认通道</button>
            </div>
            {ai.mode === 'custom' && (
              <div className="cloud-form" style={{ marginBottom: '.55rem' }}>
                <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap' }}>
                  {AI_PRESETS.map(p => (
                    <button
                      key={p.id}
                      type="button"
                      className={'btn sm ' + (ai.preset === p.id ? 'zhu' : 'ghost')}
                      title={p.hint}
                      onClick={() => updateAi({
                        preset: p.id,
                        ...(p.baseUrl ? { baseUrl: p.baseUrl } : {}),
                        ...(p.model ? { model: p.model } : {}),
                      })}
                    >{p.label}</button>
                  ))}
                </div>
                <div className="field">
                  <label htmlFor="ai-url">API 网站地址（OpenAI 兼容，需 https://）</label>
                  <input id="ai-url" className="input" value={ai.baseUrl} onChange={e => updateAi({ baseUrl: e.target.value, preset: 'custom' })} placeholder="https://api.deepseek.com/v1" spellCheck={false} />
                </div>
                <div className="field">
                  <label htmlFor="ai-key">API 密钥（仅存本机浏览器，直连模式不经过本站服务器）</label>
                  <div className="row" style={{ gap: '.4rem' }}>
                    <input id="ai-key" className="input grow" type={showAiKey ? 'text' : 'password'} value={ai.apiKey} onChange={e => updateAi({ apiKey: e.target.value })} placeholder="sk-..." spellCheck={false} />
                    <button type="button" className="btn ghost sm" onClick={() => setShowAiKey(v => !v)}>{showAiKey ? '隐藏' : '显示'}</button>
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="ai-model">模型名称</label>
                  <input id="ai-model" className="input" value={ai.model} onChange={e => updateAi({ model: e.target.value })} placeholder="deepseek-chat / gpt-4o-mini" spellCheck={false} />
                </div>
                <div className="hint" style={{ marginTop: 0 }}>
                  默认优先由浏览器直连目标大模型网站（密钥不出设备，零服务端转发风险）；若遇到跨域限制且服务器开启代理，再走硬化防 SSRF 代理。
                </div>
              </div>
            )}
            <div className="row" style={{ gap: '1rem', marginBottom: '.55rem', flexWrap: 'wrap' }}>
              <label className="row faint" style={{ cursor: 'pointer' }}><input type="checkbox" checked={ai.enhanceConcept} onChange={e => updateAi({ enhanceConcept: e.target.checked })} />生僻词智能造纸</label>
              <label className="row faint" style={{ cursor: 'pointer' }}><input type="checkbox" checked={ai.enhanceDiary} onChange={e => updateAi({ enhanceDiary: e.target.checked })} />纸庭日记润色</label>
            </div>
            <button type="button" className="btn sm" disabled={aiTesting} onClick={() => void doTestAi()}>{aiTesting ? '正在测速…' : '✦ 试折一词 · 测试连通'}</button>
          </div>
        )}
        {aiNote && <div className={'settings-note ' + (aiNote.ok ? 'ok' : 'bad')} role="status">{aiNote.text}</div>}

        <h4>显示</h4>
        <div className="seg" role="group" aria-label="动画">
          <button type="button" aria-pressed={motion === 'auto'} onClick={() => onMotion('auto')}>跟随系统</button>
          <button type="button" aria-pressed={motion === 'reduce'} onClick={() => onMotion('reduce')}>减少动画</button>
        </div>
        <div className="hint">选「减少动画」会关掉折纸、纸庭提示和弹层的过渡；系统开启「减弱动态效果」时会自动照顾，不用再选。</div>

        <h4>数据</h4>
        <div className="hint">纸笺、草稿、收藏和纸庭都先存在这个浏览器里。导出包含纸约、纸笺、纸匣、收藏、轻语统计与纸庭；换设备、换浏览器或清站点数据前，记得先备份或上传云匣。</div>
        <div className="row" style={{ marginTop: '.5rem' }}>
          <button className="btn sm" onClick={doExport}>导出备份</button>
          <button className="btn sm" onClick={() => fileRef.current?.click()}>从备份恢复…</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void onPick(f) }}
          />
          <button className="btn sm ghost" onClick={() => { if (confirm('清空这台设备上的所有纸笺、纸匣和纸庭？清空前建议先导出备份。')) wipe() }}>清空数据</button>
        </div>
        {note && <div className={'settings-note ' + (note.ok ? 'ok' : 'bad')} role="status">{note.text}</div>}
        {preview && (
          <div className="import-preview">
            <div><b>{preview.name}</b></div>
            <div>纸约 {preview.data.pacts.length} · 纸笺 {preview.data.notes.length} · 纸匣 {preview.data.boxes.length} · 手绘 {preview.drawings} 张</div>
            {preview.data.profile && <div>备份里的名字：{preview.data.profile.name}</div>}
            <div className="row" style={{ marginTop: '.5rem' }}>
              <button className="btn sm zhu" onClick={doMerge}>合并进本机</button>
              <button className="btn sm" onClick={doReplace}>用备份替换…</button>
              <button className="btn sm ghost" onClick={() => { setPreview(null); setNote(null) }}>取消</button>
            </div>
            <div className="faint" style={{ marginTop: '.35rem' }}>合并不会改动已有的同名纸笺；替换会先自动导出一份当前数据。</div>
          </div>
        )}
        <div className="hint" style={{ marginTop: '.5rem' }}>
          恢复会先校验备份版本、纸约、纸笺状态和手绘格式。任何一处不对就整份停手，不改动本机数据。
        </div>

        <div className="row" style={{ justifyContent: 'space-between', marginTop: '1.2rem', flexWrap: 'wrap', gap: '.5rem' }}>
          <div className="row" style={{ gap: '.6rem' }}>
            <button type="button" className="btn ghost sm" onClick={onOpenFeedback}>✎ 建议与 Bug 反馈</button>
            <a className="faint" href={`mailto:${AUTHOR_EMAIL}?subject=${encodeURIComponent('凡几 · 想和你说')}`}>{AUTHOR_EMAIL}</a>
          </div>
          <button className="btn" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  )
}
