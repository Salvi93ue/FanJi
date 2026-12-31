// 凡几 · AI 参数化折纸多边形几何消毒器
// 校验 AI 输出的折面顶点数、配色角色与面积，并自动归一化到脚底 y=0、居中对齐的纸艺坐标系。
import type { Poly, Role } from './shapes'

const VALID_ROLES = new Set<Role>([
  'm', 'a', 'd', 'l', 'w', 'k', 'o', 'y', 'r', 'g', 'b', 'sky', 'pink', 'gray', 'glow',
])
const VALID_PARTS = new Set<NonNullable<Poly['part']>>([
  'wing', 'tail', 'leg', 'leg2', 'head', 'spin', 'flame', 'eye', 'canopy',
])

function polyArea(pts: number[]): number {
  let sum = 0
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    const x1 = pts[i * 2], y1 = pts[i * 2 + 1]
    const x2 = pts[((i + 1) % n) * 2], y2 = pts[((i + 1) % n) * 2 + 1]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) * 0.5
}

export function sanitizeCustomPolys(raw: unknown): Poly[] | null {
  if (!Array.isArray(raw) || raw.length < 2) return null
  const cleaned: Poly[] = []
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity

  for (const item of raw.slice(0, 14)) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const role: Role = typeof rec.role === 'string' && VALID_ROLES.has(rec.role as Role) ? (rec.role as Role) : 'm'
    if (!Array.isArray(rec.pts)) continue
    const rawPts = rec.pts.slice(0, 16).map(Number)
    if (rawPts.length < 6 || rawPts.length % 2 !== 0 || rawPts.some(v => !Number.isFinite(v))) continue
    const pts = rawPts.map(v => Math.max(-120, Math.min(120, v)))
    if (polyArea(pts) < 6) continue
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i])
      y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1])
    }
    const part = typeof rec.part === 'string' && VALID_PARTS.has(rec.part as NonNullable<Poly['part']>)
      ? (rec.part as NonNullable<Poly['part']>)
      : undefined
    cleaned.push({ role, pts, part, flat: rec.flat === true })
  }

  if (cleaned.length < 2 || !Number.isFinite(x0)) return null
  const w = Math.max(10, x1 - x0)
  const h = Math.max(10, y1 - y0)
  const cx = (x0 + x1) * 0.5
  // 归一化到标准折纸尺寸（宽/高不超过 76px，脚底贴齐 y=0）
  const scale = Math.min(76 / w, 78 / h, 1.8)
  return cleaned.map(poly => {
    const pts: number[] = []
    for (let i = 0; i < poly.pts.length; i += 2) {
      const nx = Math.round((poly.pts[i] - cx) * scale * 10) / 10
      const ny = Math.round((poly.pts[i + 1] - y1) * scale * 10) / 10
      pts.push(nx, ny)
    }
    return { ...poly, pts }
  })
}
