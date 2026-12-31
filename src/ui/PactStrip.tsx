import { useEffect, useState } from 'react'
import { db, save, uid, enqueue, type PactRec } from '../store'
import { NUDGES, WEATHERS, WEATHER_OF, NUDGE_OF, dayDiff, ymd } from '../prompts'
import { sendNudge, sendWeather, sendDates, sendCity, sendWishlist } from '../sync'
import { CITIES, cityClock, cityDistanceKm, ensureSolarTermNote, fetchCityWeather } from '../sky'
import { demoNudge, demoWeather } from '../demo'
import { sfx } from '../sfx'
import { toast } from '../App'
import { RitualDrawer } from './RitualDrawer'

/** 纸约顶部的小条：认识多少天、离见面几天、两个人今天的天气、轻语、双人雅趣 */
export function PactStrip({ p }: { p: PactRec }) {
  const [dates, setDates] = useState(false)
  const [wx, setWx] = useState(false)
  const [ritual, setRitual] = useState(false)
  useEffect(() => { ensureSolarTermNote(p) }, [p.id])
  if (p.kind === 'self') return null
  const distKm = cityDistanceKm(p.myCity, p.peerCity)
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
      <button className="pchip" onClick={() => setDates(true)} title="认识的日子、下次见面愿望单与两地天光日弧">
        {Number.isFinite(met) && met >= 0 ? <>认识第 <b>{met + 1}</b> 天</> : '记下认识那天'}
        <span className="dot">·</span>
        {Number.isFinite(toMeet) && toMeet > 0 ? <>离见面 <b>{toMeet}</b> 天</> : toMeet === 0 ? <b>今天见面！</b> : '下次见面？'}
        {distKm !== null && distKm > 0 ? <><span className="dot">·</span>{distKm}km</> : null}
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
  const [myCity, setMyCity] = useState(p.myCity ?? '宁波')
  const [peerCity, setPeerCity] = useState(p.peerCity ?? (p.kind === 'demo' ? '杭州' : ''))
  const [myWx, setMyWx] = useState<{ temp: number; desc: string } | null>(null)
  const [peerWx, setPeerWx] = useState<{ temp: number; desc: string } | null>(null)
  const [wishText, setWishText] = useState('')
  const [wishTier, setWishTier] = useState<'must' | 'maybe' | 'daily'>('must')
  const [wishes, setWishes] = useState(() => p.wishlist ? [...p.wishlist] : [])

  useEffect(() => {
    void fetchCityWeather(myCity).then(setMyWx)
    void fetchCityWeather(peerCity).then(setPeerWx)
  }, [myCity, peerCity])

  const myClk = cityClock(myCity)
  const peerClk = cityClock(peerCity || myCity)
  const distKm = cityDistanceKm(myCity, peerCity || myCity)
  const sunPos = (h: number, m: number) => {
    const f = (h + m / 60) / 24
    const x = 24 + f * 312
    const y = 64 - Math.sin(f * Math.PI) * 44
    return { x, y }
  }
  const pMe = sunPos(myClk.hour, myClk.min)
  const pTa = sunPos(peerClk.hour, peerClk.min)

  const addWish = () => {
    const t = wishText.trim().slice(0, 48)
    if (!t) return
    const next = [...wishes, { id: uid(8), tier: wishTier, text: t, done: false }].slice(0, 30)
    setWishes(next); setWishText('')
    void sendWishlist(p, next)
  }
  const toggleWish = (id: string) => {
    const next = wishes.map(w => w.id === id ? { ...w, done: !w.done } : w)
    setWishes(next)
    void sendWishlist(p, next)
  }
  const save1 = async () => {
    p.met = met || undefined; p.meet = meet || undefined
    p.myCity = myCity || undefined
    if (p.kind !== 'duo' || !p.peerCity) p.peerCity = peerCity || undefined
    save()
    if (p.kind === 'duo' && p.joined) {
      await sendDates(p)
      if (myCity) await sendCity(p, myCity)
    }
    toast('日子与两地天光已记下')
    onClose()
  }
  const TIER_LABEL = { must: '必做', maybe: '有空做', daily: '日常小事' } as const

  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal" style={{ width: 'min(540px, 100%)', maxHeight: '86vh', overflowY: 'auto' }}>
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <h3>两地天光 · 我们的日子</h3>

        {/* 一条日弧 · 两地天光（无需开定位，按城市计算时区、距离与实时天气） */}
        <div className="cloud-box" style={{ marginBottom: '.75rem' }}>
          <svg viewBox="0 0 360 82" style={{ width: '100%', height: 74, display: 'block' }} aria-label="两地天光日弧">
            <path d="M 24 64 Q 180 -20 336 64" fill="none" stroke="rgba(62,107,110,0.32)" strokeWidth="2" strokeDasharray="4 4" />
            <line x1="16" y1="64" x2="344" y2="64" stroke="rgba(130,96,62,0.22)" strokeWidth="1" />
            <circle cx={pMe.x} cy={pMe.y} r="7" fill="#C8553D" />
            <text x={pMe.x} y={pMe.y - 11} textAnchor="middle" fontSize="11" fill="#C8553D">我 {myClk.label}</text>
            <circle cx={pTa.x} cy={pTa.y} r="7" fill="#3E6B6E" />
            <text x={pTa.x} y={pTa.y + 18} textAnchor="middle" fontSize="11" fill="#3E6B6E">{p.peer} {peerClk.label}</text>
          </svg>
          <div className="row" style={{ justifyContent: 'space-between', fontSize: '.82rem', gap: '.4rem', flexWrap: 'wrap' }}>
            <span>我（{myCity || '未选'}）{myWx ? `${myWx.desc} ${myWx.temp}°C` : myClk.label}</span>
            <span className="tag">{myClk.awake && peerClk.awake ? '☀ 共闲时段 · 适合问候' : '🌙 一方夜深 · 宜用慢递'}</span>
            <span>{p.peer}（{peerCity || '未选'}）{peerWx ? `${peerWx.desc} ${peerWx.temp}°C` : peerClk.label}</span>
          </div>
          {distKm !== null && distKm > 0 && <div className="faint" style={{ fontSize: '.78rem', textAlign: 'center', marginTop: '.3rem' }}>两城直线距离约 {distKm} 公里（仅选城市，不索要定位权限）</div>}
          <div className="row" style={{ gap: '.45rem', marginTop: '.45rem' }}>
            <select className="input grow" value={myCity} onChange={e => setMyCity(e.target.value)} aria-label="我所在的城市">
              {CITIES.map(c => <option key={c.name} value={c.name}>我在：{c.name}</option>)}
            </select>
            <select className="input grow" value={peerCity} onChange={e => setPeerCity(e.target.value)} aria-label="对方所在的城市">
              <option value="">{p.peer} 所在城市（可选）</option>
              {CITIES.map(c => <option key={c.name} value={c.name}>{p.peer} 在：{c.name}</option>)}
            </select>
          </div>
        </div>

        <div className="row" style={{ gap: '.6rem' }}>
          <div className="field grow"><label htmlFor="met">认识那天</label><input id="met" className="input" type="date" max={ymd()} value={met} onChange={e => setMet(e.target.value)} /></div>
          <div className="field grow"><label htmlFor="meet">下次见面</label><input id="meet" className="input" type="date" min={ymd()} value={meet} onChange={e => setMeet(e.target.value)} /></div>
        </div>

        {/* 见面愿望折页（必做 / 有空做 / 日常小事） */}
        <div className="cloud-box" style={{ marginTop: '.75rem' }}>
          <b>见面愿望折页（{wishes.filter(w => w.done).length}/{wishes.length} 已完成）</b>
          <div className="row" style={{ gap: '.35rem', marginTop: '.4rem' }}>
            <select className="input" style={{ width: 102 }} value={wishTier} onChange={e => setWishTier(e.target.value as 'must' | 'maybe' | 'daily')}>
              <option value="must">必做</option>
              <option value="maybe">有空做</option>
              <option value="daily">日常小事</option>
            </select>
            <input className="input grow" maxLength={48} value={wishText} onChange={e => setWishText(e.target.value)} placeholder="下次见面想一起去做的事…" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addWish() } }} />
            <button type="button" className="btn sm zhu" onClick={addWish}>添一条</button>
          </div>
          {wishes.length > 0 && (
            <div className="col" style={{ gap: '.3rem', marginTop: '.5rem' }}>
              {wishes.map(w => (
                <label key={w.id} className="row" style={{ cursor: 'pointer', fontSize: '.88rem', opacity: w.done ? .65 : 1 }}>
                  <input type="checkbox" checked={!!w.done} onChange={() => toggleWish(w.id)} />
                  <span className="tag">{TIER_LABEL[w.tier]}</span>
                  <span style={{ textDecoration: w.done ? 'line-through' : 'none' }}>{w.text}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="row" style={{ justifyContent: 'flex-end', marginTop: '.8rem' }}>
          <button className="btn ghost" onClick={() => { setMet(''); setMeet('') }}>清空日期</button>
          <button className="btn zhu" onClick={save1}>记下</button>
        </div>
      </div>
    </div>
  )
}
