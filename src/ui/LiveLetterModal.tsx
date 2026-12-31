// 凡几 · 「一图藏一信」明信片活信拆封弹窗
import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { openLiveLetter, readLiveLetterFromFile, type LiveLetterPayload } from '../stego'
import { FoldCanvas } from './FoldCanvas'
import { DrawingView } from './DrawingView'
import { sfx } from '../sfx'
import { compose } from '../engine/compose'
import { World } from '../engine/world'
import { go, toast } from '../App'

export function LiveLetterModal({ onClose }: { onClose: () => void }) {
  const [raw, setRaw] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [pwd, setPwd] = useState('')
  const [letter, setLetter] = useState<LiveLetterPayload | null>(null)
  const [err, setErr] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setErr(''); setLetter(null); setLocked(false); setRaw(null)
    const r = await readLiveLetterFromFile(file)
    if (!r.raw) { setErr(r.error || '未能读取活信'); return }
    setRaw(r.raw)
    const opened = await openLiveLetter(r.raw)
    if (opened.status === 'locked') { setLocked(true); return }
    if (opened.status === 'error') { setErr(opened.error); return }
    setLetter(opened.letter)
    if (opened.letter.melody?.length) sfx.playMelody(opened.letter.melody)
  }

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!raw || !pwd.trim()) return
    setErr('')
    const opened = await openLiveLetter(raw, pwd)
    if (opened.status === 'ok') {
      setLocked(false); setLetter(opened.letter)
      if (opened.letter.melody?.length) sfx.playMelody(opened.letter.melody)
    } else if (opened.status === 'error') {
      setErr(opened.error)
    }
  }

  const dropToSandbox = () => {
    if (!letter) return
    try {
      const saved = localStorage.getItem('fanji.play')
      const w = saved ? World.restore(JSON.parse(saved)) : World.fresh(77)
      const e = w.spawn(compose(letter.phrase), 600 + Math.random() * 600, undefined, { fold: 0 })
      e.note = { id: 'live:' + Date.now(), author: letter.author, mine: false }
      localStorage.setItem('fanji.play', JSON.stringify(w.serialize()))
    } catch {}
    toast(`「${letter.phrase}」已从明信片飞进试纸台`)
    onClose()
    go('/play')
  }

  return createPortal(
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal" style={{ width: 'min(520px, 100%)' }} role="dialog" aria-modal="true" aria-label="读明信片活信">
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <h3 style={{ marginBottom: '.3rem' }}>一图藏一信 · 复活明信片</h3>
        <p className="faint" style={{ marginTop: 0, fontSize: '.88rem' }}>
          把凡几导出的 PNG 原图明信片拖进来，画里藏着的折纸、手绘与八音盒旋律会当场活过来。
        </p>

        {!letter && !locked && (
          <div
            onDragOver={e => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => { e.preventDefault(); setDragOver(false); void handleFile(e.dataTransfer.files?.[0]) }}
            onClick={() => fileRef.current?.click()}
            style={{
              border: `1.5px dashed ${dragOver ? 'var(--zhu)' : 'var(--line)'}`,
              borderRadius: 10, padding: '2rem 1rem', textAlign: 'center', cursor: 'pointer',
              background: dragOver ? 'rgba(200,85,61,.06)' : 'rgba(244,239,230,.55)',
            }}
          >
            <div style={{ fontSize: '1.6rem', marginBottom: '.4rem' }}>🖼</div>
            <div><b>点击选择或拖入凡几明信片（PNG 原图）</b></div>
            <div className="faint" style={{ fontSize: '.8rem', marginTop: '.3rem' }}>端到端加密隐写于 PNG 元数据块，无需上传服务器</div>
            <input ref={fileRef} type="file" accept="image/png,.png" hidden onChange={e => { void handleFile(e.target.files?.[0]); e.target.value = '' }} />
          </div>
        )}

        {locked && (
          <form className="auth-form" onSubmit={unlock}>
            <div className="hint" style={{ marginTop: 0 }}>这张明信片里的活信加了端到端加密口令，请输入口令解锁：</div>
            <input className="input" type="password" value={pwd} onChange={e => setPwd(e.target.value)} placeholder="输入口令" autoFocus />
            <div className="row" style={{ justifyContent: 'flex-end', gap: '.5rem' }}>
              <button type="button" className="btn ghost sm" onClick={() => { setLocked(false); setRaw(null); setPwd('') }}>换一张图</button>
              <button type="submit" className="btn zhu sm">拆开活信</button>
            </div>
          </form>
        )}

        {letter && (
          <div className="fadeup">
            <div className="row" style={{ gap: '1rem', alignItems: 'center', marginBottom: '.6rem' }}>
              <FoldCanvas phrase={letter.phrase} paper={letter.paper} mode="fold" style={{ width: 120, height: 120, flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '1.05rem' }}>折成了「{letter.phrase}」</div>
                <div className="faint" style={{ fontSize: '.82rem', marginTop: '.2rem' }}>
                  来自 {letter.author} · {new Date(letter.created).toLocaleDateString('zh-CN')}
                </div>
                {letter.melody && letter.melody.length > 0 && (
                  <button type="button" className="btn ghost sm" style={{ marginTop: '.4rem' }} onClick={() => sfx.playMelody(letter.melody!)}>
                    ♪ 再听一遍八音盒旋律
                  </button>
                )}
              </div>
            </div>
            {letter.drawing && <div style={{ marginBottom: '.6rem' }}><DrawingView drawing={letter.drawing} /></div>}
            <div className="paper" style={{ padding: '.75rem .9rem', whiteSpace: 'pre-wrap', lineHeight: 1.75 }}>
              {letter.text || '（一张画，没写字）'}
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', gap: '.5rem', marginTop: '.85rem', flexWrap: 'wrap' }}>
              <button type="button" className="btn ghost sm" onClick={() => { setLetter(null); setRaw(null) }}>再读一张</button>
              <button type="button" className="btn zhu" onClick={dropToSandbox}>让它飞进试纸台 →</button>
            </div>
          </div>
        )}

        {err && <div className="err" role="alert" style={{ marginTop: '.6rem' }}>{err}</div>}
      </div>
    </div>,
    document.body,
  )
}
