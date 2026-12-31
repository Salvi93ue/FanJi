import { useEffect, useMemo, useState } from 'react'
import { N, PAD_AR, cleanDrawing, isEmptyDrawing, strokePaths } from '../drawing'

/** 看一张手绘纸笺：按存下来的笔画重画，可以“重播笔迹”。 */
export function DrawingView({ drawing, className, replayable = true, animate = false, placeholder }: {
  drawing?: Parameters<typeof cleanDrawing>[0]
  className?: string
  replayable?: boolean
  animate?: boolean
  placeholder?: string
}) {
  const d = useMemo(() => cleanDrawing(drawing), [drawing])
  const [play, setPlay] = useState(animate ? 1 : 0)

  useEffect(() => { if (!animate) setPlay(0) }, [drawing, animate])

  const groups = useMemo(() => d ? d.s.map(s => ({ c: s.c, paths: strokePaths(s) })) : [], [d])

  if (!d || isEmptyDrawing(d)) {
    if (!placeholder) return null
    return <div className={'dj-view dj-empty ' + (className ?? '')} style={{ aspectRatio: String((d && d.ar) || PAD_AR) }}><span>{placeholder}</span></div>
  }

  return (
    <div className={'dj-view ' + (className ?? '')} style={{ position: 'relative', overflow: 'hidden', aspectRatio: String(d.ar || PAD_AR) }}>
      <svg
        key={play}
        className={'dj-svg' + (play ? ' play' : '')}
        viewBox={`0 0 ${N} ${N}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="手绘的纸笺"
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        {groups.map((g, i) => (
          <g key={i}>
            {g.paths.map((p, j) => (
              <path
                key={j}
                d={p.d}
                stroke={g.c}
                strokeWidth={p.w}
                strokeOpacity={p.op}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={1}
                style={{ animationDelay: `${Math.min(1.4, i * 0.09 + j * 0.02)}s` }}
              />
            ))}
          </g>
        ))}
      </svg>
      {replayable && (
        <button type="button" className="dj-replay" onClick={() => setPlay(p => p + 1)} aria-label="重播笔迹" title="重播笔迹">
          重播笔迹
        </button>
      )}
    </div>
  )
}
