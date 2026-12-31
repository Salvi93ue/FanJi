import { useEffect, useRef, useState } from 'react'
import { World, Ent, WORLD_W, WORLD_H, DAY_LEN, has, type SceneId } from '../engine/world'
import { drawWorld, type Cam } from '../engine/render'
import { compose, describe } from '../engine/compose'
import { aiCompose } from '../ai'
import { ruleName } from '../engine/rules'
import { sfx, isMuted, setMuted, ambient, gardenMusic } from '../sfx'
import { PostcardModal } from './Postcard'
import { gardenPostcard } from '../postcard'
import { db } from '../store'
import { DrawingView } from './DrawingView'
import { SceneGallery } from './SceneGallery'

const TOOLS = [
  { k: 'hand', i: '✋', n: '拿起' }, { k: 'rain', i: '🌧', n: '下雨' }, { k: 'snow', i: '❄', n: '下雪' }, { k: 'wind', i: '🌬', n: '吹风' },
  { k: 'sun', i: '☀', n: '放晴' }, { k: 'spark', i: '✦', n: '火星' }, { k: 'cold', i: '🧊', n: '寒气' }, { k: 'sound', i: '👏', n: '拍手' },
  { k: 'heart', i: '♥', n: '比心' }, { k: 'magic', i: '✧', n: '星粉' }, { k: 'seed', i: '🌰', n: '撒种' },
]
const SEASON_CN: Record<string, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' }
const SEASONS = ['spring', 'summer', 'autumn', 'winter']
const ONBOARD_KEY = 'fanji.onboard.v5'

export function capSandbox(w: World) { const sb = w.ents.filter(x => x.note && x.note.id.startsWith('sb:')); if (sb.length > 60) { const o = sb[0]; o.note = undefined; o.generated = true; o.life = o.age + 3 } }

interface Tick { id: number; text: string; isNew: boolean; t: number }

export function GardenView({
  world,
  mode,
  onSave,
  focusNote,
  full,
  extraHud,
  onSceneChange,
  onStar,
  sceneSyncTip,
}: {
  world: World
  mode: 'pact' | 'sandbox'
  onSave?: () => void
  focusNote?: string
  full?: boolean
  extraHud?: React.ReactNode
  onSceneChange?: (id: SceneId) => void
  onStar?: () => void
  sceneSyncTip?: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const cam = useRef<Cam>({ x: 300, z: 1 })
  const [tool, setTool] = useState('hand')
  const toolRef = useRef(tool); toolRef.current = tool
  const [sel, setSel] = useState<Ent | null>(null)
  const selRef = useRef<Ent | null>(null); selRef.current = sel
  const [ticks, setTicks] = useState<Tick[]>([])
  const [combo, setCombo] = useState<{ n: number; k: number } | null>(null)
  const [hud, setHud] = useState({
    day: 1,
    time: '',
    weather: '',
    temp: 0,
    speed: 1,
    season: world.season,
    gentle: world.gentle,
    codex: 0,
    gone: world.gone.length,
    sceneName: world.scene.name,
    sceneShort: world.scene.shortName,
    sceneId: world.sceneId,
  })
  const [threads, setThreads] = useState(true)
  const [word, setWord] = useState('')
  const [conjuring, setConjuring] = useState(false)
  const [muted, setMut] = useState(isMuted())
  const [bgmOn, setBgmOn] = useState(false)
  const [shot, setShot] = useState(false)
  const [gallery, setGallery] = useState(false)
  const [goneOpen, setGoneOpen] = useState(false)
  const [goneTab, setGoneTab] = useState<'all' | 'food' | 'nature'>('all')
  const [drawer, setDrawer] = useState(false)
  const [guide, setGuide] = useState(() => {
    try { return !localStorage.getItem(ONBOARD_KEY) } catch { return false }
  })
  const [, force] = useState(0)

  // 首访 15 秒无痛轻引导自动淡出
  useEffect(() => {
    if (!guide) return
    const timer = window.setTimeout(() => {
      setGuide(false)
      try { localStorage.setItem(ONBOARD_KEY, '1') } catch {}
    }, 15000)
    return () => clearTimeout(timer)
  }, [guide])

  const dismissGuide = () => {
    setGuide(false)
    try { localStorage.setItem(ONBOARD_KEY, '1') } catch {}
  }

  useEffect(() => {
    const c = cv.current!, ctx = c.getContext('2d')!
    let raf = 0, last = performance.now(), seenEv = world.events.length, seenDisc = world.newDiscoveries.length, hudT = 0
    const lastCombo = new Map<number, number>()
    const fit = () => {
      const r = wrap.current!.getBoundingClientRect()
      const dpr = Math.min(2, devicePixelRatio || 1)
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr)
      cam.current.z = Math.max(zMin(r), Math.min(cam.current.z, 2.4))
      clampCam(r.width)
    }
    const ro = new ResizeObserver(fit); ro.observe(wrap.current!); fit()
    const r0 = wrap.current!.getBoundingClientRect()
    const z0 = r0.height > r0.width * 1.2 ? Math.min(1.1, r0.height / 640) : Math.max(zMin(r0), Math.min(1.25, r0.width / 900))
    cam.current.z = z0
    const target = (focusNote && world.ents.find(e => e.note?.id === focusNote)) || world.ents.find(e => e.note) || world.ents.find(e => has(e, 'house'))
    if (target) cam.current.x = target.x - r0.width / z0 / 2
    clampCam(r0.width)
    if (focusNote && target) { setSel(target); target.fold = Math.min(target.fold, 0.0); sfx.fold() }
    const loop = (now: number) => {
      const dt = (now - last) / 1000; last = now
      world.tick(Math.min(0.1, dt))
      const r = wrap.current!.getBoundingClientRect()
      const dpr = c.width / r.width
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawWorld(ctx, world, cam.current, r.width, r.height, { sel: selRef.current?.id, showThreads: threadsRef.current, time: now / 1000 })
      if (world.events.length !== seenEv) {
        const fresh = world.events.slice(Math.max(seenEv, world.events.length - 3))
        seenEv = world.events.length
        const discKeys = new Set(world.newDiscoveries.slice(seenDisc).map(d => d.text)); seenDisc = world.newDiscoveries.length
        const items = fresh.filter(e => e.rule !== 'greet' && e.rule !== 'root').map(e => ({ id: Math.random(), text: (e.emoji ? e.emoji + ' ' : '') + e.text, isNew: discKeys.has(e.text), t: now }))
        if (items.length) { setTicks(ts => [...ts, ...items].slice(-3)); if (items.some(i => i.isNew)) sfx.chime() }
        for (const ch of world.chains) {
          const n = ch.events.filter(e => e.rule !== 'root').length
          if (n >= 3 && (lastCombo.get(ch.id) ?? 0) < n && world.t - ch.last < 2) { lastCombo.set(ch.id, n); setCombo({ n, k: Math.random() }); sfx.chain(n) }
        }
      }
      if (now - hudT > 500) {
        hudT = now
        setTicks(ts => ts.filter(x => now - x.t < 5200))
        const d = world.dayFrac
        const time = d < 0.22 ? '深夜' : d < 0.3 ? '清晨' : d < 0.45 ? '上午' : d < 0.58 ? '正午' : d < 0.72 ? '下午' : d < 0.8 ? '黄昏' : '夜晚'
        const weather = world.raining ? (world.temp < 2 ? '下雪' : world.ents.some(e => has(e, 'thunder') && e.s.water > 0.5) ? '雷雨' : '下雨') : world.isNight ? '晴夜' : world.rainLevel > 0.05 ? '雨后' : world.ents.filter(e => has(e, 'cloud')).length > 2 ? '多云' : '晴'
        setHud({
          day: world.day,
          time,
          weather,
          temp: Math.round(world.temp),
          speed: world.speed,
          season: world.season,
          gentle: world.gentle,
          codex: Object.keys(world.codex).length,
          gone: world.gone.length,
          sceneName: world.scene.name,
          sceneShort: world.scene.shortName,
          sceneId: world.sceneId,
        })
        ambient({ rain: world.rainLevel, night: world.isNight, wind: Math.abs(world.wind()), on: !document.hidden })
        const avgMood = world.ents.length ? world.ents.reduce((s, e) => s + (e.s.mood || 0), 0) / world.ents.length : 0
        gardenMusic.update({ night: world.isNight, rain: world.rainLevel, mood: avgMood, scene: world.sceneId })
        if (selRef.current && !world.ents.includes(selRef.current)) setSel(null)
        force(x => x + 1)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); ambient({ rain: 0, night: false, wind: 0, on: false }); gardenMusic.set(false); onSave?.() }
  }, [world])
  const threadsRef = useRef(threads); threadsRef.current = threads

  const zMin = (r: { width: number; height: number }) => Math.max(r.width / WORLD_W, r.height / WORLD_H * 0.82)
  const clampCam = (vw: number) => { const z = cam.current.z; cam.current.x = Math.max(0, Math.min(WORLD_W - vw / z, cam.current.x)) }
  const toWorld = (cx: number, cy: number) => {
    const r = wrap.current!.getBoundingClientRect(); const z = cam.current.z
    return { x: (cx - r.left) / z + cam.current.x, y: ((cy - r.top) - (r.height - 640 * z)) / z }
  }
  const pick = (x: number, y: number) => {
    let best: Ent | null = null, bd = 1e9
    for (const e of world.ents) {
      if (e.inside || (e.scenery && (has(e, 'sun') || has(e, 'moon')))) continue
      const cy = has(e, 'cloud') ? e.y : e.y - e.r * 0.7
      const d = Math.hypot(e.x - x, cy - y)
      if (d < e.r * 1.1 + 10 && d < bd) { bd = d; best = e }
    }
    return best
  }

  // 指针：拖动折物 / 再点轻戳 / 平移 / 用工具
  const ptr = useRef<{ id: number; sx: number; sy: number; lx: number; ly: number; ent: Ent | null; moved: boolean; camx: number; vx: number; vy: number; t: number } | null>(null)
  const pinch = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchD = useRef(0)
  const lastTool = useRef(0)
  const onDown = (e: React.PointerEvent) => {
    if (drawer) setDrawer(false)
    ;(e.target as Element).setPointerCapture(e.pointerId)
    pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current.size === 2) { const [a, b] = [...pinch.current.values()]; pinchD.current = Math.hypot(a.x - b.x, a.y - b.y); if (ptr.current && ptr.current.ent) ptr.current.ent.held = false; ptr.current = null; return }
    const p = toWorld(e.clientX, e.clientY)
    const ent = toolRef.current === 'hand' ? pick(p.x, p.y) : null
    ptr.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, ent, moved: false, camx: cam.current.x, vx: 0, vy: 0, t: performance.now() }
    if (ent && !ent.scenery) { ent.held = true; sfx.tap() }
  }
  const onMove = (e: React.PointerEvent) => {
    if (pinch.current.has(e.pointerId)) pinch.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current.size === 2) {
      const [a, b] = [...pinch.current.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y)
      zoomAt((a.x + b.x) / 2, d / (pinchD.current || d)); pinchD.current = d; return
    }
    const s = ptr.current; if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.lx, dy = e.clientY - s.ly
    const now = performance.now(), dtm = Math.max(1, now - s.t)
    s.vx = dx / dtm * 1000; s.vy = dy / dtm * 1000; s.t = now
    s.lx = e.clientX; s.ly = e.clientY
    if (Math.hypot(e.clientX - s.sx, e.clientY - s.sy) > 6) s.moved = true
    const z = cam.current.z
    if (!s.ent && toolRef.current !== 'hand' && ['rain', 'snow', 'magic', 'heart', 'spark', 'cold'].includes(toolRef.current) && now - lastTool.current > 160) { lastTool.current = now; const p = toWorld(e.clientX, e.clientY); world.useTool(toolRef.current, p.x, p.y, dx >= 0 ? 1 : -1); s.moved = false; s.sx = e.clientX; s.sy = e.clientY }
    if (s.ent && !s.ent.scenery) { const p = toWorld(e.clientX, e.clientY); s.ent.x = Math.max(40, Math.min(WORLD_W - 40, p.x)); s.ent.y = Math.max(50, Math.min(560, p.y + s.ent.r * 0.6)); s.ent.vy = 0; s.ent.falling = false; if (Math.abs(dx) > 1) s.ent.face = dx > 0 ? 1 : -1 }
    else if (toolRef.current === 'hand' || !s.ent) {
      if (toolRef.current === 'hand') { cam.current.x = s.camx - (e.clientX - s.sx) / z; clampCam(wrap.current!.getBoundingClientRect().width) }
    }
  }
  const onUp = (e: React.PointerEvent) => {
    pinch.current.delete(e.pointerId)
    const s = ptr.current; if (!s || s.id !== e.pointerId) return
    ptr.current = null
    const p = toWorld(e.clientX, e.clientY)
    if (s.ent) {
      s.ent.held = false
      if (s.moved && !s.ent.scenery) {
        const z = cam.current.z
        const m = s.ent.c.move
        if (m !== 'fly' && m !== 'float') { s.ent.falling = true; s.ent.vx = Math.max(-600, Math.min(600, s.vx / z)); s.ent.vy = Math.max(-600, Math.min(400, s.vy / z)) }
        else { s.ent.tx = s.ent.x; s.ent.ty = s.ent.y; s.ent.wanderT = 6 }
        s.ent.wanderT = 2
        const other = world.ents.find(o => o !== s.ent && !o.inside && !(o.scenery && (has(o, 'sun') || has(o, 'moon'))) && Math.hypot(o.x - s.ent!.x, (o.y - o.r * 0.6) - (s.ent!.y - s.ent!.r * 0.6)) < (o.r + s.ent!.r) * 0.9)
        if (other) { const ok = world.tryRules(s.ent, other, true); if (!ok) { s.ent.bubble = { text: '…?', t: 1.2 } } }
      } else {
        // 再次点同一只折物直接触发「轻戳一下」，带八音盒旋律的纸生灵顺带轻轻奏响
        if (selRef.current && selRef.current.id === s.ent.id) {
          world.poke(s.ent)
          if (s.ent.note?.melody?.length) sfx.playMelody(s.ent.note.melody, 0.24)
          else sfx.pop()
          force(x => x + 1)
        } else {
          setSel(s.ent)
          sfx.tap()
        }
      }
      return
    }
    if (!s.moved || toolRef.current !== 'hand') {
      if (toolRef.current === 'hand') { setSel(null); return }
      const dir = s.vx >= 0 ? 1 : -1
      world.useTool(toolRef.current, p.x, p.y, dir)
      sfx.tap()
    }
  }
  const onCancel = (e: React.PointerEvent) => {
    pinch.current.delete(e.pointerId)
    const s = ptr.current
    if (!s || s.id !== e.pointerId) return
    ptr.current = null
    if (s.ent) s.ent.held = false
  }
  const zoomAt = (cx: number, k: number) => {
    const r = wrap.current!.getBoundingClientRect()
    const before = toWorld(cx, r.top + r.height / 2)
    cam.current.z = Math.max(zMin(r), Math.min(2.4, cam.current.z * k))
    const after = toWorld(cx, r.top + r.height / 2)
    cam.current.x += before.x - after.x
    clampCam(r.width)
  }
  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(e.clientX, Math.exp(-e.deltaY * 0.0015))
    else { cam.current.x += e.deltaX / cam.current.z; clampCam(wrap.current!.getBoundingClientRect().width) }
  }

  const conjure = async () => {
    const w = word.trim(); if (!w || conjuring) return
    setConjuring(true)
    const { concept: c, fromAi } = await aiCompose(w).catch(() => ({ concept: compose(w), fromAi: false }))
    setConjuring(false)
    const r = wrap.current!.getBoundingClientRect()
    const x = cam.current.x + r.width / cam.current.z / 2 + (Math.random() - 0.5) * 200
    const e = world.spawn(c, x, c.move === 'float' || c.move === 'fly' ? 160 : 40, { fold: 0, falling: c.move !== 'float' && c.move !== 'fly', generated: mode === 'pact', life: mode === 'pact' ? 300 : Infinity })
    if (fromAi) e.bubble = { text: '✦ 灵思折成', t: 2.2 }
    if (mode === 'sandbox') { e.note = { id: 'sb:' + e.id, author: '试', mine: true }; capSandbox(world) }
    sfx.fold()
    setSel(e); setWord('')
    e.tmp = true
    if (mode === 'pact') { const tmp = world.ents.filter(x => x.tmp && x.age < x.life); if (tmp.length > 8) tmp[0].age = tmp[0].life }
  }

  const refoldFromGone = (name: string) => {
    const c = compose(name)
    const r = wrap.current!.getBoundingClientRect()
    const x = cam.current.x + r.width / cam.current.z / 2 + (Math.random() - 0.5) * 180
    const e = world.spawn(c, x, c.move === 'float' || c.move === 'fly' ? 160 : 40, { fold: 0, falling: c.move !== 'float' && c.move !== 'fly', generated: mode === 'pact', life: mode === 'pact' ? 300 : Infinity })
    if (mode === 'sandbox') { e.note = { id: 'sb:' + e.id, author: '试', mine: true }; capSandbox(world) }
    sfx.fold()
    setSel(e)
    setGoneOpen(false)
    force(v => v + 1)
  }

  const wishStar = () => {
    const who = db.profile?.name || '我'
    world.nudge('star', who, true)
    sfx.chime()
    onStar?.()
    force(x => x + 1)
  }

  const switchScene = (id: SceneId) => {
    world.setScene(id)
    onSceneChange?.(id)
    onSave?.()
    sfx.crease()
    force(x => x + 1)
  }

  const toggleDayNight = () => {
    const targetFrac = world.isNight ? 0.45 : 0.90
    const base = Math.floor(world.t / DAY_LEN) * DAY_LEN
    world.t = base + DAY_LEN * targetFrac
    sfx.tap()
    force(x => x + 1)
  }

  const g = sel
  const mem = g ? world.events.filter(ev => ev.ids.includes(g.id) && ev.rule !== 'greet').slice(-6).reverse() : []
  return (
    <div ref={wrap} className={'garden' + (full ? ' full' : '')} onWheel={onWheel}>
      <canvas ref={cv} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} onLostPointerCapture={onCancel} style={{ cursor: tool === 'hand' ? 'grab' : 'crosshair' }} />
      {/* 顶栏瘦身：左上五境胶囊 + 图鉴；右上拍一张 + 雅集抽屉 */}
      <div className="hud tl">
        <button type="button" className="chip btn scene-pill" onClick={() => setGallery(true)} title="切换五境纸庭">
          <span className="scene-tag">{hud.sceneShort}</span>
          <span>第 {hud.day} 天 · {hud.time} · {hud.weather} · {hud.temp}°</span>
          <span className="scene-chev" aria-hidden="true">▾</span>
        </button>
        <div className="hud-subrow">
          <span className="chip" title="这座纸庭里已经发生过的不同反应">图鉴 {hud.codex}</span>
          <button type="button" className="chip btn" onClick={() => setGoneOpen(true)} title="查看被吃掉、融化、蜕变或离开纸庭的生灵去向">
            🌿 去向录{hud.gone > 0 ? ` ${hud.gone}` : ''}
          </button>
          {extraHud}
        </div>
      </div>
      <div className="hud tr">
        <button type="button" className="chip btn" onClick={() => setShot(true)} title="把此刻的纸庭做成明信片">📮 拍一张</button>
        <button
          type="button"
          className={'chip btn more-pill' + (drawer ? ' on' : '')}
          onClick={() => setDrawer(v => !v)}
          aria-expanded={drawer}
          aria-label="更多庭中控制"
          title="风物、流速、昼夜与声音"
        >⋯</button>
        {drawer && (
          <div className="paper garden-drawer" role="menu">
            <button type="button" onClick={() => { world.speed = world.speed === 1 ? 4 : world.speed === 4 ? 12 : 1; force(x => x + 1) }}>
              <span>⏱ 时间流速</span><b>{hud.speed}×</b>
            </button>
            <button type="button" onClick={() => { world.season = SEASONS[(SEASONS.indexOf(world.season) + 1) % 4]; force(x => x + 1) }}>
              <span>🍂 切换季节</span><b>{SEASON_CN[hud.season]}</b>
            </button>
            <button type="button" onClick={toggleDayNight}>
              <span>{world.isNight ? '🌤 拨到白昼' : '🌙 拨入夜色'}</span><b>{world.isNight ? '夜' : '昼'}</b>
            </button>
            {mode === 'sandbox' && (
              <button type="button" onClick={() => { world.gentle = !world.gentle; force(x => x + 1) }}>
                <span>🕊 纸庭脾气</span><b>{hud.gentle ? '温和' : '野性'}</b>
              </button>
            )}
            <button type="button" onClick={() => setThreads(v => !v)}>
              <span>🧵 连锁红线</span><b>{threads ? '开' : '关'}</b>
            </button>
            <button type="button" onClick={() => {
              const nextMuted = !muted
              setMuted(nextMuted); setMut(nextMuted)
              if (nextMuted) { ambient({ rain: 0, night: false, wind: 0, on: false }); gardenMusic.set(false); setBgmOn(false) }
            }}>
              <span>{muted ? '🔇 环境白噪' : '🔊 环境白噪'}</span><b>{muted ? '静' : '开'}</b>
            </button>
            <button type="button" onClick={() => {
              const next = !bgmOn
              if (next && muted) { setMuted(false); setMut(false) }
              setBgmOn(next)
              gardenMusic.set(next, { night: world.isNight, rain: world.rainLevel, mood: 0, scene: world.sceneId })
            }}>
              <span>♪ 五声生成配乐</span><b>{bgmOn ? '奏' : '静'}</b>
            </button>
            <button type="button" className="drawer-accent" onClick={() => { setDrawer(false); setGallery(true) }}>
              <span>🏞 切换五境</span><b>{hud.sceneName} ▸</b>
            </button>
          </div>
        )}
      </div>
      <div className="ticker">{ticks.map(t => <div key={t.id} className={'ev' + (t.isNew ? ' new' : '')}>{t.isNew && <b>新发现 · </b>}{t.text}</div>)}</div>
      {combo && combo.n >= 3 && <div className="combo" key={combo.k}>连锁 ×{combo.n}<small>多米诺</small></div>}
      {guide && (
        <div className="garden-guide" role="status">
          <span>✨ 写个词折成小纸人 → 轻戳它三下逗它说话 → 点 🌠 许一场星愿</span>
          <button type="button" onClick={dismissGuide} aria-label="知道了">知道了</button>
        </div>
      )}
      <div className="hud bl">
        <div className="tools">
          {TOOLS.map(t => <button key={t.k} className={tool === t.k ? 'on' : ''} onClick={() => setTool(t.k)} title={t.n}><span className="i">{t.i}</span>{t.n}</button>)}
          <button type="button" className="tool-star" onClick={wishStar} title="召唤一颗许愿星落进纸庭（双人同庭会同步给 TA）">
            <span className="i">🌠</span>星愿
          </button>
        </div>
        <form className="conjure" onSubmit={e => { e.preventDefault(); void conjure() }}>
          <input value={word} onChange={e => setWord(e.target.value)} placeholder={mode === 'sandbox' ? '写个词折出来：奶茶、锦鲤、会飞的鲸鱼、孔明灯…' : '随手折：写个词放进来玩（5 分钟后化掉）'} maxLength={16} />
          <button className="btn zhu sm" type="submit" disabled={conjuring}>{conjuring ? '…' : '折'}</button>
        </form>
      </div>
      {g && (
        <div className="info paper">
          <button className="x" onClick={() => setSel(null)}>×</button>
          <h4>{g.c.name}{g.note && <span className="seal" style={{ marginLeft: 8, background: g.note.mine ? 'var(--zhu)' : 'var(--dai)' }}>{(g.note.author || '?').slice(0, 1)}</span>}</h4>
          <div className="faint">{g.note && !g.note.id.startsWith('sb:') ? `${g.note.mine ? '你' : g.note.author}写的纸笺 · ` : has(g, 'duet_keepsake') ? '双人同庭合折信物 · ' : g.scenery ? '纸庭布景 · ' : g.generated ? '纸庭里自己长出来的 · ' : ''}{g.c.origin || '词典'}</div>
          <div style={{ margin: '.4rem 0' }}>
            {has(g, 'duet_keepsake') && <span className="tag zhu">💞 两相合折</span>}
            {g.note?.replyToPhrase && <span className="tag zhu">⇄ 回折自「{g.note.replyToPhrase}」</span>}
            {g.note?.melody?.length ? <span className="tag">♪ 八音盒 {g.note.melody.length} 音</span> : null}
            {describe(g.c).map(t => <span className="tag" key={t}>{t}</span>)}
          </div>
          {g.note?.text && <div className="letter-text">{g.note.text}</div>}
          {g.note && (() => {
            const rec = db.notes.find(n => n.id === g.note?.id)
            return rec?.drawing ? <DrawingView drawing={rec.drawing} className="dj-letter" animate /> : null
          })()}
          <div className="bars">
            {([['湿', g.s.wet], ['冻', g.s.frozen], ['雪', g.s.snowy], ['熏', g.s.scorch], ['饱', g.s.full], ['心情', (g.s.mood + 1) / 2]] as [string, number][]).filter(([, v]) => v > 0.02).map(([k, v]) => <><span key={k}>{k}</span><span className="bar"><i style={{ width: `${Math.min(100, v * 100)}%`, background: k === '心情' ? 'var(--teng)' : undefined }} /></span></>)}
          </div>
          <div className="faint" style={{ marginTop: '.4rem' }}>{[g.s.asleep && '睡着了', g.shelter && '在躲雨', g.ride && '骑在别人身上', g.sadCloud && '头顶有一朵小乌云', g.s.lit && '亮着', g.s.burning > 0 && '着火了', Object.values(g.friends).some(v => v >= 3) && '有好朋友了'].filter(Boolean).join(' · ')}</div>
          {mem.length > 0 && <div style={{ marginTop: '.5rem' }}><div className="faint">它的经历</div>{mem.map((m, i) => <div className="mem" key={i}>{m.text}<span className="faint"> · {ruleName(m.rule)}</span></div>)}</div>}
          <div className="row" style={{ marginTop: '.6rem' }}>
            <button className="btn sm zhu" onClick={() => { world.poke(g); if (g.note?.melody?.length) sfx.playMelody(g.note.melody, 0.24); else sfx.pop(); force(x => x + 1) }} title="连戳三下有惊喜">👉 轻戳一下</button>
            {g.note?.melody?.length ? <button className="btn sm" onClick={() => sfx.playMelody(g.note!.melody, 0.27)}>♪ 听八音盒</button> : null}
            <button className="btn sm" onClick={() => { world.useTool('heart', g.x, g.y - g.r, 1); sfx.pop() }}>摸摸它</button>
            {g.s.asleep && <button className="btn sm" onClick={() => { world.useTool('sound', g.x, g.y - g.r, 1) }}>叫醒</button>}
            {(g.generated || g.note?.id.startsWith('sb:')) && <button className="btn ghost sm" onClick={() => { g.note = undefined; g.age = 1e9; g.life = 0; g.generated = true; g.scenery = false; setSel(null) }}>让它化掉</button>}
          </div>
        </div>
      )}
      {gallery && <SceneGallery current={hud.sceneId} onSelect={switchScene} onClose={() => setGallery(false)} syncTip={sceneSyncTip} />}
      {goneOpen && (
        <div className="modal-bg" onClick={() => setGoneOpen(false)}>
          <div className="paper modal" style={{ maxWidth: 460, width: '92vw', maxHeight: '78vh', display: 'flex', flexDirection: 'column', padding: '18px 20px' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>🌿 生态瓶 · 去向录</h3>
              <button type="button" className="btn ghost sm" onClick={() => setGoneOpen(false)}>关闭</button>
            </div>
            <div className="faint" style={{ fontSize: 12, marginBottom: 10 }}>
              记录纸庭里被吃掉、暂居肚子、晒化、烧成灰、沉水或蜕变的生灵去向。你的真实纸笺永远受保护；右上角 ⋯ 可切「温和 / 野性」生态脾气。
            </div>
            <div className="row" style={{ gap: 6, marginBottom: 10 }}>
              {([['all', '全部'], ['food', '食物链'], ['nature', '自然演变']] as const).map(([k, label]) => (
                <button key={k} type="button" className={'btn sm' + (goneTab === k ? ' zhu' : ' ghost')} onClick={() => setGoneTab(k)}>{label}</button>
              ))}
            </div>
            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(() => {
                const list = [...world.gone].reverse().filter(item => {
                  if (goneTab === 'food') return item.kind === 'eaten' || item.kind === 'swallowed'
                  if (goneTab === 'nature') return item.kind !== 'eaten' && item.kind !== 'swallowed'
                  return true
                })
                if (!list.length) {
                  return <div className="faint" style={{ textAlign: 'center', padding: '28px 10px' }}>生态瓶里目前平平安安，还没有生灵被吃掉或融化消失。</div>
                }
                return list.map(item => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 10, background: 'rgba(60,45,30,0.045)', border: '1px solid rgba(60,45,30,0.08)' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        <span style={{ marginRight: 5 }}>{item.emoji}</span>{item.name}
                        <span className="faint" style={{ fontSize: 11, fontWeight: 400, marginLeft: 6 }}>第 {item.day} 天</span>
                      </div>
                      <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>{item.reason}</div>
                    </div>
                    <button type="button" className="btn sm" style={{ flexShrink: 0 }} onClick={() => refoldFromGone(item.name)}>再折一只</button>
                  </div>
                ))
              })()}
            </div>
          </div>
        </div>
      )}
      {shot && <PostcardModal name={`凡几纸庭-第${hud.day}天.png`} onClose={() => setShot(false)} make={() => gardenPostcard(cv.current!, `${hud.sceneName} · 第 ${hud.day} 天 · ${hud.time} · ${hud.weather}`, world.diary.length ? world.diary[world.diary.length - 1].text : '纸庭里很安静，大家各自待着。')} />}
    </div>
  )
}
