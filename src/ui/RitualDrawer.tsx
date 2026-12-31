// 凡几 · 双人雅趣抽屉（同题盲答 / 双盲诗 · 早安纸条玻璃瓶 · 可自主点开的暖手小物）
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { db, save, uid, type BlindPromptRec, type JarRec, type PactRec, type WarmGiftRec } from '../store'
import { sendBlindPrompt, sendMorningJar, sendWarmGift } from '../sync'
import { getWorld } from '../worlds'
import { compose } from '../engine/compose'
import { sfx } from '../sfx'
import { ymd } from '../prompts'
import { toast } from '../App'

const QA_PROMPTS = [
  '如果把今天的心情折成一种天气，是什么？',
  '最近一次想起对方，是在做什么事？',
  '下次见面，第一件想一起做的小事是什么？',
  '选一首此刻想分享给对方的歌或一句话',
]
const POEM_PROMPTS = [
  '双盲诗 · 各自写两句关于「今晚的风与灯」的句子',
  '双盲诗 · 各自写两句关于「下一次重逢」的句子',
  '双盲诗 · 各自写两句关于「窗外雨声」的句子',
]
const DEMO_POEM_REPLIES = [
  '风穿过竹叶落在我肩头，\n像你远道寄来的半句晚安。',
  '远山还没睡，灯火替我守着夜，\n等折纸飘过河面就到你身边。',
  '雨点敲在宣纸窗沿上，\n我把没说完的话折进一只小船。',
]
const JAR_PRESET = [
  '早安！今天也别太赶，记得喝一口温水。',
  '哪怕今天多云，纸庭里也留着一束太阳给你。',
  '想到你的时候，我就折一只纸鹤放进风里。',
  '累了就靠着枕头歇五分钟，不催你回复。',
  '今天的风很轻，希望吹到你那边也一样温柔。',
  '把这一周的委屈折成纸团丢掉，只留甜的。',
  '离我们下次见面，又悄悄近了一天。',
]
const WARM_LABELS: Record<WarmGiftRec['kind'], { ico: string; name: string }> = {
  stove: { ico: '🔥', name: '暖手小炭炉' },
  tea: { ico: '🍵', name: '热桂花茶包' },
  lantern: { ico: '🏮', name: '暖橘纸手灯' },
}

export function RitualDrawer({ p, onClose }: { p: PactRec; onClose: () => void }) {
  const [tab, setTab] = useState<'blind' | 'jar' | 'warm'>('blind')
  const [bKind, setBKind] = useState<'qa' | 'poem'>('poem')
  const [bPrompt, setBPrompt] = useState(POEM_PROMPTS[0])
  const [bAns, setBAns] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})

  const [jarTitle, setJarTitle] = useState('七日早安纸条瓶')
  const [jarText, setJarText] = useState(JAR_PRESET.join('\n'))
  const [drawnNote, setDrawnNote] = useState<{ title: string; text: string; phrase: string } | null>(null)

  const [warmKind, setWarmKind] = useState<WarmGiftRec['kind']>('stove')
  const [holding, setHolding] = useState(false)
  const [chargeMs, setChargeMs] = useState(0)
  const holdStart = useRef(0)
  const holdTimer = useRef<number | null>(null)
  const [, bump] = useState(0)

  const meName = db.profile?.name || '我'
  const prompts = p.blindPrompts || []
  const jars = p.jars || []
  const gifts = p.warmGifts || []
  const today = ymd()

  const createBlind = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bPrompt.trim() || !bAns.trim()) return
    const item: BlindPromptRec = {
      id: 'bl_' + uid(8),
      kind: bKind,
      prompt: bPrompt.trim().slice(0, 80),
      myAnswer: bAns.trim().slice(0, 200),
      createdAt: Date.now(),
    }
    if (!p.blindPrompts) p.blindPrompts = []
    p.blindPrompts.unshift(item)
    save()
    setBAns('')
    sfx.seal()
    if (p.kind === 'demo') {
      toast('已封入你的那一半，等待凡几背对背写下另一半…')
      window.setTimeout(() => {
        item.peerAnswer = item.kind === 'poem'
          ? DEMO_POEM_REPLIES[Math.floor(Math.random() * DEMO_POEM_REPLIES.length)]
          : '是一阵带着桂花香的微风，吹得纸鹤轻轻摇晃。'
        save(); bump(n => n + 1); sfx.chime()
        toast('✨ 凡几也交卷了，双盲合卷已揭晓！')
      }, 1500)
    } else {
      await sendBlindPrompt(p, item)
      toast(`已寄出${bKind === 'poem' ? '双盲诗' : '同题盲答'}，对方交卷瞬间自动同时揭晓`)
    }
    bump(n => n + 1)
  }

  const submitBlindHalf = async (item: BlindPromptRec) => {
    const ans = (replyDrafts[item.id] || '').trim().slice(0, 200)
    if (!ans) return
    item.myAnswer = ans
    save()
    setReplyDrafts(prev => { const next = { ...prev }; delete next[item.id]; return next })
    sfx.chime()
    if (p.kind === 'duo') await sendBlindPrompt(p, item)
    toast('✨ 双方都交卷了，合卷揭晓！')
    bump(n => n + 1)
  }

  const createJar = async (e: React.FormEvent) => {
    e.preventDefault()
    const lines = jarText.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 30)
    if (lines.length < 2) { toast('至少写 2 条小纸条才能装瓶'); return }
    const item: JarRec = {
      id: 'jar_' + uid(8),
      title: jarTitle.trim().slice(0, 24) || '早安纸条瓶',
      from: 'me',
      author: meName,
      items: lines.map(text => ({ text: text.slice(0, 120), phrase: compose(text).name || '星星' })),
      createdAt: Date.now(),
    }
    if (!p.jars) p.jars = []
    p.jars.unshift(item)
    save()
    sfx.seal()
    if (p.kind === 'duo') await sendMorningJar(p, item)
    toast(`🫙 已装好「${item.title}」（${lines.length} 张纸条）`)
    bump(n => n + 1)
  }

  const drawFromJar = (jar: JarRec) => {
    if (jar.items.some(it => it.drawnDay === today)) {
      toast('今天已经从这只玻璃瓶摇出一只啦，明天早上再来吧～')
      return
    }
    const left = jar.items.filter(it => !it.drawnDay)
    if (!left.length) { toast('这只玻璃瓶里的纸条都抽完啦'); return }
    const picked = left[Math.floor(Math.random() * left.length)]
    picked.drawnDay = today
    save()
    sfx.unfold()
    setDrawnNote({ title: jar.title, text: picked.text, phrase: picked.phrase })
    bump(n => n + 1)
  }

  const startHold = () => {
    setHolding(true)
    holdStart.current = Date.now()
    setChargeMs(0)
    holdTimer.current = window.setInterval(() => setChargeMs(Date.now() - holdStart.current), 60)
  }
  const endHold = async () => {
    if (!holding) return
    setHolding(false)
    if (holdTimer.current) { clearInterval(holdTimer.current); holdTimer.current = null }
    const dur = Date.now() - holdStart.current
    const level: 1 | 2 | 3 = dur > 1800 ? 3 : dur > 800 ? 2 : 1
    const gift: WarmGiftRec = {
      id: 'wg_' + uid(8),
      from: 'me',
      author: meName,
      kind: warmKind,
      level,
      createdAt: Date.now(),
    }
    if (!p.warmGifts) p.warmGifts = []
    p.warmGifts.unshift(gift)
    save()
    sfx.chime()
    if (p.kind === 'duo') await sendWarmGift(p, gift)
    toast(`${WARM_LABELS[warmKind].ico} 已送出「${WARM_LABELS[warmKind].name}」（暖度 ${'★'.repeat(level)}），对方自主点开才会烘干`)
    setChargeMs(0)
    bump(n => n + 1)
  }

  const openWarmGift = (g: WarmGiftRec) => {
    if (g.openedAt) return
    g.openedAt = Date.now()
    save()
    // 只有用户主动点开时，才温和地给院子里淋湿/结霜的折物烘干一点
    const w = getWorld(p.id, p.seed, p)
    for (const e of w.ents) {
      e.s.wet = Math.max(0, e.s.wet - 0.35 * g.level)
      e.s.frozen = Math.max(0, e.s.frozen - 0.35 * g.level)
      e.s.mood = Math.min(1, e.s.mood + 0.15 * g.level)
    }
    sfx.chime()
    toast(`✨ 已点开 ${g.author} 的${WARM_LABELS[g.kind].name}，院里的纸灵暖烘烘的`)
    bump(n => n + 1)
  }

  return createPortal(
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal" style={{ width: 'min(560px, 100%)', maxHeight: '86vh', overflowY: 'auto' }} role="dialog" aria-modal="true" aria-label="双人雅趣">
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <h3 style={{ marginBottom: '.35rem' }}>双人雅趣 · 慢仪式</h3>
        <div className="seg" role="tablist" style={{ marginBottom: '.75rem' }}>
          <button type="button" aria-pressed={tab === 'blind'} onClick={() => setTab('blind')}>同题盲答 / 双盲诗</button>
          <button type="button" aria-pressed={tab === 'jar'} onClick={() => setTab('jar')}>早安纸条瓶</button>
          <button type="button" aria-pressed={tab === 'warm'} onClick={() => setTab('warm')}>暖手小物</button>
        </div>

        {tab === 'blind' && (
          <div className="col" style={{ gap: '.7rem' }}>
            <form className="cloud-box col" onSubmit={createBlind} style={{ gap: '.5rem' }}>
              <div className="row" style={{ gap: '.4rem' }}>
                <button type="button" className={'btn sm ' + (bKind === 'poem' ? 'zhu' : 'ghost')} onClick={() => { setBKind('poem'); setBPrompt(POEM_PROMPTS[0]) }}>双盲诗</button>
                <button type="button" className={'btn sm ' + (bKind === 'qa' ? 'zhu' : 'ghost')} onClick={() => { setBKind('qa'); setBPrompt(QA_PROMPTS[0]) }}>同题盲答</button>
                <button type="button" className="btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => {
                  const pool = bKind === 'poem' ? POEM_PROMPTS : QA_PROMPTS
                  setBPrompt(pool[(pool.indexOf(bPrompt) + 1) % pool.length])
                }}>换一题 ↻</button>
              </div>
              <input className="input" maxLength={80} value={bPrompt} onChange={e => setBPrompt(e.target.value)} placeholder="出题或诗题" />
              <textarea className="input fb-textarea" rows={2} maxLength={200} value={bAns} onChange={e => setBAns(e.target.value)} placeholder={bKind === 'poem' ? '写下你的两句诗（对方在你交卷前看不见）' : '背对背写下你的回答（双方都写完才同时揭晓）'} />
              <button type="submit" className="btn zhu sm" disabled={!bPrompt.trim() || !bAns.trim()}>封存我的这一半</button>
            </form>
            {prompts.length === 0 ? <div className="faint" style={{ textAlign: 'center', padding: '.8rem' }}>还没有盲答或双盲诗，先发起第一题吧。</div> : (
              prompts.map(it => {
                const bothDone = !!(it.myAnswer && it.peerAnswer)
                return (
                  <article key={it.id} className="paper" style={{ padding: '.75rem .9rem' }}>
                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.3rem' }}>
                      <span className="tag">{it.kind === 'poem' ? '双盲诗' : '同题盲答'}</span>
                      <span className="faint" style={{ fontSize: '.76rem' }}>{bothDone ? '已双双合卷' : it.myAnswer ? `等 ${p.peer} 写下另一半…` : `${p.peer} 已封存，等你交卷`}</span>
                    </div>
                    <div style={{ fontWeight: 600, marginBottom: '.4rem' }}>{it.prompt}</div>
                    {bothDone ? (
                      <div className="diary-prose" style={{ whiteSpace: 'pre-wrap' }}>
                        <div><b>我：</b>{it.myAnswer}</div>
                        <div style={{ marginTop: '.3rem' }}><b>{p.peer}：</b>{it.peerAnswer}</div>
                      </div>
                    ) : it.myAnswer ? (
                      <div className="faint" style={{ fontSize: '.86rem' }}>你已写好：「{it.myAnswer}」（待对方提交后同时揭晓）</div>
                    ) : (
                      <div className="row" style={{ gap: '.4rem' }}>
                        <input className="input grow" maxLength={200} value={replyDrafts[it.id] || ''} onChange={e => setReplyDrafts(prev => ({ ...prev, [it.id]: e.target.value }))} placeholder="写下你的那一半，提交即刻双双揭晓" />
                        <button type="button" className="btn zhu sm" onClick={() => void submitBlindHalf(it)}>合卷揭晓</button>
                      </div>
                    )}
                  </article>
                )
              })
            )}
          </div>
        )}

        {tab === 'jar' && (
          <div className="col" style={{ gap: '.7rem' }}>
            {drawnNote && (
              <div className="paper crease fadeup" style={{ padding: '.9rem 1rem', borderColor: 'var(--zhu)' }}>
                <div className="faint" style={{ fontSize: '.8rem' }}>🫙 今日从「{drawnNote.title}」摇出一只「{drawnNote.phrase}」：</div>
                <div style={{ fontFamily: 'var(--serif)', fontSize: '1.08rem', marginTop: '.35rem', lineHeight: 1.7 }}>{drawnNote.text}</div>
              </div>
            )}
            {jars.map(j => {
              const left = j.items.filter(x => !x.drawnDay).length
              const drewToday = j.items.some(x => x.drawnDay === today)
              return (
                <div key={j.id} className="paper row" style={{ padding: '.75rem .9rem', justifyContent: 'space-between' }}>
                  <div>
                    <b>🫙 {j.title}</b> <span className="faint" style={{ fontSize: '.8rem' }}>来自 {j.from === 'me' ? '我' : j.author}</span>
                    <div className="faint" style={{ fontSize: '.8rem' }}>余 {left} / {j.items.length} 只小纸条</div>
                  </div>
                  <button type="button" className="btn zhu sm" disabled={!left || drewToday} onClick={() => drawFromJar(j)}>
                    {!left ? '已抽完' : drewToday ? '今日已摇' : '摇出一只'}
                  </button>
                </div>
              )
            })}
            <form className="cloud-box col" onSubmit={createJar} style={{ gap: '.45rem' }}>
              <b>新装一罐早安纸条玻璃瓶（每行 1 张，最多 30 张）</b>
              <input className="input" maxLength={24} value={jarTitle} onChange={e => setJarTitle(e.target.value)} placeholder="瓶子名字" />
              <textarea className="input fb-textarea" rows={4} value={jarText} onChange={e => setJarText(e.target.value)} />
              <button type="submit" className="btn zhu sm">封瓶寄给 {p.peer}</button>
            </form>
          </div>
        )}

        {tab === 'warm' && (
          <div className="col" style={{ gap: '.75rem' }}>
            <div className="cloud-box" style={{ textAlign: 'center' }}>
              <div className="faint" style={{ fontSize: '.85rem', marginBottom: '.5rem' }}>
                长按下方暖印蓄力（按越久越暖），松手送出一只**未点开的暖手小物**——对方不点开绝不会破坏 TA 院子里的雨雪风景。
              </div>
              <div className="row" style={{ justifyContent: 'center', gap: '.4rem', marginBottom: '.65rem' }}>
                {(['stove', 'tea', 'lantern'] as const).map(k => (
                  <button key={k} type="button" className={'btn sm ' + (warmKind === k ? 'zhu' : 'ghost')} onClick={() => setWarmKind(k)}>
                    {WARM_LABELS[k].ico} {WARM_LABELS[k].name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="wax-seal-dot"
                style={{ width: 82, height: 82, fontSize: '1.1rem', cursor: 'pointer', transform: holding ? 'scale(1.12)' : 'scale(1)', transition: 'transform .15s' }}
                onPointerDown={startHold}
                onPointerUp={() => void endHold()}
                onPointerLeave={() => { if (holding) void endHold() }}
              >
                {holding ? `${Math.min(3, Math.floor(chargeMs / 700) + 1)}★` : '长按'}
              </button>
            </div>
            {gifts.length > 0 && (
              <div className="col" style={{ gap: '.45rem' }}>
                {gifts.map(g => (
                  <div key={g.id} className="paper row" style={{ padding: '.65rem .85rem', justifyContent: 'space-between' }}>
                    <div>
                      <b>{WARM_LABELS[g.kind].ico} {WARM_LABELS[g.kind].name}</b> <span className="tag">{'★'.repeat(g.level)}</span>
                      <div className="faint" style={{ fontSize: '.78rem' }}>来自 {g.from === 'me' ? '我' : g.author} · {g.openedAt ? '已点开暖过纸庭' : '未点开（不主动烘干雨雪）'}</div>
                    </div>
                    {!g.openedAt && (
                      <button type="button" className="btn zhu sm" onClick={() => openWarmGift(g)}>点开暖一暖</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
