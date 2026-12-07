import { useEffect, useRef } from 'react'
import type { Concept } from '../engine/types'
import { drawFold } from '../engine/render'
import { compose, PAPER } from '../engine/compose'

/** 一只折物的小画布。mode: idle 待着 / fold 折出来 / unfold 拆开 / loop 反复折 */
export function FoldCanvas({ concept, phrase, mode = 'idle', paper = 'plain', className, style, onDone, size = 1, wet = 0 }: {
  concept?: Concept; phrase?: string; mode?: 'idle' | 'fold' | 'unfold' | 'loop'; paper?: string; className?: string; style?: React.CSSProperties; onDone?: () => void; size?: number; wet?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone); done.current = onDone
  const c = concept ?? compose(phrase || '千纸鹤')
  const key = c.key + c.body + c.look.h + mode + paper
  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!
    let raf = 0, t0 = performance.now(), fired = false
    const pp = PAPER[paper] ?? PAPER.plain
    const draw = (now: number) => {
      const r = cv.getBoundingClientRect()
      const dpr = Math.min(2, devicePixelRatio || 1)
      if (cv.width !== Math.round(r.width * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, r.width, r.height)
      const el = (now - t0) / 1000
      let fold = 1
      if (mode === 'fold') fold = Math.min(1, el / 1.8)
      if (mode === 'unfold') fold = Math.max(0, 1 - el / 1.4)
      if (mode === 'loop') { const k = (el % 5.2) / 5.2; fold = k < 0.45 ? k / 0.45 : k < 0.85 ? 1 : 1 - (k - 0.85) / 0.15 }
      if ((mode === 'fold' && fold >= 1 || mode === 'unfold' && fold <= 0) && !fired) { fired = true; done.current?.() }
      const sky = ['cloud', 'sun', 'moon', 'planet', 'rainbow', 'star5'].includes(c.body)
      const sc = Math.min(r.width, r.height) / 112 * size * (c.body === 'rainbow' ? 0.75 : 1)
      const cyOff = c.body === 'sun' || c.body === 'moon' || c.body === 'planet' ? r.height * 0.5 : r.height * (sky ? 0.66 : 0.8)
      drawFold(ctx, c.body, c.look, r.width / 2, cyOff, { t: el, fold, scale: sc, paper: [pp.h, pp.s, pp.l], moving: mode === 'idle' && c.move !== 'static', flying: c.move === 'fly', ghost: c.look.ghost, glow: c.tags.includes('glow') ? 0.6 : 0, wet, shadow: !sky, spin: 0.6 })
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [key, size, wet])
  return <canvas ref={ref} className={className} style={style} />
}
