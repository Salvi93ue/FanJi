import { useEffect, useRef, useState } from 'react'
import { PAPER } from '../engine/compose'
import {
  DRAW_COLORS, MAX_DRAW_CHARS, MAX_PTS, MAX_STROKES, MAX_STROKE_PTS, N, PAD_AR,
  drawingChars, strokeHit, strokePaths, type DrawStroke, type Drawing,
} from '../drawing'

const WIDTHS: [number, string][] = [[4, '细'], [9, '中'], [18, '粗']]
type Tool = 'pen' | 'eraser'

/** 手绘纸笺：触摸 / 鼠标都能写写画画。坐标归一化，画布随纸面缩放。 */
export function DrawingPad({ value, onChange, paper, className }: {
  value?: Drawing | null
  onChange?: (d: Drawing) => void
  paper?: string
  className?: string
}) {
  const [strokes, setStrokes] = useState<DrawStroke[]>(() => value?.s ? value.s.map(s => ({ ...s, p: [...s.p], pr: s.pr ? [...s.pr] : undefined })) : [])
  const [undo, setUndo] = useState<DrawStroke[][]>([])
  const [redo, setRedo] = useState<DrawStroke[][]>([])
  const [stickers, setStickers] = useState<{ id: string; s: DrawStroke[] }[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('fanji.stickers') || '[]')
      return Array.isArray(raw) ? raw.filter(x => x && typeof x.id === 'string' && Array.isArray(x.s)) : []
    } catch { return [] }
  })
  const saveSticker = () => {
    if (!strokesRef.current.length) return
    const next = [{ id: 'st_' + Date.now().toString(36), s: strokesRef.current.map(st => ({ ...st, p: [...st.p], pr: st.pr ? [...st.pr] : undefined })) }, ...stickers].slice(0, 12)
    setStickers(next)
    try { localStorage.setItem('fanji.stickers', JSON.stringify(next)) } catch {}
  }
  const removeSticker = (id: string) => {
    const next = stickers.filter(x => x.id !== id)
    setStickers(next)
    try { localStorage.setItem('fanji.stickers', JSON.stringify(next)) } catch {}
  }
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState<string>(DRAW_COLORS[0])
  const [width, setWidth] = useState(9)
  const [live, setLive] = useState<DrawStroke | null>(null)
  const [warn, setWarn] = useState('')

  const wrap = useRef<HTMLDivElement>(null)
  const ptr = useRef<number | null>(null)
  const mode = useRef<Tool>('pen')
  const strokeRef = useRef<DrawStroke | null>(null)
  const eraseRef = useRef<{ snap: DrawStroke[]; any: boolean } | null>(null)
  const lastEmit = useRef<Drawing | null>(null)
  const strokesRef = useRef(strokes)
  const widthRef = useRef(width)
  strokesRef.current = strokes
  widthRef.current = width

  // 外部换了草稿（或折完后清空）时同步进来；自己发出去的那份不重复覆盖
  useEffect(() => {
    if (!value) {
      setStrokes(s => (s.length ? [] : s))
      setUndo(u => (u.length ? [] : u))
      setRedo(r => (r.length ? [] : r))
      return
    }
    if (value === lastEmit.current) return
    const next = value.s.map(s => ({ ...s, p: [...s.p], pr: s.pr ? [...s.pr] : undefined }))
    setStrokes(next); setUndo([]); setRedo([]); setLive(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const pp = PAPER[paper ?? 'plain'] ?? PAPER.plain
  const totalPts = (ss: DrawStroke[]) => ss.reduce((a, s) => a + s.p.length / 2, 0)

  const emit = (next: DrawStroke[]) => {
    const d: Drawing = { v: 1, ar: PAD_AR, s: next }
    lastEmit.current = d
    onChange?.(d)
  }
  const apply = (next: DrawStroke[], snapshot?: DrawStroke[]) => {
    if (drawingChars({ v: 1, ar: PAD_AR, s: next }) > MAX_DRAW_CHARS) {
      setWarn('这张纸快画满了，先擦掉一些')
      return false
    }
    const snap = snapshot ?? strokesRef.current
    setUndo(u => [...u.slice(-29), snap])
    setRedo([])
    strokesRef.current = next
    setStrokes(next)
    emit(next)
    setWarn('')
    return true
  }

  const point = (e: React.PointerEvent) => {
    const r = wrap.current!.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(N, ((e.clientX - r.left) / Math.max(1, r.width)) * N)),
      y: Math.max(0, Math.min(N, ((e.clientY - r.top) / Math.max(1, r.height)) * N)),
    }
  }
  const press = (e: React.PointerEvent) => e.pointerType === 'pen' ? Math.max(0.05, Math.min(1, e.pressure || 0.5)) : undefined

  const eraseAt = (x: number, y: number) => {
    const er = eraseRef.current
    if (!er) return
    const r = 16 + widthRef.current * 1.4
    const kept = strokesRef.current.filter(s => !strokeHit(s, x, y, r))
    if (kept.length === strokesRef.current.length) return
    er.any = true
    strokesRef.current = kept
    setStrokes(kept)
    emit(kept)
  }

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    if (ptr.current !== null) return
    e.currentTarget.setPointerCapture(e.pointerId)
    ptr.current = e.pointerId
    mode.current = tool
    const p = point(e)
    if (tool === 'eraser') {
      eraseRef.current = { snap: strokesRef.current, any: false }
      eraseAt(p.x, p.y)
      return
    }
    if (strokesRef.current.length >= MAX_STROKES || totalPts(strokesRef.current) >= MAX_PTS) return
    const pr = press(e)
    strokeRef.current = { c: color, w: width, p: [Math.round(p.x), Math.round(p.y)], pr: pr != null ? [pr] : undefined }
    setLive({ ...strokeRef.current, p: [...strokeRef.current.p], pr: strokeRef.current.pr ? [...strokeRef.current.pr] : undefined })
  }

  const move = (e: React.PointerEvent) => {
    if (ptr.current !== e.pointerId) return
    e.preventDefault()
    e.stopPropagation()
    const p = point(e)
    if (mode.current === 'eraser') { eraseAt(p.x, p.y); return }
    const s = strokeRef.current
    if (!s) return
    const n = s.p.length / 2
    if (n >= MAX_STROKE_PTS) return
    if (totalPts(strokesRef.current) + n + 1 > MAX_PTS) return
    const lx = s.p[(n - 1) * 2], ly = s.p[(n - 1) * 2 + 1]
    if (Math.hypot(p.x - lx, p.y - ly) < 1.6 + widthRef.current * 0.25) return
    s.p.push(Math.round(p.x), Math.round(p.y))
    const pr = press(e)
    if (s.pr) s.pr.push(pr ?? 0.5)
    setLive({ ...s, p: [...s.p], pr: s.pr ? [...s.pr] : undefined })
  }

  const up = (e: React.PointerEvent) => {
    if (ptr.current !== e.pointerId) return
    ptr.current = null
    e.stopPropagation()
    if (mode.current === 'eraser') {
      const er = eraseRef.current
      eraseRef.current = null
      if (er?.any) {
        setUndo(u => [...u.slice(-29), er.snap])
        setRedo([])
        emit(strokesRef.current)
      }
      return
    }
    const s = strokeRef.current
    strokeRef.current = null
    setLive(null)
    if (!s) return
    if (s.p.length < 2) {
      if (s.p.length === 1) s.p.push(s.p[0] + 0.01, s.p[1] + 0.01)
      else return
    }
    apply([...strokesRef.current, s])
  }

  const doUndo = () => {
    if (!undo.length) return
    const prev = undo[undo.length - 1]
    const current = strokesRef.current
    setRedo(r => [current, ...r].slice(0, 30))
    setUndo(u => u.slice(0, -1))
    strokesRef.current = prev
    setStrokes(prev)
    emit(prev)
  }
  const doRedo = () => {
    if (!redo.length) return
    const next = redo[0]
    const current = strokesRef.current
    setUndo(u => [...u.slice(-29), current])
    setRedo(r => r.slice(1))
    strokesRef.current = next
    setStrokes(next)
    emit(next)
  }
  const clearAll = () => {
    if (!strokesRef.current.length) return
    if (!confirm('把这张纸上的画都擦掉？')) return
    apply([])
  }

  const penFull = strokes.length >= MAX_STROKES || totalPts(strokes) >= MAX_PTS

  return (
    <div className={'dj-flow' + (className ? ' ' + className : '')}>
      <div className="dj-tools">
        <button type="button" className={'dj-btn' + (tool === 'pen' ? ' on' : '')} onClick={() => setTool('pen')} aria-label="用笔" title="用笔">笔</button>
        <button type="button" className={'dj-btn' + (tool === 'eraser' ? ' on' : '')} onClick={() => setTool('eraser')} aria-label="用橡皮" title="用橡皮擦掉整条笔迹">擦</button>
        <span className="dj-sep" />
        <div className="dj-colors">
          {DRAW_COLORS.map(c => (
            <button type="button" key={c} className={'dj-color' + (color === c ? ' on' : '')} onClick={() => { setColor(c); setTool('pen') }} aria-label={'墨色 ' + c} title={'墨色 ' + c}>
              <i style={{ background: c }} />
            </button>
          ))}
        </div>
        <span className="dj-sep" />
        {WIDTHS.map(([w, n]) => (
          <button type="button" key={w} className={'dj-btn' + (width === w ? ' on' : '')} onClick={() => setWidth(w)} aria-label={'笔画' + n}>{n}</button>
        ))}
        <button type="button" className="dj-btn" onClick={doUndo} disabled={!undo.length} aria-label="撤销">撤销</button>
        <button type="button" className="dj-btn" onClick={doRedo} disabled={!redo.length} aria-label="重做">重做</button>
        <button type="button" className="dj-btn" onClick={saveSticker} disabled={!strokes.length} title="把当前手绘存成个人贴纸，下次写信一键复用">存贴纸</button>
        <button type="button" className="dj-btn" onClick={clearAll} disabled={!strokes.length} aria-label="清空画布">清空</button>
      </div>
      {stickers.length > 0 && (
        <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="faint" style={{ fontSize: '.76rem' }}>我的贴纸：</span>
          {stickers.map(st => (
            <span key={st.id} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <button
                type="button"
                className="dj-btn"
                style={{ padding: 2, width: 42, height: 32 }}
                title="点此把贴纸盖到画布上"
                onClick={() => apply(st.s.map(x => ({ ...x, p: [...x.p], pr: x.pr ? [...x.pr] : undefined })))}
              >
                <svg viewBox={`0 0 ${N} ${N}`} preserveAspectRatio="none" style={{ width: '100%', height: '100%', display: 'block' }}>
                  {st.s.map((s, i) => strokePaths(s).map((p, j) => (
                    <path key={i + '-' + j} d={p.d} stroke={s.c} strokeWidth={p.w * 1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  )))}
                </svg>
              </button>
              <button type="button" className="btn ghost sm" style={{ padding: '0 4px', fontSize: '.7rem', minHeight: 'auto' }} aria-label="删除贴纸" onClick={() => removeSticker(st.id)}>×</button>
            </span>
          ))}
        </div>
      )}
      <div
        ref={wrap}
        className="dj-pad"
        style={{
          position: 'relative', width: '100%', aspectRatio: '4 / 3', touchAction: 'none',
          background: `hsl(${pp.h} ${Math.min(pp.s, 32)}% ${Math.max(90, pp.l)}%)`,
          backgroundImage: 'repeating-linear-gradient(transparent 0 calc(2rem - 1px), rgba(62, 107, 110, .1) calc(2rem - 1px) 2rem)',
        }}
      >
        <svg
          className="dj-svg"
          viewBox={`0 0 ${N} ${N}`}
          preserveAspectRatio="none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={up}
          style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none', cursor: tool === 'eraser' ? 'cell' : 'crosshair' }}
        >
          {strokes.map((s, i) => strokePaths(s).map((p, j) => (
            <path key={i + '-' + j} d={p.d} stroke={s.c} strokeWidth={p.w} strokeOpacity={p.op} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          )))}
          {live && strokePaths(live).map((p, j) => (
            <path key={'live-' + j} d={p.d} stroke={live.c} strokeWidth={p.w} strokeOpacity={p.op * 0.9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          ))}
        </svg>
        {!strokes.length && !live && <div className="hint">在这里写字，或者随手画点什么</div>}
        {penFull && <div className="dj-full">笔画太多啦，先擦掉一些</div>}
        {warn && !penFull && <div className="dj-full">{warn}</div>}
      </div>
      <div className="faint dj-hint">
        {strokes.length ? `${strokes.length} 笔 · ${Math.round(totalPts(strokes))} 个点` : '只画不写，也算一张纸笺'}
        <span> · 画布内不滚动，画布外照常翻页</span>
      </div>
    </div>
  )
}
