import { useEffect, useRef, useState } from 'react'
import { db, inCabinet, getAuthToken } from '../store'
import { compose } from '../engine/compose'
import { drawFold } from '../engine/render'
import { LEX, WORDS } from '../engine/lexicon'
import { RULES, ELEMENT_RULES } from '../engine/rules'
import { BODIES } from '../engine/shapes'
import { FoldCanvas } from '../ui/FoldCanvas'
import { GardenView } from '../ui/GardenView'
import { AuthCard } from '../ui/AuthModal'
import { LiveLetterModal } from '../ui/LiveLetterModal'
import { World } from '../engine/world'
import { createPact } from '../sync'
import { ensureDemo } from '../demo'
import { go, toast, useStore } from '../App'
import { Invite } from './Pact'

const FLOAT = ['乌云', '小狗', '纸船', '星星', '金鱼', '雨伞', '樱花', '月亮', '蜜蜂', '风筝', '爱心', '小熊', '蘑菇', '纸飞机']

function Hero() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!
    const items = FLOAT.map((p, i) => ({ c: compose(p), x: (i * 0.137 + 0.05) % 1, y: 0.15 + ((i * 0.29) % 0.75), s: 0.55 + ((i * 7) % 5) * 0.12, ph: i * 1.3, d: (i % 2 ? 1 : -1) }))
    const crane = compose('千纸鹤')
    const sparks: { x: number; y: number; vx: number; vy: number; life: number; max: number; sz: number; rot: number; vr: number; color: string }[] = []
    const PALETTE = ['#c8553d', '#e2b866', '#d98a6c', '#6e8c74', '#e8d5b5']
    let craneBoost = 0
    let cranePhase = 0
    let raf = 0; const t0 = performance.now(); let last = t0
    const mx = { x: 0.5, y: 0.5 }
    const onM = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return; mx.x = (e.clientX - r.left) / r.width; mx.y = (e.clientY - r.top) / r.height }
    const onClick = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      const cx = e.clientX - r.left, cy = e.clientY - r.top
      const hitCrane = Math.hypot(cx - r.width / 2, cy - r.height * 0.36) < 95
      if (hitCrane) craneBoost = 0.85
      const count = hitCrane ? 22 : 14
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45
        const spd = 48 + Math.random() * 115
        sparks.push({
          x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 35,
          life: 0, max: 0.85 + Math.random() * 0.55,
          sz: 4 + Math.random() * 5, rot: Math.random() * Math.PI * 2, vr: (Math.random() - 0.5) * 8,
          color: PALETTE[i % PALETTE.length],
        })
      }
      if (sparks.length > 90) sparks.splice(0, sparks.length - 90)
    }
    addEventListener('pointermove', onM)
    cv.addEventListener('pointerdown', onClick)
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio)
      if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, r.width, r.height)
      const t = (now - t0) / 1000
      if (craneBoost > 0) craneBoost = Math.max(0, craneBoost - dt * 0.55)
      cranePhase += dt * (1 + craneBoost * 0.42)
      for (const it of items) {
        const px = ((it.x + t * 0.008 * it.d + 1) % 1.1 - 0.05) * r.width + (mx.x - 0.5) * 30 * it.s
        const py = it.y * r.height + Math.sin(t * 0.7 + it.ph) * 12 + (mx.y - 0.5) * 20 * it.s
        if (Math.abs(px - r.width / 2) < r.width * 0.18 && Math.abs(py - r.height * 0.42) < r.height * 0.22) continue
        drawFold(ctx, it.c.body, it.c.look, px, py, { t: t + it.ph, scale: it.s * Math.min(1.2, r.width / 900), alpha: 0.85, moving: it.c.move === 'walk', flying: it.c.move === 'fly', shadow: false, spin: 0.4 })
      }
      const k = (t % 9) / 9
      const fold = craneBoost > 0.1 ? 1 : (k < 0.42 ? k / 0.42 : k < 0.86 ? 1 : 1 - (k - 0.86) / 0.14)
      const sc = Math.min(r.width, r.height) / 260
      const cx = r.width / 2 + Math.sin(t * 0.5) * 6
      const cy = r.height * 0.36 + (fold >= 1 ? Math.sin(cranePhase * 2) * (6 + craneBoost * 2.5) : 0)
      if (craneBoost > 0.05) {
        const halo = ctx.createRadialGradient(cx, cy - 18 * sc, 4, cx, cy - 18 * sc, 72 * sc)
        halo.addColorStop(0, `rgba(226,184,102,${0.26 * Math.min(1, craneBoost)})`)
        halo.addColorStop(1, 'rgba(226,184,102,0)')
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy - 18 * sc, 72 * sc, 0, Math.PI * 2); ctx.fill()
      }
      drawFold(ctx, crane.body, crane.look, cx, cy, { t: cranePhase, fold, scale: sc * (1 + craneBoost * 0.03), flying: fold >= 1, paper: [40, 30, 96], shadow: false })
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i]
        sp.life += dt
        if (sp.life >= sp.max) { sparks.splice(i, 1); continue }
        sp.vy += 120 * dt; sp.vx *= 0.975
        sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.rot += sp.vr * dt
        const a = Math.max(0, 1 - sp.life / sp.max)
        ctx.save()
        ctx.translate(sp.x, sp.y); ctx.rotate(sp.rot)
        ctx.globalAlpha = a * 0.88
        ctx.fillStyle = sp.color
        ctx.beginPath()
        ctx.moveTo(0, -sp.sz); ctx.lineTo(sp.sz * 0.72, 0); ctx.lineTo(0, sp.sz * 0.72); ctx.lineTo(-sp.sz * 0.72, 0)
        ctx.closePath(); ctx.fill()
        ctx.restore()
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', onM); cv.removeEventListener('pointerdown', onClick) }
  }, [])
  return <canvas ref={ref} title="轻点画布可撒落纸屑，轻触千纸鹤会振翅" />
}

const STEPS = [
  { n: '一', t: '落笔', d: '想到什么就写什么。一句话、一个念头，写在一张小纸条上。', p: '纸条' },
  { n: '二', t: '折物', d: '纸条按内容折成小狗、乌云、雨伞、月亮……也可以折成你想要的任何东西。', p: '被雨淋湿的小狗' },
  { n: '三', t: '纸匣', d: '攒满一柜子，封成纸匣，系上红绳寄给 TA。链接加口令，没注册也能拆。', p: '礼物' },
  { n: '四', t: '纸庭', d: '每拆开一只，它就住进你们共有的小世界，和别的纸生灵碰见、躲雨、交朋友，一连串地出事。', p: '千纸鹤' },
]

const MORE = [
  { t: '画活了', p: '小猫', d: '在纸条上画一只猫，放进纸庭，它就照你画的样子走来走去。' },
  { t: '轻语', p: '纸飞机', d: '想你了、早安、晚安、抱抱、摸摸头——点一下，TA 的纸庭飞进一只纸飞机。' },
  { t: '心情天气', p: '乌云', d: '今天心里下雨？选一朵乌云，TA 的纸庭上空也会飘过来。' },
  { t: '明信片', p: '信封', d: '拆开的纸笺、此刻的纸庭，都能做成一张明信片留下来。' },
]

export function Home({ showPacts = false }: { showPacts?: boolean }) {
  useStore()
  const [newP, setNewP] = useState(false)
  const [liveOpen, setLiveOpen] = useState(false)
  const signedIn = !!getAuthToken() && db.profile?.mode === 'account'
  if (!showPacts || !db.profile) {
    return (
      <div>
        <section className="hero hero-auth">
          <Hero />
          <div className="copy">
            <h1>凡几<span className="seal">纸</span></h1>
            <div className="sub">想你一次，就折一只</div>
            <div className="cta">
              {db.profile ? (
                <button className="btn zhu" onClick={() => go('/pacts')}>打开我的纸约</button>
              ) : (
                <button className="btn zhu" onClick={() => document.getElementById('start')?.scrollIntoView({ behavior: 'smooth' })}>登录 / 注册，折第一只</button>
              )}
              <button className="btn" onClick={() => go('/play')}>先去试纸台试玩</button>
              <button className="btn ghost" onClick={() => setLiveOpen(true)}>读明信片活信</button>
            </div>
          </div>
          <div className="scroll">轻点画布可撒落纸屑 · 向下登录或体验纸庭 ↓</div>
        </section>

        {/* 首屏下方第一站：登录 / 注册名印，随后是试玩区 */}
        <section className="section auth-first" id="start">
          {signedIn && db.profile ? (
            <div className="paper home-welcome crease">
              <span className="seal">{db.profile.name.slice(0, 1)}</span>
              <h2>{db.profile.name}，欢迎回来</h2>
              <p className="muted">名印已在线（@{db.profile.username}）。你留下的字、画、八音盒与纸庭，都完好在这里。</p>
              <div className="row" style={{ justifyContent: 'center', gap: '.6rem' }}>
                <button className="btn zhu" onClick={() => go('/pacts')}>继续你们的纸约 →</button>
                <button className="btn" onClick={() => go('/play')}>去试纸台玩玩</button>
              </div>
            </div>
          ) : (
            <div style={{ maxWidth: 500, margin: '0 auto' }}>
              <AuthCard
                defaultTab="register"
                title="登录或注册凡几名印"
                subtitle="新账号用用户名注册，不必填写邮箱。折好的纸匣可生成链接寄给 TA，对方通过链接注册即可与你结成纸约。"
                allowGuest
                guestLabel="先不注册，游客身份留个名字体验 →"
                onSuccess={() => {
                  const d = ensureDemo()
                  go(`/p/${d.id}/cabinet`)
                  toast('欢迎进入凡几！先拆拆示例橱柜里的折物，或去「纸约」结一条双人红线')
                }}
              />
            </div>
          )}
        </section>

        <section className="section reveal">
          <h2>一张纸，一次想念</h2>
          <p className="muted" style={{ maxWidth: 640 }}>“凡几”是“一共多少”。想到你几次，就送你几只；你想拆多少，就拆多少。拆开的是小狗、小虎，也可能是一只被雨淋湿的小狗。</p>
          <div className="steps" style={{ marginTop: '1.4rem' }}>{STEPS.map((s, idx) => (
            <div key={s.n} className="paper step crease reveal" style={{ ['--d' as string]: `${idx * 80}ms` }}><div className="n">{s.n}</div><h3>{s.t}</h3><FoldCanvas phrase={s.p} mode="loop" /><p className="muted" style={{ margin: 0, fontSize: '.92rem' }}>{s.d}</p></div>
          ))}</div>
        </section>
        <section className="section reveal">
          <h2>还有这些小事</h2>
          <p className="muted" style={{ maxWidth: 640 }}>不想写长的时候，也有办法让 TA 知道。</p>
          <div className="steps more" style={{ marginTop: '1.2rem' }}>{MORE.map((s, idx) => (
            <div key={s.t} className="paper step crease reveal" style={{ ['--d' as string]: `${idx * 80}ms` }}><h3>{s.t}</h3><FoldCanvas phrase={s.p} mode="loop" /><p className="muted" style={{ margin: 0, fontSize: '.92rem' }}>{s.d}</p></div>
          ))}</div>
        </section>
        <section className="section reveal">
          <h2>纸庭里的多米诺（试玩区）</h2>
          <div className="stat-strip">
            <span className="stat-pill"><b>{WORDS.length.toLocaleString()}</b><span>日常、诗意与热梗词汇</span></span>
            <span className="stat-pill"><b>{Object.keys(LEX).length}</b><span>类物象原型</span></span>
            <span className="stat-pill"><b>{BODIES.length}</b><span>套原创折纸折法</span></span>
            <span className="stat-pill"><b>{RULES.length + Object.keys(ELEMENT_RULES).length}</b><span>条生态与趣闻反应</span></span>
          </div>
          <p className="muted" style={{ maxWidth: 680 }}>乌云会下雨，雨淋湿了小狗，小狗挤到伞下面；雨停了出太阳，挂起彩虹；种子喝饱了水开出花，蜜蜂采完蜜酿出蜂蜜，香味把熊引了过来……任意一个词都能折，两两相遇有数万种组合。</p>
          <DemoGarden />
        </section>
        <footer className="section faint" style={{ textAlign: 'center' }}>凡几 · 一个关于纸条、折纸和想念的小世界</footer>
        {liveOpen && <LiveLetterModal onClose={() => setLiveOpen(false)} />}
      </div>
    )
  }
  const pacts = db.pacts
  return (
    <div className="page">
      <div className="row" style={{ marginBottom: '1rem' }}>
        <div><div className="title" style={{ fontSize: '1.6rem' }}>{db.profile.name}，你好</div><div className="faint">你有 {pacts.length} 个纸约</div></div>
        <button className="btn zhu" style={{ marginLeft: 'auto' }} onClick={() => setNewP(true)}>＋ 结一个纸约</button>
      </div>
      <div className="pacts">{pacts.map(p => {
        const cab = db.notes.filter(n => n.pact === p.id && inCabinet(n, p)).length
        const gd = db.notes.filter(n => n.pact === p.id && (n.status === 'released' || n.receipt?.released)).length
        const ph = db.notes.filter(n => n.pact === p.id).slice(-3).map(n => n.phrase)
        return (
          <div key={p.id} className="paper pact crease" onClick={() => go(`/p/${p.id}/${cab ? 'cabinet' : 'garden'}`)}>
            <h3>{p.kind === 'self' ? '写给未来的自己' : p.peer}</h3>
            <div className="faint">{p.kind === 'demo' ? '示例纸约' : p.kind === 'self' ? '时间胶囊' : p.joined ? '纸约中' : '等 TA 接受'} · 橱柜 {cab} · 纸庭 {gd}</div>
            <div className="row" style={{ gap: 0 }}>{(ph.length ? ph : ['千纸鹤']).map((x, i) => <FoldCanvas key={i} phrase={x} style={{ width: '33%', height: 90 }} />)}</div>
          </div>
        )
      })}</div>
      <div className="paper" style={{ padding: '1rem 1.2rem', marginTop: '1.2rem' }}>
        <div className="row"><div className="title">试纸台</div><span className="faint">一个只属于你的沙盒：写什么就折什么，看它们怎么撞出一连串的事。</span><button className="btn sm" style={{ marginLeft: 'auto' }} onClick={() => go('/play')}>去玩</button></div>
      </div>
      {newP && <NewPact onClose={() => setNewP(false)} />}
    </div>
  )
}

function NewPact({ onClose }: { onClose: () => void }) {
  const [peer, setPeer] = useState('')
  const [made, setMade] = useState<ReturnType<typeof createPact> | null>(null)
  return (
    <div className="mask"><div className="paper modal">
      <button className="x" onClick={onClose}>×</button>
      {!made ? (
        <>
          <h3>结一个纸约</h3>
          <p className="muted">纸约是两个人之间的一根线。你们各有一只橱柜，共用一座纸庭。</p>
          <div className="field"><label>写给谁</label><input className="input" value={peer} onChange={e => setPeer(e.target.value)} placeholder="TA 的名字" maxLength={12} /></div>
          <div className="row" style={{ marginTop: '1rem' }}>
            <button className="btn zhu" disabled={!peer.trim()} onClick={() => setMade(createPact(peer.trim()))}>生成邀请</button>
            <button className="btn ghost" onClick={() => { const p = createPact('未来的我', 'self'); onClose(); go(`/p/${p.id}/write`) }}>写给未来的自己</button>
          </div>
        </>
      ) : (
        <>
          <h3>把这根线递给 {made.peer}</h3>
          <Invite p={made} />
          <p className="faint" style={{ marginTop: '.8rem' }}>不等 TA 接受也可以先写。封好的纸匣会附带纸约，TA 用链接打开就自动连上。</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn zhu" onClick={() => { onClose(); go(`/p/${made.id}/write`) }}>去落笔</button></div>
        </>
      )}
    </div></div>
  )
}

function DemoGarden() {
  const [w] = useState(() => {
    const w = World.fresh(9)
    const add = (p: string, x: number, mine: boolean) => { const e = w.spawn(compose(p), x); e.note = { id: 'demo:' + p, author: mine ? '我' : 'TA', mine }; return e }
    add('乌云', 520, false); add('小狗', 600, true); add('雨伞', 700, false); add('种子', 820, true); add('蜜蜂', 900, false); add('青蛙', 1040, true); add('小熊', 1700, false); add('蜂蜜', 1760, true)
    return w
  })
  return <div style={{ marginTop: '1rem' }}><GardenView world={w} mode="sandbox" /></div>
}
