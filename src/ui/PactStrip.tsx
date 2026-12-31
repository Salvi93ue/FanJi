import { useState } from 'react'
import { db, save, enqueue, type PactRec } from '../store'
import { NUDGES, WEATHERS, WEATHER_OF, NUDGE_OF, dayDiff, ymd } from '../prompts'
import { sendNudge, sendWeather, sendDates } from '../sync'
import { demoNudge, demoWeather } from '../demo'
import { sfx } from '../sfx'
import { toast } from '../App'
import { RitualDrawer } from './RitualDrawer'

/** 纸约顶部的小条：认识多少天、离见面几天、两个人今天的天气、轻语、双人雅趣 */
export function PactStrip({ p }: { p: PactRec }) {
  const [dates, setDates] = useState(false)
  const [wx, setWx] = useState(false)
  const [ritual, setRitual] = useState(false)
  if (p.kind === 'self') return null
  const pendingRitual = (p.blindPrompts || []).filter(b => b.peerAnswer && !b.myAnswer).length
    + (p.warmGifts || []).filter(g => g.from === 'peer' && !g.openedAt).length
  const met = p.met ? dayDiff(p.met) : NaN
  const toMeet = p.meet ? -dayDiff(p.meet) : NaN
  const fresh = (w?: { at: number }) => !!w && Date.now() - w.at < 36 * 3600e3
  const mine = fresh(p.myWeather) ? WEATHER_OF(p.myWeather!.k) : undefined
  const peer = fresh(p.peerWeather) ? WEATHER_OF(p.peerWeather!.k) : undefined
  const me = db.profile?.name ?? '我'

  const nudge = async (k: string) => {
    const nd = NUDGE_OF(k)!
    sfx.pop()
    if (p.kind === 'demo') { demoNudge(p, k); toast(`${nd.i} 已经告诉凡几：${nd.n}`); return }
    if (!p.joined) { toast('TA 还没接受纸约，轻语送不到。先把邀请或纸匣发给 TA'); return }
    const ok = await sendNudge(p, k)
    toast(ok ? `${nd.i} ${nd.n}，已经送到` : `${nd.i} 信使不在线，联网后会自动送到`)
  }
  const setWeather = async (k: string) => {
    setWx(false)
    const w = WEATHER_OF(k)!
    enqueue(p.id, { kind: 'weather', k, who: me, at: Date.now() })
    if (p.kind === 'demo') { p.myWeather = { k, at: Date.now() }; save(); demoWeather(p, k) }
    else if (p.joined) await sendWeather(p, k)
    else { p.myWeather = { k, at: Date.now() }; save() }
    toast(`今天的你：${w.i} ${w.n}${p.kind === 'duo' && p.joined ? `，${p.peer} 那边的纸庭也会飘过来` : ''}`)
  }

  return (
    <div className="pstrip">
      <button className="pchip" onClick={() => setDates(true)} title="认识的日子与下次见面">
        {Number.isFinite(met) && met >= 0 ? <>认识第 <b>{met + 1}</b> 天</> : '记下认识那天'}
        <span className="dot">·</span>
        {Number.isFinite(toMeet) && toMeet > 0 ? <>离见面 <b>{toMeet}</b> 天</> : toMeet === 0 ? <b>今天见面！</b> : '下次见面是哪天？'}
      </button>
      <button className="pchip" onClick={() => setWx(v => !v)} aria-expanded={wx} title="今天的心情天气">
        我 {mine ? mine.i : '＋'} <span className="dot">·</span> {p.peer} {peer ? peer.i : '…'}
      </button>
      <button className="pchip" onClick={() => setRitual(true)} title="同题盲答 / 双盲诗 · 早安纸条瓶 · 可自主点开的暖手小物">
        ✦ 雅趣{pendingRitual > 0 ? <b style={{ color: 'var(--zhu)', marginLeft: 3 }}>·{pendingRitual}</b> : null}
      </button>
      <div className="nudges" role="group" aria-label="轻语">
        {NUDGES.map(n => <button key={n.k} className="nudge" onClick={() => nudge(n.k)} title={n.say}><span>{n.i}</span>{n.n}</button>)}
      </div>
      {wx && (
        <div className="wx-pop paper">
          <div className="faint" style={{ marginBottom: '.35rem' }}>今天的你是什么天气？{p.peer} 的纸庭会飘过同样的天气。</div>
          <div className="wx-row">{WEATHERS.map(w => <button key={w.k} className={'wx' + (p.myWeather?.k === w.k && mine ? ' on' : '')} onClick={() => setWeather(w.k)}><span>{w.i}</span>{w.n}</button>)}</div>
          {peer && <div className="faint" style={{ marginTop: '.4rem' }}>{p.peer} 今天：{peer.i} {peer.n}{(peer.k === 'rain' || peer.k === 'storm') ? ' —— 要不要给 TA 一个抱抱？' : ''}</div>}
        </div>
      )}
      {dates && <DatesModal p={p} onClose={() => setDates(false)} />}
      {ritual && <RitualDrawer p={p} onClose={() => setRitual(false)} />}
    </div>
  )
}

function DatesModal({ p, onClose }: { p: PactRec; onClose: () => void }) {
  const [met, setMet] = useState(p.met ?? '')
  const [meet, setMeet] = useState(p.meet ?? '')
  const save1 = async () => {
    p.met = met || undefined; p.meet = meet || undefined; save()
    if (p.kind === 'duo' && p.joined) await sendDates(p)
    toast('日子记下了' + (p.kind === 'duo' && p.joined ? `，${p.peer} 那边也会更新` : ''))
    onClose()
  }
  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal">
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <h3>我们的日子</h3>
        <div className="field"><label htmlFor="met">认识那天</label><input id="met" className="input" type="date" max={ymd()} value={met} onChange={e => setMet(e.target.value)} /></div>
        <div className="field" style={{ marginTop: '.8rem' }}><label htmlFor="meet">下次见面</label><input id="meet" className="input" type="date" min={ymd()} value={meet} onChange={e => setMeet(e.target.value)} /></div>
        <p className="faint" style={{ marginTop: '.7rem' }}>见面那天、每满 100 天、认识的周年，纸庭里会放一场烟火。两个人都能改，改了会同步给对方。</p>
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: '.8rem' }}>
          <button className="btn ghost" onClick={() => { setMet(''); setMeet('') }}>清空</button>
          <button className="btn zhu" onClick={save1}>记下</button>
        </div>
      </div>
    </div>
  )
}
