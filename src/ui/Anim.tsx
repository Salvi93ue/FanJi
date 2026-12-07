import { useEffect, useRef } from 'react'
import { createDrawable, animate, stagger } from 'animejs'

/** 纸匣封装动画：折物落进匣子 → 盖盖 → 红绳描出来 → 落印 */
export function BoxSeal({ count, onDone }: { count: number; onDone?: () => void }) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const svg = ref.current!
    const items = svg.querySelectorAll('.fall')
    animate(items, { translateY: [-160, 0], opacity: [0, 1], rotate: () => [Math.random() * 80 - 40, 0], delay: stagger(140), duration: 700, ease: 'outBounce' })
    const t1 = 300 + Math.min(count, 6) * 140 + 400
    animate(svg.querySelector('.lid')!, { translateY: [-120, 0], opacity: [0, 1], duration: 650, delay: t1, ease: 'outBack' })
    const rope = createDrawable(svg.querySelectorAll('.rope'))
    animate(rope, { draw: ['0 0', '0 1'], duration: 1100, delay: t1 + 550, ease: 'inOutQuad' })
    animate(svg.querySelector('.stamp')!, { scale: [2.4, 1], opacity: [0, 1], rotate: [-30, -8], duration: 500, delay: t1 + 1600, ease: 'outBack', onComplete: () => onDone?.() })
  }, [])
  const n = Math.min(count, 6)
  return (
    <svg ref={ref} viewBox="0 0 300 200" className="boxart">
      <ellipse cx="150" cy="184" rx="96" ry="8" fill="rgba(60,40,20,.12)" />
      {Array.from({ length: n }, (_, i) => (
        <g className="fall" key={i} style={{ transformOrigin: 'center' }}>
          <polygon points={`${100 + i * 20},${140 - (i % 2) * 8} ${112 + i * 20},${118 - (i % 3) * 6} ${124 + i * 20},${140 - (i % 2) * 8}`} fill={['#E8B4B8', '#E0A93B', '#7A9A6B', '#3E6B6E', '#C8553D', '#d9cbb3'][i]} />
        </g>
      ))}
      <path d="M62 120 L238 120 L230 182 L70 182 Z" fill="#d8c6a6" />
      <path d="M150 120 L238 120 L230 182 L150 182 Z" fill="#c9b591" />
      <g className="lid" style={{ opacity: 0 }}>
        <path d="M54 104 L246 104 L246 124 L54 124 Z" fill="#e6d7bb" />
        <path d="M150 104 L246 104 L246 124 L150 124 Z" fill="#d5c3a1" />
      </g>
      <path className="rope" d="M150 104 L150 182" stroke="#C8553D" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path className="rope" d="M62 140 Q150 150 238 140" stroke="#C8553D" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path className="rope" d="M150 104 C120 78 116 108 150 104 C184 78 188 108 150 104 M150 104 L136 126 M150 104 L166 128" stroke="#C8553D" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <g className="stamp" style={{ opacity: 0, transformOrigin: '206px 158px' }}>
        <rect x="190" y="142" width="32" height="32" fill="#C8553D" rx="2" />
        <text x="206" y="164" fontSize="15" fill="#FBF3EA" textAnchor="middle" fontFamily="serif">凡几</text>
      </g>
    </svg>
  )
}

/** 二维码 */
import qrcode from 'qrcode-generator'
export function QR({ text }: { text: string }) {
  const q = qrcode(0, 'M'); q.addData(text); q.make()
  return <div className="qr" dangerouslySetInnerHTML={{ __html: q.createSvgTag({ scalable: true, margin: 0 }) }} />
}

/** 逐字浮现 */
export function Reveal({ text, delay = 0, className }: { text: string; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current!
    const spans = el.querySelectorAll('span')
    animate(spans, { opacity: [0, 1], translateY: [8, 0], filter: ['blur(4px)', 'blur(0px)'], delay: stagger(Math.max(12, Math.min(60, 2400 / spans.length)), { start: delay }), duration: 500, ease: 'outQuad' })
  }, [text])
  return <div ref={ref} className={className}>{[...text].map((ch, i) => <span key={i} style={{ opacity: 0, display: ch === '\n' ? 'block' : 'inline-block', whiteSpace: 'pre' }}>{ch === '\n' ? '' : ch}</span>)}</div>
}
