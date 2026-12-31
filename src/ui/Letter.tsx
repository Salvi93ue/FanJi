import { useEffect, useRef, useState } from 'react'
import type { NoteRec, PactRec } from '../store'
import { save, MOOD_CN, setPendingReply } from '../store'
import { isEmptyDrawing } from '../drawing'
import { compose, PAPER } from '../engine/compose'
import { FoldCanvas } from './FoldCanvas'
import { DrawingView } from './DrawingView'
import { Reveal } from './Anim'
import { sfx, MUSIC_BOX_NOTES } from '../sfx'
import { receipt, reply, redeemCoupon } from '../sync'
import { PostcardModal } from './Postcard'
import { ScratchFoil } from './ScratchFoil'
import { notePostcard } from '../postcard'
import { openOrigamiCraftPrint } from '../printBook'
import { go, toast } from '../App'

/** 拆开一只折物：展开动画 → 八音盒随信轻响 → 信纸逐字浮现 → 回折/入庭 */
export function Letter({ note, pact, onClose, onRelease, review }: { note: NoteRec; pact: PactRec; onClose: () => void; onRelease?: () => void; review?: boolean }) {
  const needsGate = !review && note.status === 'arrived' && !!(note.openWhen || note.riddle)
  const [phase, setPhase] = useState<'gate' | 'unfold' | 'read'>(review ? 'read' : needsGate ? 'gate' : 'unfold')
  const [riddleAns, setRiddleAns] = useState('')
  const [riddleErr, setRiddleErr] = useState('')
  const [redeemedAt, setRedeemedAt] = useState<number | undefined>(note.coupon?.redeemedAt)
  const [back, setBack] = useState(note.reply && note.replyBy === 'me' ? note.reply : '')
  const [sent, setSent] = useState(!!(note.reply && note.replyBy === 'me'))
  const [card, setCard] = useState(false)
  const [playing, setPlaying] = useState(false)
  const playTimer = useRef<number | null>(null)
  const c = compose(note.phrase)
  const pp = PAPER[note.paper] ?? PAPER.plain
  const hasMelody = !!(note.melody && note.melody.length > 0)

  const triggerMelody = () => {
    if (!hasMelody) return
    if (playTimer.current) { clearTimeout(playTimer.current); playTimer.current = null }
    setPlaying(true)
    sfx.playMelody(note.melody)
    playTimer.current = window.setTimeout(() => { setPlaying(false); playTimer.current = null }, (note.melody!.length * 270) + 500)
  }

  useEffect(() => {
    let autoT: number | null = null
    if (!review) sfx.unfold()
    else if (hasMelody) autoT = window.setTimeout(triggerMelody, 220)
    return () => {
      if (autoT) clearTimeout(autoT)
      if (playTimer.current) clearTimeout(playTimer.current)
      sfx.stopMelody()
    }
  }, [])

  const open = () => {
    if (note.status === 'arrived') { note.status = 'opened'; note.openedAt = Date.now(); save(); receipt(note, 'opened') }
    setPhase('read')
    if (hasMelody) setTimeout(triggerMelody, 140)
  }
  const release = () => {
    note.status = 'released'; note.releasedAt = Date.now(); save(); receipt(note, 'released'); sfx.fold()
    onRelease?.()
  }
  const echoFold = () => {
    // 若这只来信还没进纸庭，顺手先放它入庭等候，保证回折送达后两只折物一定能在庭中重逢
    const wasReleased = note.status === 'released'
    if (!wasReleased) {
      note.status = 'released'; note.releasedAt = Date.now(); save(); receipt(note, 'released')
    }
    setPendingReply(pact.id, { id: note.id, phrase: note.phrase, author: note.author || pact.peer })
    onClose()
    go(`/p/${pact.id}/write`)
    toast(wasReleased ? `正在回折给「${note.phrase}」，折好寄出后它们会循红线重逢` : `已将「${note.phrase}」放入纸庭等候，去折一只回礼陪它吧`)
  }
  const keep = () => { if (note.status === 'arrived') open(); onClose() }
  const d = new Date(note.created)
  const when = `${d.getMonth() + 1} 月 ${d.getDate()} 日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const hasDrawing = !isEmptyDrawing(note.drawing)
  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget && phase === 'read') keep() }}>
      <div className="modal letter">
        {phase === 'gate' && (
          <div className="paper crease wax-gate fadeup">
            <button className="x" onClick={onClose} aria-label="先不拆">×</button>
            <div className="wax-seal-dot" aria-hidden="true">封</div>
            <h3 className="title" style={{ margin: '.4rem 0 .25rem' }}>情境封条</h3>
            {note.openWhen && <p className="wax-cond">「{note.openWhen}」</p>}
            {note.riddle && (
              <div className="field" style={{ marginTop: '.7rem', textAlign: 'left' }}>
                <label>拆信暗号：{note.riddle.q}</label>
                <input className="input" value={riddleAns} onChange={e => { setRiddleAns(e.target.value); setRiddleErr('') }} placeholder="输入你们约定的答案" />
                {riddleErr && <div className="err">{riddleErr}</div>}
              </div>
            )}
            <div className="row" style={{ justifyContent: 'center', gap: '.55rem', marginTop: '.9rem' }}>
              <button type="button" className="btn ghost" onClick={onClose}>留到合适的时候</button>
              <button type="button" className="btn zhu" onClick={() => {
                if (note.riddle && riddleAns.trim().toLowerCase() !== note.riddle.a.trim().toLowerCase()) {
                  setRiddleErr('暗号好像不对，再想一想～')
                  return
                }
                sfx.unfold()
                setPhase('unfold')
              }}>此刻拆封展信 →</button>
            </div>
          </div>
        )}
        {phase === 'unfold' && <FoldCanvas concept={c} mode="unfold" paper={note.paper} className="stage" onDone={open} size={1.5} />}
        {phase === 'read' && (
          <div className="paper crease sheet-open fadeup" style={{ background: `hsl(${pp.h} ${Math.min(pp.s, 35)}% ${Math.max(88, pp.l)}%)` }}>
            <button className="x" onClick={keep}>×</button>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: '.4rem', paddingRight: '2rem' }}>
              <div className="faint">
                {note.from === 'me' ? '你' : note.author} 写于 {when} · 折成了「{note.phrase}」
                {note.mood && MOOD_CN[note.mood] ? <> · <span className="tag">{MOOD_CN[note.mood]}</span></> : null}
              </div>
              <button type="button" className="btn ghost sm" onClick={() => { sfx.unfold(); setPhase('unfold') }} title="重看 2.5D 折痕展信动画">重看展信</button>
            </div>
            {note.replyTo && (
              <div className="bond-ribbon">
                <span>⇄ 两相回折 · 回应「{note.replyTo.phrase}」</span>
              </div>
            )}
            {hasMelody && (
              <button type="button" className={'melody-strip-btn' + (playing ? ' playing' : '')} onClick={triggerMelody} title="点击再听一遍纸孔八音盒">
                <span className="m-ico">♪</span>
                <span className="m-holes">
                  {note.melody!.map((nIdx, idx) => (
                    <i key={idx} style={{ transform: `translateY(${(3.5 - nIdx * 0.9).toFixed(1)}px)` }} title={MUSIC_BOX_NOTES[nIdx]?.name} />
                  ))}
                </span>
                <span className="m-txt">{playing ? '八音盒轻响中…' : '再听一遍八音盒'}</span>
              </button>
            )}
            {note.text ? <Reveal text={note.text} className="text" delay={150} /> : null}
            {note.scratchText && <ScratchFoil text={note.scratchText} />}
            {note.coupon && (
              <div className={'coupon-ticket' + (redeemedAt ? ' redeemed' : '')}>
                <div className="coupon-main">
                  <div className="coupon-kicker">心意兑换券 · 线下约定</div>
                  <div className="coupon-title">{note.coupon.title}</div>
                  {note.coupon.detail && <div className="faint" style={{ fontSize: '.84rem', marginTop: '.15rem' }}>{note.coupon.detail}</div>}
                </div>
                <div className="coupon-stub">
                  {redeemedAt ? (
                    <span className="coupon-stamp">已兑现<small>{new Date(redeemedAt).toLocaleDateString('zh-CN')}</small></span>
                  ) : (
                    <button
                      type="button"
                      className="btn zhu sm"
                      onClick={() => {
                        sfx.unfold()
                        redeemCoupon(note)
                        setRedeemedAt(note.coupon?.redeemedAt || Date.now())
                        toast(`已撕下并标记兑现「${note.coupon!.title}」`)
                      }}
                    >撕下兑现</button>
                  )}
                </div>
              </div>
            )}
            {hasDrawing && <DrawingView drawing={note.drawing} className="dj-letter" animate />}
            {hasDrawing && note.alive && <div className="faint alive-note">✦ 这张画会活过来：放进纸庭后，它就是纸庭里那只“{note.phrase}”。</div>}
            {!note.text && !hasDrawing && <div className="text faint">这张纸上没有留下字，也没有画。</div>}
            <div className="sign">—— {note.from === 'me' ? '我' : note.author}</div>
            {note.reply && note.replyBy === 'peer' && <div className="back"><div className="faint">纸背面，{pact.peer} 写了一句：</div><div>{note.reply}</div></div>}
            {note.from === 'peer' && (
              <div className="back">
                {sent ? <div><span className="faint">你在背面写了：</span>{back}</div> : (
                  <div className="row">
                    <input className="input grow" maxLength={100} value={back} onChange={e => setBack(e.target.value)} placeholder="在背面回一句（≤100 字，可不写）" />
                    <button className="btn sm" disabled={!back.trim()} onClick={() => { reply(note, back.trim()); setSent(true); sfx.crease() }}>写上</button>
                  </div>
                )}
              </div>
            )}
            <div className="row" style={{ marginTop: '1rem', justifyContent: 'flex-end', gap: '.45rem', flexWrap: 'wrap' }}>
              <button className="btn ghost sm" onClick={() => setCard(true)} title="把这张纸笺做成一张可以保存的明信片">📮 明信片</button>
              <button className="btn ghost sm" style={{ marginRight: 'auto' }} onClick={() => { if (!openOrigamiCraftPrint(note, pact.peer)) toast('浏览器拦截了打印窗口，请允许弹窗') }} title="经典模具导出 300 DPI 可打印实体折纸展开图，其余造型导出手工书签">✂ 打印折纸图</button>
              {note.from === 'peer' && pact.kind !== 'self' && (
                <button className="btn dai sm" onClick={echoFold} title="回折一只给 TA，两只折物在纸庭会循着红线重逢">⇄ 回折一封</button>
              )}
              {(note.status === 'opened' || note.status === 'arrived') && (note.from === 'peer' || pact.kind === 'self') ? (
                <>
                  <button className="btn ghost" onClick={keep}>先收着</button>
                  <button className="btn zhu" onClick={release}>放它去纸庭 →</button>
                </>
              ) : <button className="btn" onClick={onClose}>合上</button>}
            </div>
          </div>
        )}
      </div>
      {card && <PostcardModal name={`凡几-${note.phrase}.png`} onClose={() => setCard(false)} make={() => notePostcard(note, pact.peer)} />}
    </div>
  )
}
