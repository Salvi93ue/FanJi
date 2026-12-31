// 凡几 · 宣纸金箔刮刮暗签（Canvas destination-out 真实刮开交互）
import { useEffect, useRef, useState } from 'react'
import { sfx } from '../sfx'

export function ScratchFoil({ text }: { text: string }) {
  const cvRef = useRef<HTMLCanvasElement>(null)
  const [revealed, setRevealed] = useState(false)
  const drawing = useRef(false)
  const strokes = useRef(0)

  useEffect(() => {
    if (revealed) return
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const W = 420, H = 96
    cv.width = W; cv.height = H
    // 暖金箔渐变底
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#d9b566')
    g.addColorStop(0.45, '#e8cd84')
    g.addColorStop(0.75, '#cca24c')
    g.addColorStop(1, '#dfc072')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // 细腻洒金粒子肌理
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,248,220,0.45)' : 'rgba(130,90,26,0.22)'
      ctx.fillRect(Math.random() * W, Math.random() * H, 1.8, 1.8)
    }
    ctx.fillStyle = 'rgba(92,62,18,0.72)'
    ctx.font = '500 15px "LXGW WenKai Screen", serif'
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('✦ 轻轻刮开金箔，看藏起来的悄悄话', W / 2, H / 2)
  }, [revealed])

  const scratch = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cv = cvRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const rect = cv.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * cv.width
    const y = ((e.clientY - rect.top) / rect.height) * cv.height
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill()
    strokes.current++
    if (strokes.current > 24) {
      setRevealed(true)
      sfx.chime()
    }
  }

  return (
    <div className="scratch-wrap">
      <div className="scratch-secret">
        <span className="scratch-tag">金箔暗签</span>
        <div className="scratch-text">{text}</div>
      </div>
      {!revealed && (
        <>
          <canvas
            ref={cvRef}
            className="scratch-canvas"
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; scratch(e) }}
            onPointerMove={e => { if (drawing.current) scratch(e) }}
            onPointerUp={() => { drawing.current = false }}
            onPointerCancel={() => { drawing.current = false }}
          />
          <button type="button" className="scratch-skip" onClick={() => { setRevealed(true); sfx.chime() }}>直接揭开</button>
        </>
      )}
    </div>
  )
}
