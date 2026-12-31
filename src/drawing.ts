// 凡几 · 手绘纸笺：归一化笔画数据
// 坐标一律 0..1000（各自按纸面宽/高归一），只存数字，不存任何 SVG / HTML 字符串，
// 这样收到的画只能按白名单重新画出来，不会被塞进脚本或外链。
export const N = 1000
/** 画纸固定比例（宽 / 高） */
export const PAD_AR = 4 / 3

export const MAX_STROKES = 320
export const MAX_STROKE_PTS = 360
export const MAX_PTS = 6000
/** 单张画序列化后的字符上限（约合传输上限的一小份） */
export const MAX_DRAW_CHARS = 28000

/** 只认这几种墨色，别的一律丢掉 */
export const DRAW_COLORS = ['#2b2a28', '#c8553d', '#3e6b6e', '#e0a93b', '#7a9a6b', '#8a5a3a', '#e8b4b8', '#6b655b'] as const

export type DrawTool = 'pen' | 'eraser'
export interface DrawStroke {
  /** 墨色（白名单 hex） */
  c: string
  /** 归一化粗细（viewBox 单位） */
  w: number
  /** 扁平点列 [x,y,x,y…] */
  p: number[]
  /** 可选压感，和点数一一对应，0..1 */
  pr?: number[]
}
export interface Drawing { v: 1; ar: number; s: DrawStroke[] }

export const blankDrawing = (): Drawing => ({ v: 1, ar: PAD_AR, s: [] })

export const isEmptyDrawing = (d?: Drawing | null) => !d || !Array.isArray(d.s) || d.s.length === 0

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const r1 = (v: number) => Math.round(v * 10) / 10

/**
 * 白名单清洗：只保留结构完全合法的笔画。
 * 收到的数据无论长什么样，都不可能变成任意 SVG / HTML。
 */
export function cleanDrawing(raw: unknown): Drawing | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (o.v !== 1 || !Array.isArray(o.s)) return null
  const ar0 = Number(o.ar)
  const ar = Number.isFinite(ar0) ? Math.round(clamp(ar0, 0.4, 2.5) * 1000) / 1000 : PAD_AR
  const out: DrawStroke[] = []
  let total = 0
  for (const item of o.s.slice(0, MAX_STROKES)) {
    if (!item || typeof item !== 'object') continue
    const st = item as Record<string, unknown>
    const c = typeof st.c === 'string' ? st.c.toLowerCase() : ''
    if (!(DRAW_COLORS as readonly string[]).includes(c)) continue
    const w = finite(st.w) ? r1(clamp(st.w, 2, 40)) : 9
    const src = Array.isArray(st.p) ? st.p : []
    const pts: number[] = []
    for (let i = 0; i + 1 < src.length && pts.length < MAX_STROKE_PTS * 2; i += 2) {
      const x = src[i], y = src[i + 1]
      if (!finite(x) || !finite(y)) continue
      pts.push(Math.round(clamp(x, 0, N)), Math.round(clamp(y, 0, N)))
    }
    if (pts.length < 2) continue
    total += pts.length / 2
    if (total > MAX_PTS) break
    const stroke: DrawStroke = { c, w, p: pts }
    if (Array.isArray(st.pr) && st.pr.length >= pts.length / 2) {
      const pr: number[] = []
      for (let i = 0; i < pts.length / 2; i++) {
        const v = st.pr[i]
        pr.push(finite(v) ? Math.round(clamp(v, 0, 1) * 100) / 100 : 0.5)
      }
      stroke.pr = pr
    }
    out.push(stroke)
  }
  if (!out.length) return null
  const d: Drawing = { v: 1, ar, s: out }
  // 再按序列化大小兜一次底，超了就丢掉最后几笔
  while (d.s.length > 1 && drawingChars(d) > MAX_DRAW_CHARS) d.s.pop()
  return d
}

export function cloneDrawing(d: Drawing): Drawing {
  return { v: 1, ar: d.ar, s: d.s.map(s => ({ c: s.c, w: s.w, p: [...s.p], pr: s.pr ? [...s.pr] : undefined })) }
}

/** 序列化大小（用于发出前的上限检查） */
export function drawingChars(d?: Drawing | null) {
  if (isEmptyDrawing(d)) return 0
  try { return JSON.stringify(d).length } catch { return MAX_DRAW_CHARS + 1 }
}

/** 平滑一点的手绘路径 */
export function strokeD(p: number[]): string {
  const n = p.length / 2
  if (n <= 0) return ''
  if (n === 1) return `M${p[0]} ${p[1]}l0.01 0`
  let d = `M${p[0]} ${p[1]}`
  for (let i = 1; i < n - 1; i++) {
    const mx = (p[i * 2] + p[(i + 1) * 2]) / 2
    const my = (p[i * 2 + 1] + p[(i + 1) * 2 + 1]) / 2
    d += `Q${p[i * 2]} ${p[i * 2 + 1]} ${mx} ${my}`
  }
  d += `L${p[(n - 1) * 2]} ${p[(n - 1) * 2 + 1]}`
  return d
}

/** 一条笔画拆成可绘制的 path：融合硬件压感与行笔速度，呈现起笔顿挫、收笔提锋与宣纸枯笔飞白 */
export function strokePaths(s: DrawStroke): { d: string; w: number; op: number }[] {
  const n = s.p.length / 2
  if (n <= 2) return [{ d: strokeD(s.p), w: s.w, op: 1 }]
  const hasPr = !!(s.pr && s.pr.length === n)
  const out: { d: string; w: number; op: number }[] = []
  const step = 3
  for (let i = 0; i < n - 1; i += step) {
    const j = Math.min(n - 1, i + step)
    const pts = s.p.slice(i * 2, (j + 1) * 2)
    // 计算该段平均采样间距（近似行笔速度：间距越大行笔越快，越容易出枯笔飞白）
    let distSum = 0
    for (let k = i; k < j; k++) {
      distSum += Math.hypot(s.p[(k + 1) * 2] - s.p[k * 2], s.p[(k + 1) * 2 + 1] - s.p[k * 2 + 1])
    }
    const speed = distSum / Math.max(1, j - i)
    const speedFactor = Math.max(0.56, Math.min(1.18, 1.16 - (speed - 4) * 0.014))
    // 起笔顿挫（首段微厚）与收笔提锋（末段略收尖）
    const taper = i === 0 ? 1.08 : j === n - 1 ? 0.78 : 1
    let prFactor = 1
    if (hasPr) {
      let sum = 0
      for (let k = i; k <= j; k++) sum += s.pr![k]
      prFactor = 0.62 + 0.78 * (sum / (j - i + 1))
    }
    const w = r1(Math.max(1.1, s.w * speedFactor * taper * prFactor))
    // 行笔极快时降低少许墨色不透明度，模拟宣纸枯笔飞白
    const op = speed > 22 ? Math.max(0.62, r1(1 - (speed - 22) * 0.012)) : 1
    out.push({ d: strokeD(pts), w, op })
  }
  return out.length ? out : [{ d: strokeD(s.p), w: s.w, op: 1 }]
}

const segDist = (x: number, y: number, x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1, dy = y2 - y1
  const len = dx * dx + dy * dy
  if (!len) return Math.hypot(x - x1, y - y1)
  let t = ((x - x1) * dx + (y - y1) * dy) / len
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))
}

/** 橡皮：擦掉整条笔画（简单路径删除） */
export function strokeHit(s: DrawStroke, x: number, y: number, r: number) {
  const n = s.p.length / 2
  const rr = r + s.w / 2
  if (n === 1) return Math.hypot(x - s.p[0], y - s.p[1]) <= rr
  for (let i = 1; i < n; i++) {
    if (segDist(x, y, s.p[(i - 1) * 2], s.p[(i - 1) * 2 + 1], s.p[i * 2], s.p[i * 2 + 1]) <= rr) return true
  }
  return false
}

/** 纯画没有字时，用来挑的几种折法 */
export const DRAWING_PHRASES = ['千纸鹤', '星星', '小船'] as const
