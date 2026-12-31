// 凡几 v5 · 东方式手工纸艺渲染：折物（折叠动画、戳一戳回弹、专属纸艺叠片）+ 五境分层剪纸纸庭
import type { Look } from './types'
import { shapeOf, type Poly, type Role } from './shapes'
import type { World, Ent, Particle } from './world'
import { WORLD_W, has, isLamp, isLitLight, isLitHeat, areBonded } from './world'
import { strokePaths, N as DRAW_N, type Drawing } from '../drawing'

type HSL = [number, number, number]
interface Tri { p: number[]; role: Role; dl: number; part?: Poly['part']; pivot?: [number, number]; flat: boolean; cx: number; cy: number; order: number; axis: number }
interface Shape { tris: Tri[]; x0: number; y0: number; x1: number; y1: number }

const LX = -0.55, LY = -0.83
const cache = new Map<string, Shape>()

export function buildShape(body: string, look: Look, stage = 0, open = false): Shape {
  const customTag = look.customPolys && look.customPolys.length >= 2 ? (look.customId || `cp_${look.customPolys.length}_${look.customPolys[0].pts[0]}`) : ''
  const key = `${body}|${look.ear}|${look.tail}|${look.snout}|${look.pattern}|${look.neck}|${Math.round(stage * 2)}|${open}|${customTag}`
  const hit = cache.get(key); if (hit) return hit
  const polys: Poly[] = look.customPolys && look.customPolys.length >= 2 ? look.customPolys : shapeOf(body, look, stage, open)
  const tris: Tri[] = []
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  let k = 0
  for (const poly of polys) {
    const n = poly.pts.length / 2
    for (let i = 0; i < n; i++) { const x = poly.pts[i * 2], y = poly.pts[i * 2 + 1]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
    if (poly.flat || n < 3) { const cx = avg(poly.pts, 0), cy = avg(poly.pts, 1); tris.push({ p: poly.pts, role: poly.role, dl: 0, part: poly.part, pivot: poly.pivot, flat: true, cx, cy, order: k++, axis: (k * 2.39) % Math.PI }); continue }
    const cx = avg(poly.pts, 0), cy = avg(poly.pts, 1)
    for (let i = 0; i < n; i++) {
      const ax = poly.pts[i * 2], ay = poly.pts[i * 2 + 1]
      const bx = poly.pts[((i + 1) % n) * 2], by = poly.pts[((i + 1) % n) * 2 + 1]
      let mx = (ax + bx) / 2 - cx, my = (ay + by) / 2 - cy
      const len = Math.hypot(mx, my) || 1; mx /= len; my /= len
      const dl = (mx * LX + my * LY) * 9 + (((k * 7919) % 7) - 3) * 0.8
      tris.push({ p: [cx, cy, ax, ay, bx, by], role: poly.role, dl, part: poly.part, pivot: poly.pivot, flat: false, cx: (cx + ax + bx) / 3, cy: (cy + ay + by) / 3, order: k++, axis: (k * 2.39) % Math.PI })
    }
  }
  const s: Shape = { tris, x0, y0, x1, y1 }
  cache.set(key, s)
  return s
}
const avg = (p: number[], o: number) => { let s = 0; for (let i = o; i < p.length; i += 2) s += p[i]; return s / (p.length / 2) }

export function roleColor(role: Role, look: Look): HSL {
  const { h, s, l } = look
  switch (role) {
    case 'm': return [h, s, l]
    case 'a': return look.ah !== undefined ? [look.ah, look.as ?? s, look.al ?? l] : [(h + 25) % 360, Math.min(90, s + 10), Math.max(25, l - 14)]
    case 'd': return [h, s, l * 0.76]
    case 'l': return [h, s * 0.9, Math.min(96, l + 11)]
    case 'w': return [40, 30, 96]
    case 'k': return [230, 15, 17]
    case 'o': return [26, 88, 56]
    case 'y': return [46, 92, 60]
    case 'r': return [356, 72, 54]
    case 'g': return [105, 42, 44]
    case 'b': return [24, 40, 34]
    case 'sky': return [198, 60, 70]
    case 'pink': return [345, 68, 80]
    case 'gray': return [220, 8, 60]
    case 'glow': return [46, 100, 72]
  }
}

export interface DrawOpts {
  t: number; fold?: number; face?: number; scale: number
  wet?: number; frozen?: number; scorch?: number; snowy?: number; tint?: number; glow?: number; ghost?: boolean; alpha?: number
  moving?: boolean; flying?: boolean; stage?: number; open?: boolean; paper?: HSL; shadow?: boolean; shadowSkew?: number; night?: number; lit?: boolean; spin?: number
  unlitLamp?: boolean; sx?: number; sy?: number; tilt?: number; gaze?: number
}

const mix = (a: HSL, b: HSL, k: number): HSL => [a[0] + (((b[0] - a[0] + 540) % 360) - 180) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const hsl = (c: HSL, a = 1) => `hsla(${c[0].toFixed(0)},${Math.max(0, Math.min(100, c[1])).toFixed(0)}%,${Math.max(0, Math.min(100, c[2])).toFixed(0)}%,${a})`
const ease = (x: number) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))

/** 画一只折物。x,y 为脚底中点（屏幕坐标） */
export function drawFold(ctx: CanvasRenderingContext2D, body: string, look: Look, x: number, y: number, o: DrawOpts) {
  const sh = buildShape(body, look, o.stage ?? 0, o.open ?? false)
  const fold = o.fold ?? 1
  const face = o.face ?? 1
  const t = o.t
  const sx = o.sx ?? 1
  const sy = o.sy ?? 1
  ctx.save()
  ctx.translate(x, y)
  if (o.tilt) ctx.rotate(o.tilt)
  ctx.scale(o.scale * face * sx, o.scale * sy)
  ctx.globalAlpha = (o.alpha ?? 1) * (o.ghost ? 0.55 : 1)
  const cx = (sh.x0 + sh.x1) / 2, cy = (sh.y0 + sh.y1) / 2
  const W = sh.x1 - sh.x0 || 1, H = sh.y1 - sh.y0 || 1
  const S = Math.max(W, H) * 1.02
  const paper = o.paper ?? [40, 30, 95]
  // 动态定向纸影（随昼夜太阳/月光角度倾斜拉长）
  if (o.shadow !== false && fold > 0.8) {
    const sk = o.shadowSkew ?? 0
    const len = 1 + Math.abs(sk) * 0.55
    ctx.fillStyle = `rgba(40,30,20,${0.14 - (o.night ?? 0) * 0.05})`
    ctx.beginPath()
    ctx.ellipse(sk * W * 0.24, 1.8, W * 0.42 * len, 3.2 + Math.abs(sk) * 1.1, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  if (o.glow && o.glow > 0.05 && !o.unlitLamp) {
    ctx.shadowColor = `rgba(255,214,120,${0.78 * o.glow})`
    ctx.shadowBlur = 18 * o.glow / Math.max(0.3, o.scale)
  }
  // 2.5D 折痕折叠动画：先铺开带山谷折痕的方形宣纸，再沿各折面铰链做透视翻转与朗伯受光
  const tA = clamp(fold / 0.22), tB = clamp((fold - 0.16) / 0.76)
  if (fold < 1) {
    const a = 1 - clamp((fold - 0.32) / 0.38)
    if (a > 0) {
      const sc = ease(tA)
      ctx.save()
      ctx.translate(cx, cy); ctx.rotate((1 - sc) * -0.45); ctx.scale(sc, sc)
      ctx.globalAlpha *= a
      // 宣纸微影 + 纸面底色
      ctx.fillStyle = 'rgba(55,38,20,0.10)'; ctx.fillRect(-S / 2 + 2.5, -S / 2 + 3.5, S, S)
      ctx.fillStyle = hsl(paper); ctx.strokeStyle = 'rgba(72,50,28,0.28)'; ctx.lineWidth = 0.9 / o.scale
      ctx.fillRect(-S / 2, -S / 2, S, S); ctx.strokeRect(-S / 2, -S / 2, S, S)
      // 山折线（对角实线，暖赭色）
      ctx.strokeStyle = 'rgba(181,73,58,0.28)'; ctx.lineWidth = 0.85 / o.scale
      ctx.beginPath(); ctx.moveTo(-S / 2, -S / 2); ctx.lineTo(S / 2, S / 2); ctx.moveTo(S / 2, -S / 2); ctx.lineTo(-S / 2, S / 2); ctx.stroke()
      // 谷折线（十字虚线，墨青色）
      ctx.strokeStyle = 'rgba(62,107,110,0.34)'; ctx.setLineDash([4 / o.scale, 3 / o.scale])
      ctx.beginPath(); ctx.moveTo(0, -S / 2); ctx.lineTo(0, S / 2); ctx.moveTo(-S / 2, 0); ctx.lineTo(S / 2, 0); ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }
  }
  const n = sh.tris.length
  const focal = Math.max(W, H, 40) * 2.6
  const wet = o.wet ?? 0, frozen = o.frozen ?? 0, scorch = o.scorch ?? 0, snowy = o.snowy ?? 0, tint = o.tint ?? 0
  const night = o.night ?? 0
  const walk = o.moving ? Math.sin(t * 10) : 0
  for (let i = 0; i < n; i++) {
    const tr = sh.tris[i]
    // 熄灭的蜡烛不画火苗，只留静谧烛芯
    if (o.unlitLamp && tr.part === 'flame') continue
    let pts = tr.p
    if (tr.part && fold >= 1) pts = animPart(tr, pts, t, walk, o)
    let back = false, foldShade = 0
    if (fold < 1) {
      const d = (tr.order / n) * 0.44
      const p = ease(clamp((tB - d) / 0.48))
      if (p <= 0) continue
      const theta = Math.PI * (1 - p)
      const cosT = Math.cos(theta), sinT = Math.sin(theta)
      const ux = Math.cos(tr.axis), uy = Math.sin(tr.axis)
      back = cosT < 0
      foldShade = sinT * 11 - (1 - Math.abs(cosT)) * 6
      const np: number[] = []
      for (let k = 0; k < pts.length; k += 2) {
        const fx = pts[k], fy = pts[k + 1]
        const sx0 = cx + (fx - cx) / W * S, sy0 = cy + (fy - cy) / H * S
        const bx = sx0 + (fx - sx0) * p, by = sy0 + (fy - sy0) * p
        const lx = bx - tr.cx, ly = by - tr.cy
        const along = lx * ux + ly * uy
        const perp = -lx * uy + ly * ux
        const perp3 = perp * cosT
        const z3 = perp * sinT
        const persp = focal / Math.max(focal * 0.48, focal - z3)
        np.push(tr.cx + (along * ux - perp3 * uy) * persp, tr.cy + (along * uy + perp3 * ux) * persp)
      }
      pts = np
    }
    let col = roleColor(tr.role, look)
    if (back) col = [paper[0], Math.max(8, paper[1] - 5), clamp(paper[2] - 4 + foldShade * 0.6, 74, 98)]
    else {
      if (look.rainbow || tint > 0) col = mix(col, [(col[0] + i * 37 + t * 40) % 360, 75, 66], look.rainbow ? 0.85 : tint * 0.8)
      if (look.gold) col = mix(col, [45, 85, 58 + (tr.dl > 0 ? 15 : 0)], 0.4)
      col = [col[0], col[1], col[2] + tr.dl + foldShade * 0.55]
      // 未点亮的灯笼/蜡烛：退成素雅宣纸原色，与点亮后的暖橘透光形成鲜明对照
      if (o.unlitLamp && (tr.role === 'm' || tr.role === 'l' || tr.role === 'glow')) {
        col = mix(col, [38, 16, 86], 0.58)
      }
      if (wet > 0) col = mix(col, [212, col[1] * 0.7, col[2] * 0.72], wet * 0.75)
      if (frozen > 0) col = mix(col, [198, 45, 88], frozen * 0.65)
      if (snowy > 0 && tr.dl > -2) col = mix(col, [210, 20, 97], snowy * 0.85)
      if (scorch > 0 && Math.hypot(tr.cx - cx, tr.cy - cy) > Math.min(W, H) * 0.28) col = mix(col, [28, 55, 30], scorch * 0.8)
      if (tr.role === 'glow' && o.lit && !o.unlitLamp) col = [44, 100, 74 + night * 10]
      else if (o.lit && !o.unlitLamp && body === 'lantern' && (tr.role === 'm' || tr.role === 'l')) {
        col = mix(col, [32, 94, 72], 0.32 + night * 0.28)
      } else if (night > 0) col = [col[0], col[1] * (1 - night * 0.25), col[2] * (1 - night * 0.18)]
    }
    ctx.fillStyle = hsl(col)
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1])
    for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1])
    ctx.closePath(); ctx.fill()
    if (!tr.flat && fold > 0.6) { ctx.strokeStyle = 'rgba(50,30,15,0.10)'; ctx.lineWidth = 0.5 / o.scale; ctx.stroke() }
    if (i === 0) ctx.shadowBlur = 0
  }
  // 折好那一刻：一道折痕高光扫过
  if (fold < 1 && fold > 0.82) {
    const k = (fold - 0.82) / 0.18
    const gx = sh.x0 + (W + 40) * k - 20
    const g = ctx.createLinearGradient(gx - 14, 0, gx + 14, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = g; ctx.fillRect(sh.x0 - 20, sh.y0 - 10, W + 40, H + 20)
    ctx.globalCompositeOperation = 'source-over'
  }
  ctx.restore()
}

function squash(p: number[], ang: number, k: number) {
  let cx = 0, cy = 0; const n = p.length / 2
  for (let i = 0; i < p.length; i += 2) { cx += p[i]; cy += p[i + 1] }
  cx /= n; cy /= n
  const c = Math.cos(ang), s = Math.sin(ang)
  const out: number[] = []
  for (let i = 0; i < p.length; i += 2) {
    const dx = p[i] - cx, dy = p[i + 1] - cy
    const u = dx * c + dy * s, v = (-dx * s + dy * c) * k
    out.push(cx + u * c - v * s, cy + u * s + v * c)
  }
  return out
}

function animPart(tr: Tri, p: number[], t: number, walk: number, o: DrawOpts) {
  const rot = (a: number, px: number, py: number) => { const c = Math.cos(a), s = Math.sin(a); const out: number[] = []; for (let i = 0; i < p.length; i += 2) { const dx = p[i] - px, dy = p[i + 1] - py; out.push(px + dx * c - dy * s, py + dx * s + dy * c) } return out }
  switch (tr.part) {
    case 'wing': { const pv = tr.pivot ?? [0, -20]; return rot(Math.sin(t * (o.flying ? 14 : 3)) * (o.flying ? 0.55 : 0.12), pv[0], pv[1]) }
    case 'tail': { const pv = tr.pivot ?? [-20, -20]; return rot(Math.sin(t * 5) * 0.22, pv[0], pv[1]) }
    case 'leg': return p.map((v, i) => i % 2 === 0 && v > (p[1] ?? 0) - 100 ? v + walk * 3 * (p[i + 1] > -5 ? 1 : 0.3) : v)
    case 'leg2': return p.map((v, i) => i % 2 === 0 ? v - walk * 3 * (p[i + 1] > -5 ? 1 : 0.3) : v)
    case 'spin': { const pv = tr.pivot ?? [0, (tr.cy < -10 ? tr.cy : 0)]; return rot(t * (o.spin ?? 0.6), pv[0], pv[1] === tr.cy ? 0 : pv[1]) }
    case 'flame': return p.map((v, i) => i % 2 ? v * (1 + Math.sin(t * 18 + i) * 0.08) : v + Math.sin(t * 13 + i) * 0.8)
    case 'canopy': return p.map((v, i) => i % 2 === 0 ? v + Math.sin(t * 1.3 + p[i + 1] * 0.05) * 1.2 : v)
    case 'head': {
      const gaze = o.gaze ?? 0
      if (gaze > 0.01) return rot(-0.22 * gaze, tr.cx, tr.cy + 10)
      return p.map((v, i) => i % 2 ? v + (o.moving ? Math.abs(walk) * 0.8 : Math.sin(t * 1.5) * 0.4) : v)
    }
  }
  return p
}

// ======================= 纸庭 =======================
export interface Cam { x: number; z: number }

let noisePat: CanvasPattern | null = null
export function paperPattern(ctx: CanvasRenderingContext2D) {
  if (noisePat) return noisePat
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'); c.width = c.height = 192
  const g = c.getContext('2d')!
  // 确定性轻宣纸纤维 + 细纸点（避免刺眼杂点，60fps 零额外开销）
  let s = 1337
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  const img = g.createImageData(192, 192)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd()
    img.data[i] = 92; img.data[i + 1] = 74; img.data[i + 2] = 52
    img.data[i + 3] = v < 0.42 ? Math.floor(v * 20) : 0
  }
  g.putImageData(img, 0, 0)
  // 轻宣纸长纤维（浅暖白 + 淡茶褐交错）
  g.lineCap = 'round'
  for (let i = 0; i < 42; i++) {
    const x = rnd() * 192, y = rnd() * 192
    const len = 10 + rnd() * 22
    const ang = (rnd() - 0.5) * 0.9
    g.strokeStyle = i % 3 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(98,74,48,0.055)'
    g.lineWidth = 0.7 + rnd() * 0.5
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 5, x + Math.cos(ang) * len, y + Math.sin(ang) * len)
    g.stroke()
  }
  noisePat = ctx.createPattern(c, 'repeat')
  return noisePat
}

const SKY: [number, HSL, HSL][] = [
  [0.0, [232, 35, 18], [235, 30, 28]], [0.2, [240, 25, 30], [20, 55, 62]], [0.27, [205, 45, 74], [35, 70, 82]],
  [0.5, [198, 48, 78], [45, 45, 90]], [0.74, [205, 40, 72], [28, 70, 78]], [0.82, [260, 25, 38], [12, 60, 60]], [1.0, [232, 35, 18], [235, 30, 28]],
]
function skyAt(d: number, pal: [number, HSL, HSL][] = SKY): [HSL, HSL] {
  for (let i = 0; i < pal.length - 1; i++) {
    const [a, ta, ba] = pal[i], [b, tb, bb] = pal[i + 1]
    if (d >= a && d <= b) { const k = (d - a) / (b - a); return [mix(ta, tb, k), mix(ba, bb, k)] }
  }
  return [pal[0][1], pal[0][2]]
}

const GROUND: Record<string, HSL> = { spring: [95, 38, 62], summer: [110, 35, 50], autumn: [62, 38, 56], winter: [200, 12, 88] }
const STARS = Array.from({ length: 84 }, (_, i) => [(i * 937) % WORLD_W, 18 + ((i * 577) % 270), 0.45 + ((i * 31) % 10) / 10])
const AMBIENT_MOTES = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 409) % WORLD_W,
  y: 120 + ((i * 211) % 340),
  s: 0.65 + (i % 5) * 0.22,
  ph: i * 1.73,
}))

function hillY(x: number, seed: number, base: number, amp: number) {
  return base + Math.sin(x * 0.004 + seed) * amp + Math.sin(x * 0.011 + seed * 2) * amp * 0.4 + Math.sin(x * 0.03 + seed * 3) * amp * 0.08
}

function isReducedMotion(): boolean {
  if (typeof document === 'undefined') return false
  return document.documentElement.dataset.motion === 'reduce'
}

export function drawWorld(ctx: CanvasRenderingContext2D, w: World, cam: Cam, vw: number, vh: number, opt: { sel?: number | null; showThreads?: boolean; time: number }) {
  const z = cam.z
  const X = (x: number) => (x - cam.x) * z
  const Y = (y: number) => y * z + (vh - 640 * z)
  const reduce = isReducedMotion()
  const t = reduce ? opt.time * 0.15 : opt.time
  const d = w.dayFrac
  const night = clamp(1 - w.bright * 1.4)
  const dawnDusk = clamp(1 - Math.abs(d - 0.24) * 14) + clamp(1 - Math.abs(d - 0.77) * 14)
  const sc = w.scene
  const sid = sc.id
  const [top, bot] = skyAt(d, sc.skyPalette)
  const rainy = clamp(w.rainLevel * 1.5)

  // 1. 宣纸底色天空渐变
  const g = ctx.createLinearGradient(0, 0, 0, vh)
  g.addColorStop(0, hsl(mix(top, [215, 12, 55], rainy * 0.6)))
  g.addColorStop(0.62, hsl(mix(mix(top, bot, 0.55), [212, 11, 64], rainy * 0.55)))
  g.addColorStop(1, hsl(mix(bot, [210, 10, 70], rainy * 0.5)))
  ctx.fillStyle = g; ctx.fillRect(0, 0, vw, vh)

  // 场景天象氛围（星海低垂星河 / 云台晨昏暖霞 / 灯市暖暮晕染）
  if (sid === 'sea' && night > 0.18) {
    ctx.save()
    ctx.translate(vw * 0.52, Y(130))
    ctx.rotate(-0.22)
    const mw = ctx.createLinearGradient(-vw * 0.6, 0, vw * 0.6, 0)
    mw.addColorStop(0, 'rgba(210,226,255,0)')
    mw.addColorStop(0.35, `rgba(218,232,255,${0.12 * night})`)
    mw.addColorStop(0.55, `rgba(255,240,210,${0.14 * night})`)
    mw.addColorStop(1, 'rgba(210,226,255,0)')
    ctx.fillStyle = mw
    ctx.fillRect(-vw * 0.7, -55 * z, vw * 1.4, 110 * z)
    ctx.restore()
  }
  if (sid === 'cloud' && dawnDusk > 0.05) {
    const cg = ctx.createRadialGradient(vw * 0.5, Y(320), 20 * z, vw * 0.5, Y(320), vw * 0.72)
    cg.addColorStop(0, `rgba(255,214,170,${0.26 * Math.min(1, dawnDusk)})`)
    cg.addColorStop(1, 'rgba(255,214,170,0)')
    ctx.fillStyle = cg; ctx.fillRect(0, 0, vw, vh)
  }
  if (sid === 'lantern') {
    const lg = ctx.createLinearGradient(0, Y(250), 0, Y(520))
    lg.addColorStop(0, 'rgba(255,172,96,0)')
    lg.addColorStop(1, `rgba(248,154,84,${0.12 + night * 0.14})`)
    ctx.fillStyle = lg; ctx.fillRect(0, Y(250), vw, vh - Y(250))
  }

  // 2. 夜空星辰（星海与云台星子更密、微烁）
  if (night > 0.18) {
    const starCount = sid === 'sea' || sid === 'cloud' ? STARS.length : 58
    for (let i = 0; i < starCount; i++) {
      const [sx, sy, sz] = STARS[i]
      const px = X(sx + cam.x * 0.85), py = Y(sy)
      const tw = 0.45 + 0.55 * Math.sin(t * (1.8 + (i % 4) * 0.4) + sx)
      const alpha = night * (sid === 'sea' ? 0.92 : 0.76) * tw
      ctx.fillStyle = i % 5 === 0 ? `rgba(255,232,186,${alpha})` : `rgba(252,248,232,${alpha})`
      star4(ctx, ((px % vw) + vw) % vw, py, sz * (sid === 'sea' ? 2.5 : 2.1) * z + 0.9)
    }
    // 专属星座连线（依纸庭种子生成 7 颗主星连线，星海与深夜场景清晰浮现）
    const cAlpha = night * (sid === 'sea' ? 0.42 : 0.22)
    if (cAlpha > 0.08) {
      const baseX = vw * (0.28 + ((w.seed * 37) % 38) / 100)
      const baseY = vh * 0.17
      const pts: [number, number][] = []
      for (let k = 0; k < 7; k++) {
        const ang = k * 0.95 + (w.seed % 11) * 0.3
        pts.push([baseX + k * 28 - 84 + Math.cos(ang) * 14, baseY + Math.sin(ang * 1.4) * 24])
      }
      ctx.save()
      ctx.strokeStyle = `rgba(255,242,204,${cAlpha})`
      ctx.lineWidth = 0.95
      ctx.beginPath()
      pts.forEach(([x, y], idx) => idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y))
      ctx.stroke()
      for (const [x, y] of pts) {
        ctx.fillStyle = `rgba(255,246,214,${Math.min(0.95, cAlpha * 2.1)})`
        star4(ctx, x, y, 2.8)
      }
      ctx.restore()
    }
  }

  // 3. 天体（纸折日/月 + 温润光晕）
  for (const e of w.ents) if (e.scenery && (has(e, 'sun') || has(e, 'moon'))) {
    const isSun = has(e, 'sun')
    const vis = isSun ? clamp((w.bright - 0.1) * 2) : clamp(night * 1.3)
    if (vis <= 0.02) continue
    const px = X(cam.x + (e.x / WORLD_W) * vw / z), py = Y(e.y)
    if (isSun) {
      const rg = ctx.createRadialGradient(px, py, 0, px, py, 130 * z)
      rg.addColorStop(0, `rgba(255,236,170,${0.48 * vis})`)
      rg.addColorStop(0.55, `rgba(255,220,150,${0.16 * vis})`)
      rg.addColorStop(1, 'rgba(255,236,170,0)')
      ctx.fillStyle = rg; ctx.fillRect(px - 140 * z, py - 140 * z, 280 * z, 280 * z)
    } else {
      const rg = ctx.createRadialGradient(px, py, 0, px, py, 92 * z)
      rg.addColorStop(0, `rgba(242,246,255,${0.26 * vis})`)
      rg.addColorStop(1, 'rgba(242,246,255,0)')
      ctx.fillStyle = rg; ctx.fillRect(px - 100 * z, py - 100 * z, 200 * z, 200 * z)
    }
    drawFold(ctx, e.c.body, e.c.look, px, py, { t, scale: z * (isSun ? 0.9 : 0.85), alpha: vis * (1 - rainy * 0.5), shadow: false, spin: 0.15 })
  }

  // 4. 分层水墨远山 / 立体纸雕灯箱中丘（垂直水墨渐变 + 层叠纸影 + 手工宣纸切口高光边）
  const layer = (par: number, seed: number, base: number, amp: number, col: HSL, step: number, idx: number) => {
    const fillCol = mix(col, top, 0.14 + night * 0.4)
    const ridgeCol: HSL = [fillCol[0], Math.min(72, fillCol[1] + 6), Math.max(18, fillCol[2] - 5)]
    const footCol = mix(fillCol, [40, 26, night > 0.4 ? 22 : 93], 0.46)
    const hillGrad = ctx.createLinearGradient(0, Y(base - amp), 0, Y(base + amp * 1.4 + 90))
    hillGrad.addColorStop(0, hsl(ridgeCol))
    hillGrad.addColorStop(0.62, hsl(fillCol))
    hillGrad.addColorStop(1, hsl(footCol))
    ctx.save()
    ctx.shadowColor = `rgba(42,30,18,${0.12 + idx * 0.04})`
    ctx.shadowBlur = (10 + idx * 4) * z
    ctx.shadowOffsetY = -3 * z
    ctx.fillStyle = hillGrad
    ctx.beginPath(); ctx.moveTo(0, vh)
    const pts: [number, number][] = []
    for (let sx = -step; sx <= vw + step; sx += step) {
      const wx = sx / z + cam.x * par
      const py = Y(hillY(wx, seed, base, amp))
      pts.push([sx, py])
      ctx.lineTo(sx, py)
    }
    ctx.lineTo(vw, vh); ctx.closePath(); ctx.fill()
    ctx.restore()
    // 剪纸山脊轻亮边（模拟手工宣纸厚度与受光切口）
    ctx.strokeStyle = sid === 'onsen'
      ? `rgba(255,255,255,${0.55 - idx * 0.08})`
      : `rgba(255,251,240,${(0.36 - idx * 0.05) * (1 - night * 0.5)})`
    ctx.lineWidth = (sid === 'onsen' ? 2.5 : 1.6) * z
    ctx.beginPath()
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1])
      else ctx.lineTo(pts[i][0], pts[i][1])
    }
    ctx.stroke()
    // 远山薄雾带（让层级产生东方留白呼吸感）
    if (idx === 0 || idx === 1) {
      const mistY = Y(base + amp * 0.42)
      const mg = ctx.createLinearGradient(0, mistY - 30 * z, 0, mistY + 54 * z)
      mg.addColorStop(0, 'rgba(252,248,240,0)')
      mg.addColorStop(0.5, `rgba(252,247,236,${(idx === 0 ? 0.22 : 0.14) * (1 - night * 0.65)})`)
      mg.addColorStop(1, 'rgba(252,248,240,0)')
      ctx.fillStyle = mg
      ctx.fillRect(0, mistY - 30 * z, vw, 84 * z)
    }
  }
  sc.hills.forEach((hl, i) => layer(hl.par, hl.seed, hl.base, hl.amp, hl.col, hl.step, i))

  // 5. 五境专属中景剪纸景物（在山峦之后、水面/地面之前）
  const wy = w.waterYNow()
  const sl = w.geom.shoreL
  const sr = w.geom.shoreR
  drawSceneMidground(ctx, w, sid, X, Y, z, t, vw, vh, night, wy, sl, sr)

  // 6. 水体绘制（严格使用 w.waterYNow() 与 w.geom.shoreL..shoreR，左右向岸底微延 18px 供后画地面严丝合缝盖住）
  if (sc.water && wy !== null && sl !== null && sr !== null && X(sr) > -40 && X(sl) < vw + 40) {
    drawSceneWater(ctx, w, sid, X, Y, z, t, vw, vh, night, wy, sl, sr)
  }

  // 7. 地面与驳岸（后画地面自然压住水体左右斜坡，100% 锚定 w.groundY(x)，严丝合缝零悬空）
  const seasonCol = sc.groundBySeason[w.season] ?? GROUND[w.season]
  const gc = mix(seasonCol, [210, 20, 40], w.groundWet * 0.35)
  const gTop = mix(gc, [230, 30, 20], night * 0.45)
  const gBot = mix(gTop, [28, 25, 22], 0.22)
  const groundGrad = ctx.createLinearGradient(0, Y(460), 0, vh)
  groundGrad.addColorStop(0, hsl(gTop))
  groundGrad.addColorStop(1, hsl(gBot))
  ctx.save()
  ctx.shadowColor = `rgba(42,28,16,${0.18 + night * 0.1})`
  ctx.shadowBlur = 12 * z
  ctx.shadowOffsetY = -4 * z
  ctx.fillStyle = groundGrad
  ctx.beginPath(); ctx.moveTo(0, vh)
  const x0 = Math.floor(cam.x / 10) * 10 - 10, x1 = cam.x + vw / z + 24
  for (let wx = x0; wx <= x1; wx += 10) ctx.lineTo(X(wx), Y(w.groundY(wx) + 1))
  ctx.lineTo(vw, vh); ctx.closePath(); ctx.fill()
  ctx.restore()

  // 前景厚棉纸二次坡度等高暗纹（增加立体剪纸层次感）
  ctx.save()
  ctx.fillStyle = hsl(mix(gTop, gBot, 0.48), 0.34)
  ctx.beginPath(); ctx.moveTo(0, vh)
  for (let wx = x0; wx <= x1; wx += 14) {
    ctx.lineTo(X(wx), Y(w.groundY(wx) + 28 + Math.sin(wx * 0.012) * 5))
  }
  ctx.lineTo(vw, vh); ctx.closePath(); ctx.fill()
  ctx.restore()

  // 地面内层折纸层次线（柔和的宣纸分层边）
  ctx.save()
  ctx.strokeStyle = sid === 'onsen'
    ? `rgba(255,255,255,${0.55 - night * 0.25})`
    : hsl(mix(gc, [42, 35, 92], 0.36 - night * 0.2), 0.42)
  ctx.lineWidth = 3.2 * z
  ctx.beginPath()
  for (let wx = x0; wx <= x1; wx += 10) {
    const px = X(wx), py = Y(w.groundY(wx) + 3.2)
    if (wx === x0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.stroke()
  // 地面外缘纸边
  ctx.strokeStyle = sid === 'onsen'
    ? hsl(mix([208, 24, 72], [225, 28, 36], night * 0.55))
    : hsl(mix(gc, [30, 30, 25], 0.35 + night * 0.3))
  ctx.lineWidth = 2.0 * z
  ctx.beginPath()
  for (let wx = x0; wx <= x1; wx += 10) {
    const px = X(wx), py = Y(w.groundY(wx) + 1)
    if (wx === x0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.stroke()
  ctx.restore()

  // 8. 场景专属地表纹理、岸沿设施与植被（严格避开水域，锚定 groundY/shoreL/shoreR）
  drawSceneGroundDecor(ctx, w, sid, X, Y, z, t, x0, x1, vw, vh, night, seasonCol, wy, sl, sr)

  // 9. 是否有活跃流星/许愿星（供地面小纸人仰头望星）
  const starEnt = w.ents.find(e => !e.inside && (has(e, 'meteor') || (e.generated && has(e, 'star') && e.age < 10)))

  // 10. 实体绘制
  const list = w.ents.filter(e => !(e.scenery && (has(e, 'sun') || has(e, 'moon'))) && !e.inside)
  list.sort((a, b) => layerOf(a) - layerOf(b) || a.y - b.y)
  for (const e of list) {
    const px = X(e.x), py = Y(e.y)
    if (px < -220 || px > vw + 220) continue
    drawEnt(ctx, w, e, px, py, z, t, night, opt.sel === e.id, starEnt, reduce)
  }

  // 11. 前景纸艺点缀（灯市微风灯串 / 温泉水面暖雾 / 云台轻羽）
  drawSceneForeground(ctx, w, sid, X, Y, z, t, vw, vh, night, wy, sl, sr)

  // 11b. 慢递飞鸽在途巡航（若有尚未到拆封钟点的在途纸笺，天际掠过衔信白鸽）
  if (w.transitCount > 0) {
    drawTransitPigeon(ctx, w, vw, vh, z, t, night)
  }

  // 12. 物理粒子
  for (const p of w.parts) drawParticle(ctx, w, p, X, Y, z, t)

  // 13. 回折两相羁绊红绳 & 连锁红线
  drawBondRibbons(ctx, w, X, Y, z, t, vw, opt.sel)
  if (opt.showThreads !== false) drawThreads(ctx, w, X, Y, z, t)

  // 14. 夜色笼罩与呼吸式暖灯光（严格使用 isLitLight / isLitHeat，未点亮灯笼/蜡烛绝不漏光）
  if (night > 0.02) {
    const nightCol = sid === 'lantern' ? '26,18,44' : sid === 'onsen' ? '14,24,48' : sid === 'sea' ? '10,18,44' : '16,20,52'
    ctx.fillStyle = `rgba(${nightCol},${0.40 * night})`
    ctx.fillRect(0, 0, vw, vh)
    ctx.globalCompositeOperation = 'lighter'
    for (const e of w.ents) {
      if (e.inside) continue
      const isLh = isSpecialKind(e, 'lighthouse')
      const lit = isLamp(e)
        ? isLitLight(e)
        : (isLitLight(e) || isLitHeat(e) || has(e, 'house') || isLh || e.s.glow > 0.35 || (has(e, 'bright') && !has(e, 'sun')))
      if (!lit) continue
      const px = X(e.x), py = Y(e.y - e.r * (has(e, 'house') || isLh ? 0.95 : 0.78))
      if (px < -220 || px > vw + 220) continue
      const pulse = 0.92 + 0.08 * Math.sin(t * 2.6 + e.phase)
      const R = (isLh ? 95 : has(e, 'house') ? 74 : 44 + e.r * 1.35) * z * pulse
      const warm = has(e, 'firefly') || has(e, 'jellyfish') ? '190,255,155' : has(e, 'aurora') ? '140,245,215' : '255,198,118'
      const rg = ctx.createRadialGradient(px, py, 0, px, py, R)
      rg.addColorStop(0, `rgba(${warm},${0.42 * night * pulse})`)
      rg.addColorStop(0.48, `rgba(${warm},${0.16 * night * pulse})`)
      rg.addColorStop(1, `rgba(${warm},0)`)
      ctx.fillStyle = rg; ctx.fillRect(px - R, py - R, R * 2, R * 2)
      // 地面柔暖投影
      if (!e.c.move || e.c.move === 'static' || has(e, 'lantern') || has(e, 'candle')) {
        const gy = Y(w.groundY(e.x) + 2)
        const gR = R * 0.75
        const gg = ctx.createRadialGradient(px, gy, 0, px, gy, gR)
        gg.addColorStop(0, `rgba(${warm},${0.22 * night * pulse})`)
        gg.addColorStop(1, `rgba(${warm},0)`)
        ctx.fillStyle = gg
        ctx.beginPath(); ctx.ellipse(px, gy, gR, gR * 0.24, 0, 0, Math.PI * 2); ctx.fill()
      }
      // 潮汐纸海：入夜灯塔缓慢扫光束（锚定纸塔灯室中心 -85 * sc）
      if (isSpecialKind(e, 'lighthouse')) {
        const scL = (e.r / 42) * z
        const sweep = Math.sin(t * 0.55) * 0.26 + 0.10
        const topY = Y(e.y) - 85 * scL
        ctx.save()
        ctx.translate(px, topY)
        ctx.rotate(sweep)
        const beamL = 340 * z
        const bg = ctx.createLinearGradient(0, 0, beamL, 0)
        bg.addColorStop(0, `rgba(255,244,196,${0.36 * night})`)
        bg.addColorStop(1, 'rgba(255,244,196,0)')
        ctx.fillStyle = bg
        ctx.beginPath(); ctx.moveTo(0, -5 * z); ctx.lineTo(beamL, -46 * z); ctx.lineTo(beamL, 46 * z); ctx.lineTo(0, 5 * z); ctx.closePath(); ctx.fill()
        ctx.restore()
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  // 15. 雨天微雾、湿纸晕墨水痕与五境氛围浮尘微光
  if (rainy > 0.05) { ctx.fillStyle = `rgba(90,104,126,${0.12 * rainy})`; ctx.fillRect(0, 0, vw, vh) }
  if (wy !== null && sl !== null && sr !== null) drawWaterReflections(ctx, w, X, Y, z, t, vw, night, wy, sl, sr)
  drawAmbientMotes(ctx, sid, vw, vh, t, night)
  drawWetPaperStains(ctx, vw, vh, t, w.rainLevel, sid === 'onsen', night)

  // 16. 统一轻宣纸纹理（0.05~0.075 温润实体纸感）+ 画卷柔影暗角与落款小印
  const pat = paperPattern(ctx)
  if (pat) {
    ctx.save()
    ctx.fillStyle = pat
    ctx.globalAlpha = 0.62
    ctx.fillRect(0, 0, vw, vh)
    ctx.restore()
  }
  drawScrollFinish(ctx, sid, vw, vh, night)
}

function drawWaterReflections(
  ctx: CanvasRenderingContext2D, w: World,
  X: (x: number) => number, Y: (y: number) => number,
  z: number, t: number, vw: number, night: number,
  wy: number, sl: number, sr: number,
) {
  const waterScreenY = Y(wy)
  ctx.save()
  for (const e of w.ents) {
    if (e.inside || e.x < sl - 40 || e.x > sr + 40) continue
    const px = X(e.x)
    if (px < -80 || px > vw + 80) continue
    const distAbove = Math.max(0, wy - e.y)
    if (distAbove > 210) continue
    const fade = (1 - distAbove / 210) * (e.s.lit || night > 0.35 ? 0.24 : 0.13)
    const rw = Math.max(10, e.r * z * 0.85)
    const rh = Math.max(5, e.r * z * 0.32)
    const sway = Math.sin(t * 2.1 + e.x * 0.03) * 4 * z
    const col = e.s.lit ? `rgba(255,204,122,${fade * 1.4})` : hsl([e.c.look.h, Math.min(55, e.c.look.s), Math.min(76, e.c.look.l)], fade)
    ctx.fillStyle = col
    for (let k = 0; k < 3; k++) {
      const ry = waterScreenY + (6 + k * 7) * z
      const scale = 1 - k * 0.22
      ctx.beginPath()
      ctx.ellipse(px + sway * (1 + k * 0.35), ry, rw * scale, rh * 0.45, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawAmbientMotes(ctx: CanvasRenderingContext2D, sid: string, vw: number, vh: number, t: number, night: number) {
  ctx.save()
  for (let i = 0; i < 16; i++) {
    const speed = 0.012 + (i % 4) * 0.004
    const u = ((i * 0.173 + t * speed * (i % 2 === 0 ? 1 : -0.7)) % 1 + 1) % 1
    const v = 0.12 + ((i * 0.231 + Math.sin(t * 0.5 + i) * 0.04) % 0.72 + 0.72) % 0.72
    const px = u * vw, py = v * vh
    const tw = 0.45 + 0.55 * Math.sin(t * (1.3 + (i % 3) * 0.4) + i * 2.1)
    const r = (i % 3 === 0 ? 2.4 : 1.5)
    if (night > 0.3) {
      ctx.fillStyle = sid === 'sea'
        ? `rgba(180,235,255,${0.32 * tw * night})`
        : `rgba(255,222,148,${0.36 * tw * night})`
    } else if (sid === 'onsen') {
      ctx.fillStyle = `rgba(255,255,255,${0.48 * tw})`
    } else if (sid === 'creek') {
      ctx.fillStyle = `rgba(250,236,196,${0.34 * tw})`
    } else {
      ctx.fillStyle = `rgba(255,244,218,${0.30 * tw})`
    }
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

const SCENE_SEAL: Record<string, string> = { creek: '溪岸', cloud: '云台', lantern: '夜市', onsen: '汤泉', sea: '星海' }
function drawScrollFinish(ctx: CanvasRenderingContext2D, sid: string, vw: number, vh: number, night: number) {
  ctx.save()
  // 宣纸卷轴四周微柔暗角（增加景深与纸面质感）
  const vg = ctx.createRadialGradient(vw * 0.5, vh * 0.48, Math.min(vw, vh) * 0.34, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.74)
  vg.addColorStop(0, 'rgba(60,42,24,0)')
  vg.addColorStop(1, `rgba(48,34,20,${night > 0.4 ? 0.22 : 0.10})`)
  ctx.fillStyle = vg; ctx.fillRect(0, 0, vw, vh)
  // 右下角极克制的朱砂画卷落款小印（避开底部工具栏）
  const label = SCENE_SEAL[sid] || '凡几'
  const sx = vw - 34, sy = vh - 118
  ctx.globalAlpha = night > 0.4 ? 0.42 : 0.52
  ctx.strokeStyle = '#B5493A'; ctx.lineWidth = 1.4
  ctx.strokeRect(sx - 13, sy - 22, 26, 44)
  ctx.fillStyle = '#B5493A'; ctx.font = '600 12px "Songti SC","SimSun",serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(label[0], sx, sy - 9)
  ctx.fillText(label[1] || '', sx, sy + 9)
  ctx.restore()
}

const wetStains: { u: number; v: number; maxR: number; born: number; life: number }[] = []
let lastStainSpawn = 0

function drawWetPaperStains(ctx: CanvasRenderingContext2D, vw: number, vh: number, t: number, rainLevel: number, isOnsen: boolean, night: number) {
  const intensity = Math.max(rainLevel, isOnsen ? 0.24 : 0)
  if (intensity > 0.12 && t - lastStainSpawn > (rainLevel > 0.35 ? 0.42 : 1.15) && wetStains.length < 18) {
    lastStainSpawn = t
    wetStains.push({
      u: 0.08 + Math.random() * 0.84,
      v: 0.14 + Math.random() * 0.72,
      maxR: 18 + Math.random() * 34,
      born: t,
      life: 7 + Math.random() * 6,
    })
  }
  for (let i = wetStains.length - 1; i >= 0; i--) {
    const s = wetStains[i]
    const age = t - s.born
    if (age >= s.life || age < 0) { wetStains.splice(i, 1); continue }
    const grow = clamp(age / 1.4)
    const fade = age < s.life * 0.55 ? 1 : 1 - (age - s.life * 0.55) / (s.life * 0.45)
    const r = s.maxR * (0.35 + 0.65 * ease(grow))
    const px = s.u * vw, py = s.v * vh
    const alpha = fade * (0.085 - night * 0.025)
    if (alpha <= 0.002) continue
    const rg = ctx.createRadialGradient(px, py, r * 0.15, px, py, r)
    rg.addColorStop(0, `rgba(62,92,108,${alpha * 0.45})`)
    rg.addColorStop(0.76, `rgba(62,92,108,${alpha * 0.85})`)
    rg.addColorStop(0.92, `rgba(48,74,90,${alpha * 1.15})`)
    rg.addColorStop(1, 'rgba(62,92,108,0)')
    ctx.fillStyle = rg
    ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill()
  }
}

// ======================= 五境专属分层手绘景物 =======================
function drawSceneMidground(
  ctx: CanvasRenderingContext2D, w: World, sid: string,
  X: (x: number) => number, Y: (y: number) => number,
  z: number, t: number, vw: number, vh: number, night: number,
  wy: number | null, sl: number | null, sr: number | null,
) {
  if (sid === 'creek' && sl !== null && sr !== null) {
    // 竹溪远竹剪影 + 跨溪浅拱纸桥（桥脚精准锚定 shoreL / shoreR 岸肩）
    ctx.save()
    const bambooCol = night > 0.4 ? 'rgba(42,64,60,0.34)' : 'rgba(84,118,92,0.26)'
    ctx.fillStyle = bambooCol
    for (const bx of [260, 290, 845, 895, 1650, 1690, 2060]) {
      const px = X(bx), gy = Y(w.groundY(bx))
      if (px < -80 || px > vw + 80) continue
      const sway = Math.sin(t * 0.9 + bx * 0.02) * 4 * z
      ctx.beginPath()
      ctx.moveTo(px - 2.5 * z, gy); ctx.lineTo(px - 1.5 * z + sway, gy - 115 * z)
      ctx.lineTo(px + 2 * z + sway, gy - 115 * z); ctx.lineTo(px + 2.5 * z, gy); ctx.closePath(); ctx.fill()
    }
    // 浅拱纸桥（跨越溪面，背景层不遮挡实体落脚）
    const bl = sl - 22, br = sr + 22
    if (X(br) > -40 && X(bl) < vw + 40) {
      const yL = Y(w.groundY(bl) + 2), yR = Y(w.groundY(br) + 2)
      const midX = X((bl + br) * 0.5)
      const archY = Math.min(yL, yR) - 44 * z
      // 桥身剪纸主拱
      ctx.strokeStyle = hsl(mix([32, 34, 62], [225, 24, 34], night * 0.55), 0.78)
      ctx.lineWidth = 7.5 * z
      ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(X(bl), yL); ctx.quadraticCurveTo(midX, archY, X(br), yR); ctx.stroke()
      // 桥栏杆与纸柱
      ctx.strokeStyle = hsl(mix([36, 36, 78], [225, 22, 46], night * 0.5), 0.72)
      ctx.lineWidth = 2.2 * z
      ctx.beginPath(); ctx.moveTo(X(bl), yL - 12 * z); ctx.quadraticCurveTo(midX, archY - 13 * z, X(br), yR - 12 * z); ctx.stroke()
      for (let i = 1; i <= 7; i++) {
        const u = i / 8
        const qx = (1 - u) * (1 - u) * X(bl) + 2 * (1 - u) * u * midX + u * u * X(br)
        const qy = (1 - u) * (1 - u) * yL + 2 * (1 - u) * u * archY + u * u * yR
        ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(qx, qy - 12.5 * z); ctx.stroke()
      }
    }
    ctx.restore()
  }

  if (sid === 'cloud') {
    // 山巅云台：三层慢速流淌的剪纸云海，浮在远山与青石台之间
    ctx.save()
    const tiers = [
      { y: 405, speed: 6, amp: 14, r: 44, col: mix([36, 38, 95], [222, 30, 46], night * 0.7), a: 0.55 },
      { y: 442, speed: -9, amp: 12, r: 52, col: mix([38, 30, 97], [224, 28, 38], night * 0.68), a: 0.74 },
      { y: 478, speed: 12, amp: 9, r: 40, col: mix([40, 26, 98], [226, 26, 32], night * 0.62), a: 0.86 },
    ]
    for (let li = 0; li < tiers.length; li++) {
      const tr = tiers[li]
      ctx.fillStyle = hsl(tr.col, tr.a)
      ctx.beginPath(); ctx.moveTo(-40, vh)
      const shift = (t * tr.speed) % 220
      for (let sx = -120; sx <= vw + 160; sx += 56 * z) {
        const wx = sx / z + shift + li * 73
        const cy = Y(tr.y + Math.sin(wx * 0.015 + li) * tr.amp)
        ctx.arc(sx, cy, tr.r * z, Math.PI, 0, false)
      }
      ctx.lineTo(vw + 120, vh); ctx.closePath(); ctx.fill()
      // 云阶微暖亮边
      ctx.strokeStyle = `rgba(255,248,236,${0.32 * (1 - night * 0.5)})`
      ctx.lineWidth = 1.2 * z; ctx.stroke()
    }
    ctx.restore()
  }

  if (sid === 'lantern') {
    // 秋灯夜市：错落黛瓦飞檐剪影（带挑檐翘角与微亮纸窗）
    ctx.save()
    const roofs = [
      { x: 140, w: 220, h: 125 }, { x: 460, w: 190, h: 108 }, { x: 760, w: 240, h: 132 },
      { x: 1120, w: 210, h: 118 }, { x: 1460, w: 250, h: 136 }, { x: 1840, w: 210, h: 112 }, { x: 2140, w: 220, h: 126 },
    ]
    const roofCol = hsl(mix([228, 18, 34], [240, 24, 18], night * 0.65), 0.72)
    const trimCol = hsl(mix([30, 36, 56], [28, 50, 36], night * 0.5), 0.55)
    for (const rf of roofs) {
      const px = X(rf.x), pw = rf.w * z
      if (px + pw < -60 || px - pw > vw + 60) continue
      const gy = Y(w.groundY(rf.x + rf.w * 0.5) + 4)
      const topY = gy - rf.h * z
      // 屋身剪影
      ctx.fillStyle = roofCol
      ctx.fillRect(px + pw * 0.08, topY + 26 * z, pw * 0.84, gy - topY - 24 * z)
      // 飞檐翘角屋顶
      ctx.beginPath()
      ctx.moveTo(px - 12 * z, topY + 30 * z)
      ctx.quadraticCurveTo(px + pw * 0.25, topY + 18 * z, px + pw * 0.5, topY)
      ctx.quadraticCurveTo(px + pw * 0.75, topY + 18 * z, px + pw + 12 * z, topY + 30 * z)
      ctx.lineTo(px + pw * 0.92, topY + 38 * z)
      ctx.lineTo(px + pw * 0.08, topY + 38 * z)
      ctx.closePath(); ctx.fill()
      ctx.strokeStyle = trimCol; ctx.lineWidth = 1.2 * z; ctx.stroke()
      // 柔和纸格暖窗
      const winAlpha = 0.22 + night * 0.45
      ctx.fillStyle = `rgba(255,204,126,${winAlpha})`
      for (let wi = 0; wi < 2; wi++) {
        const wx = px + pw * (0.28 + wi * 0.3)
        const wy0 = topY + 52 * z
        roundRect(ctx, wx, wy0, 18 * z, 24 * z, 2 * z); ctx.fill()
      }
    }
    ctx.restore()
  }

  if (sid === 'onsen' && sl !== null && sr !== null) {
    // 霜雪温泉：远坡静谧松影 + 汤池后侧原木围屏
    ctx.save()
    const pineCol = hsl(mix([206, 22, 50], [218, 28, 28], night * 0.6), 0.42)
    ctx.fillStyle = pineCol
    for (const px0 of [190, 440, 740, 1560, 1950, 2240]) {
      const px = X(px0), gy = Y(w.groundY(px0) - 4)
      if (px < -80 || px > vw + 80) continue
      for (let k = 0; k < 3; k++) {
        const w0 = (28 - k * 6) * z, y0 = gy - (24 + k * 20) * z
        ctx.beginPath(); ctx.moveTo(px - w0, y0); ctx.lineTo(px, y0 - 26 * z); ctx.lineTo(px + w0, y0); ctx.closePath(); ctx.fill()
      }
    }
    // 汤池后沿原木板墙（宽于水面、贴岸立起，不穿模）
    if (X(sr) > -60 && X(sl) < vw + 60 && wy !== null) {
      const fy0 = Y(wy - 4), fh = 34 * z
      ctx.fillStyle = hsl(mix([28, 30, 48], [220, 22, 24], night * 0.55), 0.82)
      ctx.fillRect(X(sl + 12), fy0 - fh, (sr - sl - 24) * z, fh)
      // 木板竖缝
      ctx.strokeStyle = 'rgba(40,26,16,0.22)'; ctx.lineWidth = 1 * z
      for (let wx = sl + 26; wx < sr - 20; wx += 18) {
        ctx.beginPath(); ctx.moveTo(X(wx), fy0 - fh); ctx.lineTo(X(wx), fy0); ctx.stroke()
      }
      // 围屏顶白雪沿
      ctx.fillStyle = `rgba(246,250,255,${0.88 - night * 0.28})`
      roundRect(ctx, X(sl + 10), fy0 - fh - 4 * z, (sr - sl - 20) * z, 6.5 * z, 3 * z); ctx.fill()
    }
    ctx.restore()
  }

  if (sid === 'sea' && sl !== null && wy !== null) {
    // 潮汐纸海：远海地平线折纸小帆影
    ctx.save()
    const sailCol = hsl(mix([38, 34, 92], [218, 28, 56], night * 0.65), 0.72)
    for (const sf of [{ x: sl + 320, s: 0.78, sp: 4 }, { x: sl + 860, s: 0.6, sp: -3 }]) {
      const bx = X(sf.x + Math.sin(t * 0.12 + sf.sp) * 35)
      const by = Y(wy - 2 + Math.sin(t * 1.1 + sf.x) * 1.2)
      if (bx < -60 || bx > vw + 60) continue
      const k = sf.s * z
      ctx.fillStyle = sailCol
      ctx.beginPath(); ctx.moveTo(bx - 16 * k, by); ctx.lineTo(bx + 16 * k, by); ctx.lineTo(bx + 10 * k, by + 5 * k); ctx.lineTo(bx - 10 * k, by + 5 * k); ctx.closePath(); ctx.fill()
      ctx.beginPath(); ctx.moveTo(bx - 2 * k, by - 1 * k); ctx.lineTo(bx - 2 * k, by - 26 * k); ctx.lineTo(bx + 11 * k, by - 2 * k); ctx.closePath(); ctx.fill()
      ctx.fillStyle = `rgba(255,255,255,${0.45 - night * 0.2})`
      ctx.beginPath(); ctx.moveTo(bx - 4 * k, by - 1 * k); ctx.lineTo(bx - 4 * k, by - 21 * k); ctx.lineTo(bx - 13 * k, by - 2 * k); ctx.closePath(); ctx.fill()
    }
    ctx.restore()
  }
}

function drawSceneWater(
  ctx: CanvasRenderingContext2D, w: World, sid: string,
  X: (x: number) => number, Y: (y: number) => number,
  z: number, t: number, vw: number, vh: number, night: number,
  wy: number, sl: number, sr: number,
) {
  const sc = w.scene
  if (!sc.water) return
  const wcTop = mix(sc.water.colorDay, sc.water.colorNight, night * 0.72)
  const wcBot: HSL = [wcTop[0] + 6, Math.min(100, wcTop[1] + 6), Math.max(12, wcTop[2] - 14)]
  const wg = ctx.createLinearGradient(0, Y(wy), 0, vh)
  wg.addColorStop(0, hsl(wcTop, 0.94))
  wg.addColorStop(1, hsl(wcBot, 0.97))
  ctx.fillStyle = wg
  // 左右稍向岸底延伸，会被紧接着绘制的地面完全压住，杜绝潮位变动产生缝隙
  const padL = 18, padR = sc.water.openRight ? 40 : 18
  ctx.beginPath()
  ctx.moveTo(X(sl - padL), Y(wy))
  ctx.lineTo(X(sr + padR), Y(wy))
  ctx.lineTo(X(sr + padR), vh)
  ctx.lineTo(X(sl - padL), vh)
  ctx.closePath(); ctx.fill()

  const waveL = sl + 10, waveR = Math.min(WORLD_W + 40, sr - 10)
  // 水面柔波（溪水轻漪 / 温泉暖纹 / 纸海鳞光）
  ctx.save()
  ctx.strokeStyle = sid === 'onsen' ? 'rgba(255,248,236,0.44)' : 'rgba(255,255,255,0.38)'
  ctx.lineWidth = (sid === 'sea' ? 1.5 : 1.2) * z
  const rows = sid === 'sea' ? 5 : 4
  for (let k = 0; k < rows; k++) {
    const yy = wy + 9 + k * 12
    ctx.beginPath()
    for (let wx = waveL; wx <= waveR; wx += 14) {
      const px = X(wx), py = Y(yy + Math.sin(wx * 0.045 + t * (sid === 'sea' ? 1.8 : 1.15) + k * 1.1) * (sid === 'sea' ? 2.1 : 1.4))
      if (wx === waveL) ctx.moveTo(px, py); else ctx.lineTo(px, py)
    }
    ctx.globalAlpha = 0.36 - k * 0.06; ctx.stroke()
  }
  ctx.globalAlpha = 1

  // 潮汐纸海：碎金/月华鳞光 + 贴近左岸沙洲的白纸浪花边
  if (sid === 'sea') {
    const glintCol = night > 0.35 ? '230,242,255' : '255,232,168'
    for (let i = 0; i < 18; i++) {
      const gx = waveL + 40 + ((i * 157) % Math.max(120, waveR - waveL - 60))
      const gy = wy + 7 + (i % 5) * 11
      const px = X(gx), py = Y(gy)
      if (px < -20 || px > vw + 20) continue
      const tw = Math.max(0, Math.sin(t * 2.4 + i * 1.9))
      if (tw < 0.25) continue
      ctx.fillStyle = `rgba(${glintCol},${tw * (0.45 + night * 0.3)})`
      ctx.beginPath()
      ctx.moveTo(px - 6 * z * tw, py); ctx.lineTo(px, py - 1.6 * z)
      ctx.lineTo(px + 6 * z * tw, py); ctx.lineTo(px, py + 1.6 * z)
      ctx.closePath(); ctx.fill()
    }
    // 轻拍沙洲的白色剪纸浪花边（实时追踪当前水位与岸线的交点）
    let shoreNow = sl
    for (let x = sl - 50; x <= sl + 60; x += 2) {
      if (w.groundY(x) >= wy) { shoreNow = x; break }
    }
    const foamShift = Math.sin(t * 1.9) * 5
    ctx.strokeStyle = `rgba(255,252,246,${0.78 - night * 0.25})`
    ctx.lineWidth = 2.6 * z
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(X(shoreNow - 2 + foamShift), Y(wy + 0.5))
    ctx.quadraticCurveTo(X(shoreNow + 14 + foamShift), Y(wy + 2.5), X(shoreNow + 30 + foamShift * 0.6), Y(wy + 1.2))
    ctx.stroke()
  }

  // 竹溪 / 温泉：水面柔光倒影（灯笼与月影在水面摇曳）
  if (sid === 'creek' || sid === 'onsen') {
    for (const e of w.ents) {
      if (e.inside || !isLitLight(e)) continue
      if (e.x < sl - 140 || e.x > sr + 140) continue
      const rx = X(clamp(e.x, sl + 18, sr - 18))
      const ry = Y(wy + 12)
      const rg = ctx.createRadialGradient(rx, ry, 0, rx, ry, 34 * z)
      rg.addColorStop(0, `rgba(255,212,134,${0.26 + night * 0.28})`)
      rg.addColorStop(1, 'rgba(255,212,134,0)')
      ctx.fillStyle = rg
      ctx.beginPath(); ctx.ellipse(rx + Math.sin(t * 2 + e.phase) * 3 * z, ry, 34 * z, 9 * z, 0, 0, Math.PI * 2); ctx.fill()
    }
  }

  // 冬季池塘结冰层
  if (w.pondIce > 0.05) {
    ctx.fillStyle = `rgba(235,245,255,${0.78 * w.pondIce})`
    ctx.fillRect(X(sl), Y(wy - 2), (sr - sl) * z, 8 * z)
  }
  ctx.restore()
}

function drawSceneGroundDecor(
  ctx: CanvasRenderingContext2D, w: World, sid: string,
  X: (x: number) => number, Y: (y: number) => number,
  z: number, t: number, x0: number, x1: number, _vw: number, _vh: number, night: number,
  seasonCol: HSL, wy: number | null, sl: number | null, sr: number | null,
) {
  ctx.save()
  const nearWater = (wx: number, pad = 18) => sl !== null && sr !== null && wx > sl - pad && wx < sr + pad

  if (sid === 'lantern') {
    // 青石板折痕拼接线 + 零星秋叶
    ctx.strokeStyle = `rgba(60,42,26,${0.18 + night * 0.08})`
    ctx.lineWidth = 1.2 * z
    for (let wx = Math.floor(x0 / 64) * 64; wx < x1; wx += 64) {
      const gy = w.groundY(wx)
      ctx.beginPath(); ctx.moveTo(X(wx), Y(gy + 3)); ctx.lineTo(X(wx - 10), Y(gy + 30)); ctx.stroke()
    }
    for (let wx = Math.floor(x0 / 90) * 90; wx < x1; wx += 90) {
      const gy = w.groundY(wx)
      ctx.fillStyle = hsl(mix([22, 68, 56], [230, 26, 30], night * 0.45), 0.78)
      ctx.beginPath(); ctx.ellipse(X(wx + 18), Y(gy + 6), 4.5 * z, 2 * z, 0.25, 0, Math.PI * 2); ctx.fill()
    }
  } else if (sid === 'onsen') {
    // 汤池左右岸鹅卵石池沿（紧贴 shoreL / shoreR 岸肩）+ 岸坡轻雪纹
    if (sl !== null && sr !== null && wy !== null) {
      const stones = [
        [sl - 22, 13, 8], [sl - 7, 10, 6.5], [sr + 8, 11, 7], [sr + 23, 14, 8.5],
      ]
      for (const [sx, rx, ry] of stones) {
        const gy = w.groundY(sx)
        ctx.fillStyle = hsl(mix([210, 14, 52], [224, 22, 30], night * 0.5))
        ctx.beginPath(); ctx.ellipse(X(sx), Y(gy + 1), rx * z, ry * z, 0, 0, Math.PI * 2); ctx.fill()
        // 石顶积雪小帽
        ctx.fillStyle = `rgba(248,252,255,${0.86 - night * 0.24})`
        ctx.beginPath(); ctx.ellipse(X(sx), Y(gy - ry * 0.42), rx * 0.74 * z, ry * 0.44 * z, 0, Math.PI, 0); ctx.fill()
      }
    }
    // 冬枝点缀
    for (let wx = Math.floor(x0 / 74) * 74; wx < x1; wx += 74) {
      if (nearWater(wx, 34)) continue
      const gy = w.groundY(wx)
      ctx.strokeStyle = `rgba(110,126,144,${0.48 - night * 0.16})`
      ctx.lineWidth = 1.2 * z
      ctx.beginPath(); ctx.moveTo(X(wx), Y(gy + 1)); ctx.lineTo(X(wx + Math.sin(t + wx) * 1.2), Y(gy - 8)); ctx.stroke()
    }
  } else if (sid === 'sea') {
    // 沙滩纸纹细波 + 岸边细沙草 + 小石子
    for (let wx = Math.floor(x0 / 58) * 58; wx < x1; wx += 58) {
      if (nearWater(wx, 12)) continue
      const gy = w.groundY(wx)
      ctx.strokeStyle = `rgba(148,120,76,${0.25 - night * 0.08})`
      ctx.lineWidth = 1.1 * z
      ctx.beginPath(); ctx.moveTo(X(wx - 10), Y(gy + 12)); ctx.quadraticCurveTo(X(wx), Y(gy + 9), X(wx + 12), Y(gy + 12)); ctx.stroke()
      if ((wx * 7) % 3 === 0) {
        ctx.fillStyle = hsl(mix([115, 30, 48], [220, 26, 26], night * 0.45), 0.75)
        ctx.beginPath()
        ctx.moveTo(X(wx - 3), Y(gy + 1)); ctx.lineTo(X(wx - 5 + Math.sin(t * 1.6 + wx) * 2.2), Y(gy - 9))
        ctx.lineTo(X(wx + 1), Y(gy + 1)); ctx.lineTo(X(wx + 4 + Math.sin(t * 1.8 + wx) * 2.2), Y(gy - 7))
        ctx.lineTo(X(wx + 5), Y(gy + 1)); ctx.fill()
      }
    }
  } else {
    // 竹溪 / 云台：随风轻摆的剪纸草丛 + 细野花点缀
    const step = sid === 'cloud' ? 54 : 46
    for (let wx = Math.floor(x0 / step) * step; wx < x1; wx += step) {
      if (nearWater(wx, 16)) continue
      const h = 6 + ((wx * 13) % 7)
      const gy = w.groundY(wx)
      const windSway = (w.wind(wx) * 1.4 + Math.sin(t * 1.2 + wx) * 1.4)
      ctx.fillStyle = hsl(mix(mix(seasonCol, [110, 40, 35], 0.5), [230, 30, 20], night * 0.4))
      ctx.beginPath()
      ctx.moveTo(X(wx - 4), Y(gy + 1))
      ctx.lineTo(X(wx - 6 + windSway), Y(gy - h))
      ctx.lineTo(X(wx), Y(gy + 1))
      ctx.lineTo(X(wx + 3 + windSway * 1.1), Y(gy - h * 0.82))
      ctx.lineTo(X(wx + 5), Y(gy + 1)); ctx.fill()
      // 偶发小花点缀（春夏）
      if ((w.season === 'spring' || w.season === 'summer') && ((wx * 17) % 5 === 0)) {
        ctx.fillStyle = (wx % 2 === 0) ? `rgba(246,192,198,${0.88 - night * 0.3})` : `rgba(252,232,162,${0.86 - night * 0.3})`
        ctx.beginPath(); ctx.arc(X(wx + windSway * 0.8), Y(gy - h - 1), 2.1 * z, 0, Math.PI * 2); ctx.fill()
      }
    }
  }
  ctx.restore()
}

function drawSceneForeground(
  ctx: CanvasRenderingContext2D, w: World, sid: string,
  X: (x: number) => number, Y: (y: number) => number,
  z: number, t: number, vw: number, _vh: number, night: number,
  wy: number | null, sl: number | null, sr: number | null,
) {
  ctx.save()
  if (sid === 'lantern') {
    // 成串微晃的宣纸暖橘灯笼（横跨长街高空，不阻挡地面小纸人）
    const spans = [[180, 620], [640, 1140], [1160, 1680], [1700, 2220]]
    const anyLit = w.ents.some(e => has(e, 'lantern') && isLitLight(e))
    for (const [ax, bx] of spans) {
      if (X(bx) < -40 || X(ax) > vw + 40) continue
      const yA = Y(248), yB = Y(252), midY = Y(292)
      ctx.strokeStyle = 'rgba(72,46,32,0.45)'; ctx.lineWidth = 1.2 * z
      ctx.beginPath(); ctx.moveTo(X(ax), yA); ctx.quadraticCurveTo(X((ax + bx) * 0.5), midY, X(bx), yB); ctx.stroke()
      for (let i = 1; i <= 5; i++) {
        const u = i / 6
        const lx = (1 - u) * (1 - u) * X(ax) + 2 * (1 - u) * u * X((ax + bx) * 0.5) + u * u * X(bx)
        const ly = (1 - u) * (1 - u) * yA + 2 * (1 - u) * u * midY + u * u * yB
        const sway = Math.sin(t * 1.9 + i * 1.1 + ax * 0.01) * (2.5 + Math.abs(w.wind(ax)) * 2.5) * z
        const gx = lx + sway, gy = ly + 11 * z
        if (anyLit || night > 0.35) {
          const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, 22 * z)
          glow.addColorStop(0, `rgba(255,190,104,${0.32 + night * 0.25})`)
          glow.addColorStop(1, 'rgba(255,190,104,0)')
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(gx, gy, 22 * z, 0, Math.PI * 2); ctx.fill()
        }
        ctx.fillStyle = anyLit || night > 0.35 ? '#e46c44' : '#e6d8c3'
        ctx.beginPath(); ctx.ellipse(gx, gy, 5.5 * z, 7.5 * z, 0, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = 'rgba(255,240,196,0.55)'
        ctx.beginPath(); ctx.ellipse(gx, gy, 2.4 * z, 5.2 * z, 0, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#5a3622'
        ctx.fillRect(gx - 3.2 * z, gy - 8.5 * z, 6.4 * z, 2 * z)
        ctx.fillRect(gx - 2.6 * z, gy + 6.5 * z, 5.2 * z, 1.8 * z)
      }
    }
    // 零星萤火暖屑
    for (const m of AMBIENT_MOTES) {
      const px = X((m.x + t * 8 * m.s) % WORLD_W)
      if (px < -10 || px > vw + 10) continue
      const py = Y(m.y + Math.sin(t * 1.4 + m.ph) * 14)
      const a = (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 3 + m.ph))) * (0.4 + night * 0.6)
      ctx.fillStyle = `rgba(255,222,138,${a})`
      ctx.beginPath(); ctx.arc(px, py, 2.0 * m.s * z, 0, Math.PI * 2); ctx.fill()
    }
  }

  if (sid === 'onsen' && wy !== null && sl !== null && sr !== null && X(sr) > -40 && X(sl) < vw + 40) {
    // 汤池水面袅袅上升的半透明暖雾蒸气
    for (let i = 0; i < 9; i++) {
      const phase = ((t * 0.22 + i * 0.13) % 1)
      const wx = sl + 35 + ((i * 53) % Math.max(80, sr - sl - 70)) + Math.sin(t * 0.9 + i) * 16
      const px = X(wx)
      const py = Y(wy - 4 - phase * 62)
      const r = (14 + phase * 22) * z
      const a = Math.sin(phase * Math.PI) * (0.22 - night * 0.05)
      const sg = ctx.createRadialGradient(px, py, 0, px, py, r)
      sg.addColorStop(0, `rgba(255,252,248,${a})`)
      sg.addColorStop(1, 'rgba(255,252,248,0)')
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill()
    }
  }

  if (sid === 'cloud') {
    // 高空轻羽 / 柔和纸屑漂浮粒子
    for (const m of AMBIENT_MOTES) {
      const wx = (m.x + t * (16 + w.wind() * 10) * m.s) % WORLD_W
      const px = X(wx < 0 ? wx + WORLD_W : wx)
      if (px < -20 || px > vw + 20) continue
      const py = Y(m.y + Math.sin(t * 1.2 + m.ph) * 18)
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(Math.sin(t * 1.6 + m.ph) * 0.45)
      ctx.fillStyle = `rgba(255,250,242,${0.48 - night * 0.18})`
      ctx.beginPath(); ctx.ellipse(0, 0, 5.2 * m.s * z, 1.8 * m.s * z, 0, 0, Math.PI * 2); ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}

const layerOf = (e: Ent) => has(e, 'cloud') ? 3 : has(e, 'rainbow') || has(e, 'aurora') ? -1 : e.c.move === 'float' || e.c.move === 'fly' ? 2 : e.scenery && (has(e, 'tree') || has(e, 'house') || has(e, 'pine') || isSpecialKind(e, 'lighthouse') || isSpecialKind(e, 'plum')) ? 0 : 1

// ======================= 画活了：手绘剪纸 =======================
let drawingLookup: (id: string) => Drawing | undefined = () => undefined
export const setDrawingLookup = (f: (id: string) => Drawing | undefined) => { drawingLookup = f }
interface Cutout { cv: HTMLCanvasElement; w: number; h: number }
const cutouts = new Map<string, Cutout | null>()
export function cutoutOf(id: string): Cutout | null {
  if (cutouts.has(id)) return cutouts.get(id)!
  const d = drawingLookup(id)
  if (!d || !d.s?.length || typeof document === 'undefined') { cutouts.set(id, null); return null }
  const ar = d.ar || 4 / 3
  const sx = ar >= 1 ? 1 : ar, sy = ar >= 1 ? 1 / ar : 1
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, wmax = 0
  for (const st of d.s) { wmax = Math.max(wmax, st.w); for (let i = 0; i < st.p.length; i += 2) { const x = st.p[i] * sx, y = st.p[i + 1] * sy; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) } }
  const pad = wmax + 26
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad
  const bw = Math.max(40, x1 - x0), bh = Math.max(40, y1 - y0)
  const K = 240 / Math.max(bw, bh)
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(bw * K); cv.height = Math.ceil(bh * K)
  const g = cv.getContext('2d')!
  g.setTransform(K * sx, 0, 0, K * sy, -x0 * K, -y0 * K)
  g.lineCap = 'round'; g.lineJoin = 'round'
  const paths = d.s.map(st => ({ c: st.c, segs: strokePaths(st).map(p => ({ p: new Path2D(p.d), w: p.w })) }))
  g.strokeStyle = '#fbf7ee'
  for (const st of paths) for (const sg of st.segs) { g.lineWidth = sg.w + 24; g.stroke(sg.p) }
  g.strokeStyle = 'rgba(90,60,30,0.10)'
  for (const st of paths) for (const sg of st.segs) { g.lineWidth = sg.w + 27; g.globalCompositeOperation = 'destination-over'; g.stroke(sg.p) }
  g.globalCompositeOperation = 'source-over'
  for (const st of paths) { g.strokeStyle = st.c; for (const sg of st.segs) { g.lineWidth = sg.w; g.stroke(sg.p) } }
  const out = { cv, w: cv.width, h: cv.height }
  cutouts.set(id, out)
  return out
}
export const dropCutout = (id: string) => cutouts.delete(id)
void DRAW_N

function drawCutout(ctx: CanvasRenderingContext2D, art: Cutout, px: number, py: number, H: number, e: Ent, t: number, moving: boolean, flying: boolean, night: number, pokeSx = 1, pokeSy = 1, pokeTilt = 0) {
  const k = H / art.h
  const W = art.w * k
  const ph = t * 8 + e.phase
  const hop = moving ? Math.abs(Math.sin(ph)) * H * 0.07 : flying ? Math.sin(t * 2.4 + e.phase) * H * 0.05 : 0
  const tilt = (moving ? Math.sin(ph) * 0.09 : Math.sin(t * 1.4 + e.phase) * 0.035) + pokeTilt
  const sq = moving ? 1 + Math.sin(ph * 2) * 0.035 : 1 + Math.sin(t * 2 + e.phase) * 0.012
  const pop = e.fold < 1 ? (() => { const x = e.fold; const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2) })() : 1
  if (!flying && e.c.move !== 'float') { ctx.fillStyle = 'rgba(40,30,20,0.14)'; ctx.beginPath(); ctx.ellipse(px, py + 1, W * 0.36 * Math.max(0.2, pop) * pokeSx, 3.5, 0, 0, Math.PI * 2); ctx.fill() }
  ctx.save()
  ctx.translate(px, py - hop)
  ctx.rotate(tilt + (1 - Math.min(1, pop)) * 0.6)
  ctx.scale((e.face < 0 ? -1 : 1) * Math.max(0.01, pop) * pokeSx / sq, Math.max(0.01, pop) * pokeSy * sq)
  if (e.s.glow > 0.3) { ctx.shadowColor = 'rgba(255,220,120,0.9)'; ctx.shadowBlur = 16 * e.s.glow }
  if (e.c.look.ghost) ctx.globalAlpha = 0.6
  ctx.drawImage(art.cv, -W / 2, -H, W, H)
  ctx.shadowBlur = 0
  if (e.s.wet > 0.05) { ctx.globalAlpha = Math.min(0.45, e.s.wet * 0.45); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = '#5d7fa6'; ctx.fillRect(-W / 2, -H, W, H) }
  if (night > 0.1) { ctx.globalAlpha = night * 0.25; ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = '#1d2448'; ctx.fillRect(-W / 2, -H, W, H) }
  ctx.restore()
}

const isSpecialKind = (e: Ent, kind: 'lighthouse' | 'plum' | 'tanghulu' | 'shishi') => {
  const k = e.c.key, nm = e.c.name
  if (kind === 'lighthouse') return k === 'lighthouse' || k === 'w:灯塔' || nm.includes('灯塔') || has(e, 'lighthouse')
  if (kind === 'plum') return k === 'plum' || k === 'w:红梅' || k === 'w:梅花' || nm.includes('红梅') || nm.includes('梅花')
  if (kind === 'tanghulu') return k === 'tanghulu' || k === 'w:冰糖葫芦' || k === 'w:糖葫芦' || nm.includes('糖葫芦')
  return k === 'shishi' || k === 'w:惊鹿' || k === 'w:竹筒惊鹿' || nm.includes('惊鹿')
}

// 特色 v5 纸艺专属叠片绘制（灯塔 / 红梅 / 冰糖葫芦 / 惊鹿）
function drawSpecialPaperEnt(ctx: CanvasRenderingContext2D, e: Ent, px: number, cy: number, sc: number, t: number, night: number, lit: boolean): boolean {
  const kind: 'lighthouse' | 'plum' | 'tanghulu' | 'shishi' | null =
    isSpecialKind(e, 'lighthouse') ? 'lighthouse'
      : isSpecialKind(e, 'plum') ? 'plum'
        : isSpecialKind(e, 'tanghulu') ? 'tanghulu'
          : isSpecialKind(e, 'shishi') ? 'shishi'
            : null
  if (!kind) return false
  ctx.save()
  ctx.translate(px, cy)
  ctx.scale(sc * e.face, sc)
  const dim = night * 0.22
  if (kind === 'lighthouse') {
    ctx.fillStyle = 'rgba(40,30,20,0.16)'
    ctx.beginPath(); ctx.ellipse(0, 2, 26, 4.5, 0, 0, Math.PI * 2); ctx.fill()
    // 礁石底座
    ctx.fillStyle = hsl([214, 14, 46 - dim * 40])
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-18, -12); ctx.lineTo(18, -12); ctx.lineTo(26, 0); ctx.closePath(); ctx.fill()
    // 红白相间纸折塔身
    const bands = [[-14, -12, 14, -30, '#f7f1e6'], [-12, -30, 12, -48, '#c8553d'], [-10, -48, 10, -64, '#f7f1e6'], [-8.5, -64, 8.5, -78, '#c8553d']] as const
    for (const [x0, y0, x1, y1, col] of bands) {
      ctx.fillStyle = col
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 * 0.88, y1); ctx.lineTo(x1 * 0.88, y1); ctx.lineTo(x1, y0); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = 'rgba(60,40,20,0.12)'; ctx.lineWidth = 0.6; ctx.stroke()
    }
    // 灯室与尖顶
    ctx.fillStyle = lit ? '#ffeb9e' : '#dcd6ca'
    ctx.fillRect(-7, -92, 14, 14)
    ctx.fillStyle = '#3c4959'
    ctx.beginPath(); ctx.moveTo(-11, -92); ctx.lineTo(0, -104); ctx.lineTo(11, -92); ctx.closePath(); ctx.fill()
    ctx.restore()
    return true
  }
  if (kind === 'plum') {
    ctx.fillStyle = 'rgba(40,30,20,0.13)'
    ctx.beginPath(); ctx.ellipse(0, 2, 22, 3.5, 0, 0, Math.PI * 2); ctx.fill()
    // 苍劲剪纸梅枝
    ctx.strokeStyle = hsl([22, 26, 28 - dim * 15])
    ctx.lineWidth = 6; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6, -28, 4, -52); ctx.stroke()
    ctx.lineWidth = 3.5
    ctx.beginPath(); ctx.moveTo(-2, -30); ctx.quadraticCurveTo(-24, -40, -32, -56); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(2, -42); ctx.quadraticCurveTo(22, -52, 30, -68); ctx.stroke()
    // 朱砂红梅瓣 + 轻雪点
    const sway = Math.sin(t * 1.4 + e.phase) * 1.4
    const buds = [[-30, -56], [-18, -46], [-10, -62], [4, -56], [16, -54], [28, -68], [18, -72], [-4, -74]]
    for (let i = 0; i < buds.length; i++) {
      const [bx, by] = buds[i]
      ctx.fillStyle = i % 2 === 0 ? '#d85c6b' : '#e67d8b'
      ctx.beginPath(); ctx.arc(bx + sway, by, 5.2, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#fce7b2'
      ctx.beginPath(); ctx.arc(bx + sway, by, 1.5, 0, Math.PI * 2); ctx.fill()
      if (i % 3 === 0) {
        ctx.fillStyle = 'rgba(250,252,255,0.85)'
        ctx.beginPath(); ctx.ellipse(bx + sway, by - 4, 3.6, 1.7, 0, 0, Math.PI * 2); ctx.fill()
      }
    }
    ctx.restore()
    return true
  }
  if (kind === 'tanghulu') {
    ctx.fillStyle = 'rgba(40,30,20,0.12)'
    ctx.beginPath(); ctx.ellipse(0, 1.5, 11, 2.5, 0, 0, Math.PI * 2); ctx.fill()
    // 竹签
    ctx.strokeStyle = '#b98b54'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -54); ctx.stroke()
    // 三颗红彤彤冰糖山楂 + 晶亮糖衣高光
    for (const yy of [-20, -33, -46]) {
      ctx.fillStyle = '#d14348'
      ctx.beginPath(); ctx.arc(0, yy, 7.6, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = 'rgba(255,244,225,0.65)'; ctx.lineWidth = 1.2; ctx.stroke()
      ctx.fillStyle = 'rgba(255,252,245,0.85)'
      ctx.beginPath(); ctx.ellipse(-2.5, yy - 2.5, 2.2, 1.1, -0.5, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
    return true
  }
  if (kind === 'shishi') {
    // 温泉竹筒惊鹿（随敲响微倾）
    ctx.fillStyle = 'rgba(40,30,20,0.12)'
    ctx.beginPath(); ctx.ellipse(0, 1.5, 18, 3, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#6f8e56'
    ctx.fillRect(-3, -24, 6, 24)
    const knock = e.bubble?.text === '笃——' ? 0.35 : -0.18 + Math.sin(t * 0.9) * 0.05
    ctx.save()
    ctx.translate(0, -18)
    ctx.rotate(knock)
    ctx.fillStyle = '#84a664'
    ctx.fillRect(-18, -4.5, 36, 9)
    ctx.strokeStyle = '#536d3d'; ctx.lineWidth = 1.2; ctx.strokeRect(-18, -4.5, 36, 9)
    ctx.restore()
    ctx.restore()
    return true
  }
  ctx.restore()
  return false
}

function drawEnt(ctx: CanvasRenderingContext2D, w: World, e: Ent, px: number, py: number, z: number, t: number, night: number, sel: boolean, starEnt: Ent | undefined, reduce: boolean) {
  const sc = (e.r / 42) * z
  const moving = e.tx !== null && Math.abs((e.tx ?? e.x) - e.x) > 4 && !e.s.asleep && e.c.move !== 'static'
  const flying = e.c.move === 'fly' || e.s.fly || e.flyT > 0
  const bob = e.c.move === 'float' ? Math.sin(t * 0.8 + e.phase) * 3 * z : flying ? Math.sin(t * 3 + e.phase) * 2 * z : 0
  const paper: HSL = e.note ? [e.c.look.h, Math.min(40, e.c.look.s), 94] : [40, 30, 95]
  let cy = py + bob
  if (has(e, 'cloud') || has(e, 'sun') || has(e, 'moon') || has(e, 'planet')) cy = py + e.r * 0.4 * z

  // 戳一戳弹性果冻回弹（380ms 阻尼正弦 squash & stretch）
  const pokeElapsed = w.t - e.lastPokeT
  let pokeSx = 1, pokeSy = 1, pokeTilt = 0
  if (!reduce && pokeElapsed >= 0 && pokeElapsed < 0.42) {
    const k = pokeElapsed / 0.42
    const wave = Math.sin(k * Math.PI * 2.5) * Math.exp(-k * 3.8)
    pokeSx = 1 + wave * 0.24
    pokeSy = 1 - wave * 0.22
    pokeTilt = Math.sin(k * Math.PI * 2) * (1 - k) * 0.14
    // 柔暖纸圈波纹反馈
    ctx.save()
    ctx.strokeStyle = `rgba(200,85,61,${0.48 * (1 - k)})`
    ctx.lineWidth = 1.6 * z
    ctx.beginPath()
    ctx.ellipse(px, cy - e.r * 0.55 * z, e.r * (0.9 + k * 0.9) * z, e.r * (0.65 + k * 0.7) * z, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 星愿/流星划过：在天际拉出柔和纸屑流光尾迹，地面小纸人仰头望星
  if (has(e, 'meteor') || (e.generated && has(e, 'star') && e.age < 10)) {
    ctx.save()
    const isMeteor = has(e, 'meteor')
    const tailLen = (isMeteor ? 115 : 68) * z
    const dx = isMeteor ? -tailLen : -e.vx * 0.35 * z - 18 * z
    const dy = isMeteor ? -24 * z : -48 * z
    const tg = ctx.createLinearGradient(px, cy - 8 * z, px + dx, cy + dy)
    tg.addColorStop(0, 'rgba(255,236,162,0.85)')
    tg.addColorStop(0.55, 'rgba(255,212,138,0.32)')
    tg.addColorStop(1, 'rgba(255,212,138,0)')
    ctx.strokeStyle = tg
    ctx.lineWidth = (isMeteor ? 5.5 : 3.5) * z
    ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(px, cy - 8 * z); ctx.lineTo(px + dx, cy + dy); ctx.stroke()
    // 尾迹纸屑星点
    for (let i = 1; i <= 4; i++) {
      const f = i / 5
      ctx.fillStyle = `rgba(255,244,196,${0.75 * (1 - f)})`
      star4(ctx, px + dx * f + Math.sin(t * 8 + i) * 3 * z, cy + dy * f - 4 * z, (3.2 - f * 1.8) * z)
    }
    ctx.restore()
  }

  const gaze = starEnt && !e.scenery && !e.s.asleep && e !== starEnt && Math.abs(e.x - starEnt.x) < 420 ? 1 : 0

  if (sel) {
    ctx.strokeStyle = 'rgba(200,85,61,0.82)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.6
    ctx.beginPath(); ctx.ellipse(px, py - e.r * 0.6 * z, e.r * 1.3 * z, e.r * 1.1 * z, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([])
  }

  const isCloud = has(e, 'cloud')
  const lamp = isLamp(e)
  const lit = lamp ? isLitLight(e) : (e.s.lit || night > 0.4)
  const unlitLamp = lamp && !isLitLight(e)
  const glow = unlitLamp ? 0 : Math.max(e.s.glow, (lamp ? (lit ? 0.85 : 0) : (e.s.lit && !has(e, 'house') ? 0.7 : 0)), e.s.burning)
  const look = isCloud ? { ...e.c.look, l: e.c.look.l * (1 - clamp(e.s.water - 0.2) * 0.35) } : e.c.look
  const art = e.note?.alive ? cutoutOf(e.note.id) : null

  if (art) {
    drawCutout(ctx, art, px, cy, e.r * z * 2.1, e, t, moving, flying, night, pokeSx, pokeSy, pokeTilt)
  } else if (!drawSpecialPaperEnt(ctx, e, px, cy, sc, t, night, lit)) {
    drawFold(ctx, e.c.body, look, px, cy, {
      t: t + e.phase, fold: e.fold, face: e.face, scale: sc, wet: e.s.wet, frozen: e.s.frozen, scorch: e.s.scorch, snowy: e.s.snowy, tint: e.s.tint,
      glow, ghost: e.c.look.ghost, moving, flying, stage: e.s.stage, open: e.open,
      paper, shadow: !flying && e.c.move !== 'float' && !isCloud, shadowSkew: Math.cos(w.dayFrac * Math.PI * 2) * 0.55, night: night * 0.8, lit, unlitLamp,
      spin: has(e, 'wind_turn') ? (e.s.glow > 0.5 ? 6 : Math.abs(w.wind(e.x)) * 2) : 0.6,
      alpha: e.generated && e.life < Infinity ? clamp((e.life - e.age) / 5) : 1,
      sx: pokeSx, sy: pokeSy, tilt: pokeTilt, gaze,
    })
  }

  if (e.s.burning > 0) for (let k = 0; k < 3; k++) drawFold(ctx, 'flame', { h: 20, s: 90, l: 55 }, px + (k - 1) * e.r * 0.4 * z, cy - e.r * 0.3 * z, { t: t * 1.3 + k, scale: sc * 0.6, shadow: false })
  // 难过的小乌云
  if (e.sadCloud) drawFold(ctx, 'cloud', { h: 220, s: 10, l: 60 }, px, cy - e.r * 2.7 * z, { t, scale: sc * 0.38, shadow: false })
  // 睡觉
  if (e.s.asleep) { ctx.fillStyle = 'rgba(60,70,110,0.8)'; ctx.font = `${12 * z}px "LXGW WenKai Screen", serif`; const k = (t * 0.6 + e.phase) % 1; ctx.globalAlpha = 1 - k; ctx.fillText('z', px + e.r * 0.5 * z + k * 10 * z, cy - e.r * 1.6 * z - k * 18 * z); ctx.globalAlpha = 1 }
  // 纸笺印记（带八音盒旋律或回折羁绊微记）
  if (e.note) {
    const mine = e.note.mine
    const sx0 = px + (e.face > 0 ? -1 : 1) * e.r * 0.55 * z, sy0 = cy - e.r * 1.9 * z - (has(e, 'cloud') ? -e.r * z : 0)
    ctx.fillStyle = mine ? 'rgba(200,85,61,0.92)' : 'rgba(62,107,110,0.92)'
    roundRect(ctx, sx0 - 6.5 * z, sy0 - 6.5 * z, 13 * z, 13 * z, 2.2 * z); ctx.fill()
    ctx.fillStyle = '#fbf6ee'; ctx.font = `${8.5 * z}px "LXGW WenKai Screen", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText((e.note.author || '?').slice(0, 1), sx0, sy0 + 0.5 * z)
    if (e.note.melody && e.note.melody.length > 0) {
      ctx.fillStyle = 'rgba(212,150,42,0.95)'
      ctx.font = `bold ${9.5 * z}px serif`
      ctx.fillText('♪', sx0 + 10.5 * z, sy0 - 2 * z)
    }
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic'
  } else if (has(e, 'duet_keepsake')) {
    // 双人合折信物金印小冠
    const sy0 = cy - e.r * 1.85 * z
    ctx.save()
    ctx.fillStyle = 'rgba(212,152,46,0.92)'
    roundRect(ctx, px - 12 * z, sy0 - 6 * z, 24 * z, 12 * z, 6 * z); ctx.fill()
    ctx.fillStyle = '#fffaf0'; ctx.font = `${7.8 * z}px "LXGW WenKai Screen", serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('合折', px, sy0 + 0.4 * z)
    ctx.restore()
  }
  // 宣纸对话小签（带小尾巴和柔和纸影）
  if (e.bubble) {
    const txt = e.bubble.text
    ctx.save()
    ctx.font = `${12 * z}px "LXGW WenKai Screen", serif`
    const tw = ctx.measureText(txt).width + 16 * z
    const bh = 21 * z
    const bx = px - tw / 2, by = cy - e.r * 2.35 * z - 25 * z
    ctx.shadowColor = 'rgba(60,40,20,0.18)'; ctx.shadowBlur = 8 * z; ctx.shadowOffsetY = 2 * z
    ctx.fillStyle = 'rgba(252,248,239,0.96)'; ctx.strokeStyle = 'rgba(130,96,62,0.28)'; ctx.lineWidth = 1
    roundRect(ctx, bx, by, tw, bh, 7 * z); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.stroke()
    // 气泡小三角尖
    ctx.beginPath()
    ctx.moveTo(px - 3.5 * z, by + bh); ctx.lineTo(px, by + bh + 4.5 * z); ctx.lineTo(px + 3.5 * z, by + bh)
    ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#2b2a28'; ctx.fillText(txt, bx + 8 * z, by + 14.5 * z)
    ctx.restore()
  }
}

function drawParticle(ctx: CanvasRenderingContext2D, w: World, p: Particle, X: (x: number) => number, Y: (y: number) => number, z: number, t: number) {
  const px = X(p.x), py = Y(p.y)
  const a = clamp(p.life / p.max * 2)
  switch (p.k) {
    case 'rain': case 'drip': ctx.strokeStyle = `rgba(120,160,210,${0.75 * a})`; ctx.lineWidth = 1.4 * z; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - w.wind(p.x) * 3 * z, py - 9 * z); ctx.stroke(); break
    case 'snow': ctx.fillStyle = `rgba(255,255,255,${0.9 * a})`; star4(ctx, px, py, 2.6 * z); break
    case 'sound': { const r = (p.r ?? 0) * z; ctx.strokeStyle = `rgba(200,85,61,${0.45 * a})`; ctx.lineWidth = 1.4; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(px, py, Math.max(1, r - k * 14 * z), -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke() } ctx.fillStyle = `rgba(200,85,61,${0.6 * a})`; ctx.font = `${12 * z}px serif`; ctx.fillText('♪', px + r * 0.6, py - r * 0.4); break }
    case 'scent': ctx.strokeStyle = `rgba(232,150,160,${0.5 * a})`; ctx.lineWidth = 1.3 * z; ctx.beginPath(); ctx.moveTo(px - 5 * z, py); ctx.quadraticCurveTo(px, py - 6 * z, px + 5 * z, py); ctx.quadraticCurveTo(px + 9 * z, py + 5 * z, px + 13 * z, py); ctx.stroke(); break
    case 'heart': ctx.fillStyle = `rgba(226,98,110,${0.85 * a})`; heart(ctx, px, py, 6 * z); break
    case 'spark': ctx.fillStyle = `rgba(255,${150 + Math.random() * 80},60,${a})`; ctx.fillRect(px - 1.5 * z, py - 1.5 * z, 3 * z, 3 * z); break
    case 'steam': ctx.fillStyle = `rgba(255,255,255,${0.32 * a})`; ctx.beginPath(); ctx.arc(px, py, (6 + (1 - p.life / p.max) * 10) * z, 0, Math.PI * 2); ctx.fill(); break
    case 'magic': ctx.fillStyle = `hsla(${(p.x * 3 + t * 100) % 360},90%,72%,${a})`; star4(ctx, px, py, (3 + Math.sin(t * 10 + p.x) * 1.5) * z); break
    case 'seed': case 'pollen': ctx.fillStyle = `rgba(255,255,250,${0.9 * a})`; ctx.beginPath(); ctx.arc(px, py, 2 * z, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(255,255,250,${0.6 * a})`; ctx.lineWidth = 0.6; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(k * 1.25) * 5 * z, py + Math.sin(k * 1.25) * 5 * z - 2); ctx.stroke() } break
    case 'petal': ctx.fillStyle = `rgba(240,170,185,${0.9 * a})`; ctx.beginPath(); ctx.ellipse(px, py, 3.5 * z, 2 * z, t * 2 + p.x, 0, Math.PI * 2); ctx.fill(); break
    case 'ash': ctx.fillStyle = `rgba(90,90,90,${0.7 * a})`; ctx.fillRect(px, py, 2 * z, 2 * z); break
    case 'bubble': ctx.strokeStyle = `rgba(255,255,255,${0.7 * a})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(px, py, 3 * z, 0, Math.PI * 2); ctx.stroke(); break
    case 'ripple': { const k = 1 - p.life / p.max; ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - k)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(px, py, (4 + k * 22) * z, (1 + k * 4) * z, 0, 0, Math.PI * 2); ctx.stroke(); break }
    case 'bolt': { ctx.strokeStyle = `rgba(255,245,160,${a})`; ctx.lineWidth = 3 * z; ctx.shadowColor = 'rgba(255,240,150,0.9)'; ctx.shadowBlur = 14; ctx.beginPath(); const tx = X(p.vx), ty = Y(p.vy); ctx.moveTo(px, py); for (let k = 1; k < 7; k++) { const f = k / 7; ctx.lineTo(px + (tx - px) * f + (Math.random() - 0.5) * 24 * z, py + (ty - py) * f) } ctx.lineTo(tx, ty); ctx.stroke(); ctx.shadowBlur = 0; break }
    case 'confetti': ctx.fillStyle = `hsla(${(p.x * 7) % 360},80%,62%,${a})`; ctx.save(); ctx.translate(px, py); ctx.rotate(t * 6 + p.x); ctx.fillRect(-3 * z, -1.5 * z, 6 * z, 3 * z); ctx.restore(); break
    case 'wind': ctx.strokeStyle = `rgba(255,255,255,${0.55 * a})`; ctx.lineWidth = 1.3 * z; ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px - p.vx * 0.05 * z, py - 6 * z, px - p.vx * 0.12 * z, py); ctx.stroke(); break
    case 'light': ctx.fillStyle = `rgba(255,236,170,${0.25 * a})`; ctx.fillRect(px - 2 * z, py, 4 * z, 40 * z); break
    case 'cold': ctx.fillStyle = `rgba(190,225,255,${0.9 * a})`; star4(ctx, px, py, 3 * z); break
  }
}

/** 绘制慢递在途的折纸信鸽（衔着朱印小信封掠过天际） */
function drawTransitPigeon(ctx: CanvasRenderingContext2D, w: World, vw: number, vh: number, z: number, t: number, night: number) {
  const span = vw + 220
  const u = ((t * 28) % span) / span
  const px = -110 + u * span
  const py = Math.max(58, vh * 0.17) + Math.sin(t * 2.1) * 11 * z
  ctx.save()
  // 轻柔尾迹星尘
  for (let i = 1; i <= 4; i++) {
    const tx = px - i * 16 * z
    const ty = py + Math.sin(t * 2.1 - i * 0.45) * 5 * z
    ctx.fillStyle = night > 0.4 ? `rgba(255,232,175,${0.42 - i * 0.08})` : `rgba(200,85,61,${0.32 - i * 0.06})`
    star4(ctx, tx, ty, (3.2 - i * 0.45) * z)
  }
  // 折纸白鸽（复用 crane 折法）
  drawFold(ctx, 'crane', { h: 38, s: 24, l: 96 }, px, py, {
    t: t * 1.35, fold: 1, face: 1, scale: 0.78 * z, flying: true, shadow: false, glow: night * 0.45,
  })
  // 鸽喙下悬挂的一封迷你朱印慢递信
  const lx = px + 8 * z, ly = py + 11 * z + Math.sin(t * 4) * 1.5 * z
  ctx.save()
  ctx.translate(lx, ly)
  ctx.rotate(Math.sin(t * 3.2) * 0.12)
  ctx.fillStyle = '#fbf4e6'
  ctx.strokeStyle = 'rgba(140,95,60,0.45)'
  ctx.lineWidth = 1
  roundRect(ctx, -7 * z, -5 * z, 14 * z, 10 * z, 1.5 * z); ctx.fill(); ctx.stroke()
  ctx.fillStyle = 'rgba(200,85,61,0.92)'
  ctx.beginPath(); ctx.arc(0, 0, 2.3 * z, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  // 宣纸小签预告
  const label = w.transitCount > 1
    ? `慢递飞鸽 ×${w.transitCount}${w.transitEta ? ' · ' + w.transitEta : ''}`
    : `慢递在途${w.transitEta ? ' · ' + w.transitEta : ''}`
  ctx.font = `${10.5 * z}px "LXGW WenKai Screen", serif`
  const tw = ctx.measureText(label).width + 12 * z
  const bx = px - tw / 2, by = py - 30 * z
  ctx.fillStyle = 'rgba(251,247,238,0.88)'
  ctx.strokeStyle = 'rgba(200,85,61,0.28)'
  ctx.lineWidth = 1
  roundRect(ctx, bx, by, tw, 17 * z, 8.5 * z); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#7a4b3a'
  ctx.fillText(label, bx + 6 * z, by + 12 * z)
  ctx.restore()
}

/** 绘制回折一封·两相羁绊的朱砂细红线（O(N) 索引，跳过视口外连线） */
function drawBondRibbons(ctx: CanvasRenderingContext2D, w: World, X: (x: number) => number, Y: (y: number) => number, z: number, t: number, vw: number, selId?: number | null) {
  const byNoteId = new Map<string, Ent>()
  for (const e of w.ents) if (e.note && !e.inside) byNoteId.set(e.note.id, e)
  if (byNoteId.size < 2) return
  ctx.save()
  const drawn = new Set<string>()
  for (const a of byNoteId.values()) {
    const targetId = a.note?.replyToId
    if (!targetId) continue
    const b = byNoteId.get(targetId)
    if (!b || b === a || !areBonded(a, b)) continue
    const pairKey = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`
    if (drawn.has(pairKey)) continue
    drawn.add(pairKey)
    const dist = Math.abs(a.x - b.x)
    const focused = selId === a.id || selId === b.id
    if (dist > 420 && !focused) continue
    const ax = X(a.x), bx = X(b.x)
    if (Math.max(ax, bx) < -80 || Math.min(ax, bx) > vw + 80) continue
    const alpha = focused ? 0.85 : clamp(1 - (dist - 120) / 300) * 0.68
    if (alpha <= 0.04) continue
    const ay = Y(a.y - a.r * 0.75)
    const by = Y(b.y - b.r * 0.75)
    const mx = (ax + bx) / 2
    const sag = Math.min(36 * z, dist * 0.08 * z) + Math.sin(t * 2.2 + a.id) * 3.5 * z
    const my = Math.max(ay, by) + sag
    ctx.strokeStyle = `rgba(200,85,61,${alpha})`
    ctx.lineWidth = (focused ? 1.8 : 1.3) * z
    ctx.setLineDash([5 * z, 3.5 * z])
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.quadraticCurveTo(mx, my, bx, by)
    ctx.stroke()
    ctx.setLineDash([])
    // 中点同心小纸结
    const kx = 0.25 * ax + 0.5 * mx + 0.25 * bx
    const ky = 0.25 * ay + 0.5 * my + 0.25 * by
    ctx.fillStyle = `rgba(200,85,61,${Math.min(0.95, alpha + 0.15)})`
    heart(ctx, kx, ky, 4.2 * z)
  }
  ctx.restore()
}

function drawThreads(ctx: CanvasRenderingContext2D, w: World, X: (x: number) => number, Y: (y: number) => number, z: number, t: number) {
  // 克制画线：同屏最多显示最近 2 条活跃连锁、每条只连最后 4 个去重节点，4.2s 平滑淡出，避免红线织网杂乱
  const active = w.chains
    .filter(ch => (w.t - ch.last) <= 4.2 && ch.events.length >= 2)
    .sort((a, b) => b.last - a.last)
    .slice(0, 2)
  const seenPairs = new Set<string>()
  active.forEach((ch, rank) => {
    const age = w.t - ch.last
    const allNodes: Ent[] = []
    for (const ev of ch.events) {
      for (const id of ev.ids) {
        const e = w.get(id)
        if (e && !e.inside && allNodes[allNodes.length - 1] !== e) allNodes.push(e)
      }
    }
    const nodes = allNodes.slice(-4)
    if (nodes.length < 2) return
    const a = clamp(1 - age / 4.2) * (rank === 0 ? 1 : 0.52)
    ctx.save()
    ctx.strokeStyle = `rgba(200,72,54,${0.54 * a})`
    ctx.lineWidth = (rank === 0 ? 1.35 : 0.95) * z
    ctx.setLineDash([5 * z, 4 * z])
    ctx.beginPath()
    let drawn = false
    for (let i = 1; i < nodes.length; i++) {
      const p0 = nodes[i - 1], e = nodes[i]
      const pk = p0.id < e.id ? `${p0.id}:${e.id}` : `${e.id}:${p0.id}`
      if (seenPairs.has(pk)) continue
      seenPairs.add(pk)
      const x0 = X(p0.x), y0 = Y(p0.y - p0.r * 0.8), px = X(e.x), py = Y(e.y - e.r * 0.8)
      const qx = (x0 + px) / 2, qy = Math.max(y0, py) + 22 * z + Math.sin(t * 2 + i) * 3 * z
      ctx.moveTo(x0, y0)
      ctx.quadraticCurveTo(qx, qy, px, py)
      drawn = true
    }
    if (drawn) ctx.stroke()
    ctx.setLineDash([])
    if (rank === 0) {
      const last = nodes[nodes.length - 1]
      const n = ch.events.filter(e => e.rule !== 'root').length
      if (n >= 2) {
        const lx = X(last.x) + 14 * z, ly = Y(last.y - last.r * 2) - 10 * z
        ctx.font = `bold ${12.5 * z}px "LXGW WenKai Screen", serif`
        ctx.fillStyle = `rgba(251,247,238,${0.9 * a})`; roundRect(ctx, lx - 5 * z, ly - 13 * z, 60 * z, 18 * z, 5 * z); ctx.fill()
        ctx.fillStyle = `rgba(181,73,58,${a})`; ctx.fillText(`连锁 ×${n}`, lx, ly)
      }
    }
    ctx.restore()
  })
}

export function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.3, y - r * 0.3); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.3, y + r * 0.3); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.3, y + r * 0.3); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.3, y - r * 0.3); ctx.closePath(); ctx.fill()
}
export function heart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.6, y - r * 1.2, x, y - r * 0.4); ctx.bezierCurveTo(x + r * 0.6, y - r * 1.2, x + r * 1.4, y - r * 0.1, x, y + r * 0.9); ctx.fill()
}
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
