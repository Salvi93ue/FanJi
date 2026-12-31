// 凡几 · 程序化折纸造型
// 每个身体由若干多边形组成，渲染时把每个多边形拆成“扇形三角面”，按朝向打光，看起来就是折出来的纸。
// 坐标：脚底在 y=0，向上为负，身体大约 80 宽。
import type { Look } from './types'
import { EXTRA_SHAPES } from './shapesExtra'

export type Role = 'm' | 'a' | 'd' | 'l' | 'w' | 'k' | 'o' | 'y' | 'r' | 'g' | 'b' | 'sky' | 'pink' | 'gray' | 'glow'
export interface Poly { role: Role; pts: number[]; part?: 'wing' | 'tail' | 'leg' | 'leg2' | 'head' | 'spin' | 'flame' | 'eye' | 'canopy'; flat?: boolean; pivot?: [number, number] }

const circ = (cx: number, cy: number, r: number, n = 8, rot = 0, ry = r) => {
  const p: number[] = []
  for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; p.push(cx + Math.cos(a) * r, cy + Math.sin(a) * ry) }
  return p
}
const rect = (x: number, y: number, w: number, h: number) => [x, y, x + w, y, x + w, y + h, x, y + h]
const P = (role: Role, pts: number[], part?: Poly['part'], extra: Partial<Poly> = {}): Poly => ({ role, pts, part, ...extra })
const eye = (x: number, y: number, r = 2.6) => P('k', circ(x, y, r, 6), 'eye', { flat: true })

function quad(look: Look): Poly[] {
  const o: Poly[] = []
  const neckLong = look.neck === 'long'
  const big = look.ear === 'big'
  // 后腿、前腿
  o.push(P('d', [-24, -12, -15, -12, -16, 0, -23, 0], 'leg2'))
  o.push(P('d', [13, -12, 21, -12, 20, 0, 14, 0], 'leg'))
  // 身体
  o.push(P('m', [-31, -24, 0, -30, 24, -27, 27, -11, 0, -9, -28, -9]))
  // 尾巴
  const tails: Record<string, number[]> = {
    curl: [-29, -22, -42, -38, -34, -40, -30, -28], long: [-29, -20, -52, -26, -54, -20, -29, -15], bushy: [-28, -22, -50, -34, -56, -20, -40, -12, -28, -13],
    puff: [-29, -22, -38, -27, -38, -16, -29, -14], thin: [-29, -18, -50, -10, -50, -7, -29, -14], tuft: [-29, -20, -44, -12, -50, -16, -46, -6],
    stub: [-29, -22, -35, -25, -34, -18],
  }
  if (look.tail && look.tail !== 'none') o.push(P(look.tail === 'puff' ? 'w' : 'm', tails[look.tail] || tails.stub, 'tail', { pivot: [-29, -20] }))
  // 脖子与头
  const hx = neckLong ? 34 : 26, hy = neckLong ? -78 : -40
  if (neckLong) o.push(P('m', [16, -26, 26, -30, 38, -72, 30, -74]))
  if (look.neck === 'mane') o.push(P('a', circ(hx - 2, hy + 2, 19, 9), 'head'))
  o.push(P('m', [hx - 12, hy + 10, hx - 4, hy - 10, hx + 12, hy - 8, hx + 14, hy + 6, hx + 2, hy + 14], 'head'))
  const sn = look.snout
  if (sn === 'long') o.push(P('l', [hx + 10, hy - 2, hx + 26, hy + 6, hx + 22, hy + 12, hx + 10, hy + 10], 'head'))
  else if (sn === 'trunk') o.push(P('m', [hx + 10, hy - 2, hx + 20, hy + 6, hx + 22, hy + 26, hx + 16, hy + 28, hx + 14, hy + 10], 'head'))
  else if (sn === 'pig') o.push(P('pink', circ(hx + 15, hy + 4, 6, 6), 'head'))
  else o.push(P('l', [hx + 10, hy - 2, hx + 19, hy + 5, hx + 10, hy + 11], 'head'))
  o.push(P('k', circ(hx + (sn === 'long' ? 25 : sn === 'trunk' ? 0 : 19), hy + 5, 2.2, 5), 'head', { flat: true }))
  // 耳朵
  const ears: Record<string, number[][]> = {
    point: [[hx - 8, hy - 6, hx - 6, hy - 22, hx + 2, hy - 9], [hx + 1, hy - 9, hx + 6, hy - 24, hx + 10, hy - 8]],
    long: [[hx - 8, hy - 6, hx - 10, hy - 36, hx - 2, hy - 8], [hx - 1, hy - 8, hx + 2, hy - 38, hx + 6, hy - 8]],
    floppy: [[hx - 9, hy - 6, hx - 15, hy + 14, hx - 4, hy + 4]],
    round: [[...circ(hx - 6, hy - 9, 5, 6)], [...circ(hx + 6, hy - 10, 5, 6)]],
    horn: [[hx + 2, hy - 8, hx + 8, hy - 34, hx + 7, hy - 8]],
    big: [[hx - 4, hy - 8, hx - 26, hy - 2, hx - 24, hy + 22, hx - 4, hy + 12]],
    tuft: [[hx - 6, hy - 8, hx - 8, hy - 18, hx - 1, hy - 9]],
  }
  for (const e of ears[look.ear || 'point'] || []) o.push(P(look.ear === 'horn' ? 'y' : big ? 'd' : 'd', e, 'head'))
  if (look.neck === 'antler') { o.push(P('b', [hx - 4, hy - 8, hx - 12, hy - 30, hx - 4, hy - 24, hx - 2, hy - 34, hx + 1, hy - 9], 'head')); o.push(P('b', [hx + 4, hy - 9, hx + 8, hy - 32, hx + 12, hy - 26, hx + 18, hy - 30, hx + 7, hy - 8], 'head')) }
  o.push(eye(hx + 4, hy - 1))
  // 花纹
  if (look.pattern === 'stripe') for (const sx of [-18, -6, 6]) o.push(P('k', [sx, -29, sx + 4, -29, sx + 1, -16], undefined, { flat: true }))
  if (look.pattern === 'spot') for (const [sx, sy] of [[-16, -20], [2, -22], [14, -16]]) o.push(P('a', circ(sx, sy, 4, 5), undefined, { flat: true }))
  if (look.pattern === 'panda') { o.push(P('k', [-31, -24, -10, -28, -12, -9, -28, -9])); o.push(P('k', circ(hx + 4, hy - 1, 5, 6), 'head')); o.push(P('w', circ(hx + 5, hy - 2, 1.6, 5), 'head', { flat: true })) }
  if (look.pattern === 'wool') for (const [sx, sy] of [[-20, -26], [-6, -30], [8, -28], [18, -24], [-12, -18], [4, -18]]) o.push(P('w', circ(sx, sy, 7, 6)))
  if (look.pattern === 'spike') for (const sx of [-24, -14, -4, 6]) o.push(P('a', [sx, -27, sx + 5, -40, sx + 10, -28]))
  return o
}

function bird(look: Look, crane = false): Poly[] {
  if (crane) return [
    P('d', [-4, -26, 30, -48, 10, -22], 'wing', { pivot: [0, -26] }),
    P('m', [-30, -22, 0, -36, 24, -22, 0, -12]),
    P('l', [-30, -22, -46, -40, -20, -22]),
    P('m', [18, -24, 30, -58, 26, -24]),
    P('m', [28, -56, 30, -60, 42, -50, 30, -54], 'head'),
    P('w', [-2, -28, -26, -60, 16, -24], 'wing', { pivot: [0, -26] }),
  ]
  const o: Poly[] = []
  const longNeck = look.neck === 'long'
  o.push(P('o', [-4, -8, -6, 0], 'leg', { flat: true }))
  o.push(P('o', [4, -8, 4, 0], 'leg2', { flat: true }))
  const tails: Record<string, number[]> = {
    short: [-20, -20, -32, -26, -30, -16], long: [-20, -20, -46, -30, -44, -22, -20, -16], fan: [-18, -22, -34, -34, -38, -20, -32, -10, -18, -14],
    fork: [-18, -20, -40, -30, -30, -20, -40, -12, -18, -15], peacock: [-16, -26, -40, -64, -62, -40, -60, -12, -30, -6, -16, -12],
  }
  const t = tails[look.tail || 'short'] || tails.short
  o.push(P(look.tail === 'peacock' ? 'a' : 'd', t, 'tail', { pivot: [-18, -18] }))
  if (look.tail === 'peacock') for (const [sx, sy] of [[-40, -46], [-52, -30], [-46, -16]]) o.push(P('y', circ(sx, sy, 4, 6), 'tail', { flat: true }))
  o.push(P('m', [-22, -18, -4, -30, 14, -26, 18, -14, 4, -6, -14, -8]))
  if (look.pattern === 'tux') o.push(P('w', [-2, -22, 14, -24, 16, -12, 4, -6, -6, -10]))
  const hx = longNeck ? 22 : 14, hy = longNeck ? -50 : -30
  if (longNeck) o.push(P('m', [10, -24, 18, -26, 26, -48, 18, -50]))
  o.push(P('m', circ(hx, hy, 9, 7), 'head'))
  o.push(P('o', [hx + 7, hy - 3, hx + 17, hy + 1, hx + 7, hy + 3], 'head'))
  if (look.ear === 'tuft') { o.push(P('d', [hx - 7, hy - 4, hx - 8, hy - 15, hx - 2, hy - 7], 'head')); o.push(P('d', [hx + 2, hy - 7, hx + 6, hy - 16, hx + 6, hy - 5], 'head')) }
  o.push(eye(hx + 3, hy - 2, 2.2))
  o.push(P('l', [-12, -22, 8, -26, -16, -44], 'wing', { pivot: [-2, -24] }))
  return o
}

function fish(look: Look, whale = false): Poly[] {
  if (whale) return [
    P('d', [-44, -24, -66, -42, -58, -24, -66, -8], 'tail', { pivot: [-44, -24] }),
    P('m', [-46, -22, -20, -46, 20, -46, 46, -28, 40, -10, -20, -6]),
    P('l', [-30, -14, 30, -12, 40, -10, -20, -6]),
    P('d', [-4, -14, 10, -2, 14, -16]),
    P('k', circ(28, -28, 2.6, 6), 'eye', { flat: true }),
  ]
  const fan = look.tail === 'fan'
  return [
    P('d', fan ? [-18, -20, -40, -36, -34, -20, -40, -4] : [-18, -20, -34, -32, -30, -20, -34, -8], 'tail', { pivot: [-18, -20] }),
    P('m', [-20, -20, 0, -34, 22, -22, 0, -20]),
    P('l', [-20, -20, 0, -20, 22, -22, 0, -8]),
    P('a', [-6, -32, 4, -42, 8, -31]),
    ...(look.pattern === 'spot' ? [P('w', circ(-4, -24, 4, 5), undefined, { flat: true }), P('w', circ(8, -16, 3, 5), undefined, { flat: true })] : []),
    eye(12, -24, 2.2),
  ]
}

const LEAF = (x: number, y: number, a: number, s = 1, role: Role = 'g') => {
  const c = Math.cos(a), si = Math.sin(a)
  const pts = [0, 0, 6, -6, 16, 0, 6, 5].map((v, i) => i % 2 === 0 ? v * s : v * s)
  const out: number[] = []
  for (let i = 0; i < pts.length; i += 2) out.push(x + pts[i] * c - pts[i + 1] * si, y + pts[i] * si + pts[i + 1] * c)
  return P(role, out)
}
const petals = (cx: number, cy: number, r: number, n: number, role: Role = 'm') => {
  const o: Poly[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    const b = a + Math.PI / n
    o.push(P(i % 2 ? role : role === 'm' ? 'l' : role, [cx, cy, cx + Math.cos(a - 0.35) * r, cy + Math.sin(a - 0.35) * r, cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 1.25, cx + Math.cos(b - 0.1) * r * 0.9, cy + Math.sin(b - 0.1) * r * 0.9]))
  }
  return o
}
const stem = (h: number) => P('g', [-2, 0, 2, 0, 1.5, -h, -1.5, -h], undefined, { flat: true })

const SH: Record<string, (l: Look, stage: number, open: boolean) => Poly[]> = {
  quad: l => quad(l),
  bird: l => bird(l),
  crane: l => bird(l, true),
  fish: l => fish(l),
  whale: l => fish(l, true),
  octopus: () => [...[-18, -8, 4, 16].map((x, i) => P('d', [x, -12, x + 8, -12, x + 4 + (i % 2 ? 6 : -6), 2, x - 2, 0], 'leg')), P('m', [-22, -12, -20, -36, 0, -48, 20, -36, 22, -12]), eye(-6, -26), eye(8, -26)],
  jelly: () => [P('m', [-20, -30, -12, -46, 12, -46, 20, -30, 0, -26]), ...[-14, -5, 4, 13].map(x => P('l', [x, -28, x + 3, -28, x + 6, -4, x + 1, -6], 'tail', { pivot: [x, -28] }))],
  crab: () => [P('d', [-26, -10, -34, -24, -24, -22], 'leg'), P('d', [26, -10, 34, -24, 24, -22], 'leg2'), P('m', circ(0, -14, 20, 8, 0, 12)), eye(-6, -24), eye(6, -24), P('d', [-14, -4, -20, 0, -10, -2]), P('d', [14, -4, 20, 0, 10, -2])],
  turtle: () => [P('d', [-22, -6, -16, -6, -18, 0, -24, 0], 'leg2'), P('d', [14, -6, 20, -6, 20, 0, 14, 0], 'leg'), P('m', [20, -14, 34, -18, 36, -8, 22, -6], 'head'), eye(30, -14), P('a', [-26, -6, -18, -24, 0, -30, 18, -24, 24, -6]), P('d', [-12, -14, 0, -22, 12, -14, 0, -8])],
  frog: () => [P('d', [-22, -2, -10, -10, -6, 0], 'leg2'), P('d', [22, -2, 10, -10, 6, 0], 'leg'), P('m', [-20, -6, -16, -26, 16, -26, 20, -6, 0, -2]), P('m', circ(-10, -28, 7, 6), 'head'), P('m', circ(10, -28, 7, 6), 'head'), P('w', circ(-10, -29, 3.5, 6), 'eye', { flat: true }), P('w', circ(10, -29, 3.5, 6), 'eye', { flat: true }), P('k', circ(-9, -29, 1.8, 5), 'eye', { flat: true }), P('k', circ(11, -29, 1.8, 5), 'eye', { flat: true }), P('l', [-12, -14, 12, -14, 0, -8])],
  star5: () => { const o: Poly[] = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5, b = a + Math.PI / 5, c = a - Math.PI / 5; const tip = [Math.cos(a) * 30, -30 + Math.sin(a) * 30], l = [Math.cos(b) * 12, -30 + Math.sin(b) * 12], r = [Math.cos(c) * 12, -30 + Math.sin(c) * 12]; o.push(P('m', [0, -30, ...r, ...tip])); o.push(P('d', [0, -30, ...tip, ...l])) } return o },
  shell: () => [P('m', [-20, -2, -16, -22, 0, -30, 16, -22, 20, -2]), ...[-12, -4, 4, 12].map(x => P('d', [0, -2, x - 3, -24, x + 3, -24], undefined, { flat: true }))],
  bee: (l) => [P('w', [-4, -22, -14, -38, 4, -32], 'wing', { pivot: [-2, -22] }), P('m', circ(0, -16, 14, 8, 0, 10)), P('k', [-6, -26, -2, -26, -2, -6, -6, -6], undefined, { flat: true }), P('k', [3, -25, 7, -24, 7, -8, 3, -7], undefined, { flat: true }), P(l.h > 60 && l.h < 90 ? 'glow' : 'm', circ(-14, -16, 4, 5)), eye(10, -18), P('w', [2, -24, 14, -40, 10, -26], 'wing', { pivot: [2, -24] })],
  butterfly: () => [P('m', [0, -20, -24, -42, -22, -18], 'wing', { pivot: [0, -20] }), P('l', [0, -20, -18, -6, -8, -2], 'wing', { pivot: [0, -20] }), P('k', [-2, -30, 2, -30, 1, -6, -1, -6], undefined, { flat: true }), P('m', [0, -20, 24, -42, 22, -18], 'wing', { pivot: [0, -20] }), P('l', [0, -20, 18, -6, 8, -2], 'wing', { pivot: [0, -20] })],
  dragonfly: () => [P('w', [-4, -20, -18, -34, -26, -28], 'wing', { pivot: [-4, -20] }), P('w', [2, -20, 14, -34, 22, -28], 'wing', { pivot: [2, -20] }), P('m', [-30, -19, 14, -21, 14, -17, -30, -17]), P('m', circ(16, -19, 5, 6)), eye(18, -21)],
  bug: (l) => [P('k', circ(14, -8, 5, 6)), P('m', [-16, -2, -14, -16, 0, -22, 12, -16, 14, -2]), P('k', [-1, -22, 1, -22, 1, -2, -1, -2], undefined, { flat: true }), ...(l.pattern === 'spot' ? [P('k', circ(-7, -10, 3, 5), undefined, { flat: true }), P('k', circ(7, -12, 3, 5), undefined, { flat: true })] : [])],
  ant: () => [P('m', circ(-12, -8, 6, 6)), P('m', circ(0, -8, 4, 6)), P('m', circ(10, -10, 5, 6)), P('k', [-8, -2, -12, 0, -4, 0, 0, -2, 4, 0], 'leg', { flat: true })],
  snail: () => [P('l', [-18, 0, 20, 0, 24, -6, 18, -10, -18, -4]), P('a', circ(-2, -16, 14, 9)), P('d', circ(-2, -16, 7, 7)), P('l', [18, -10, 22, -22, 24, -10]), eye(22, -22, 2)],
  worm: () => [P('m', [-20, 0, -14, -8, -6, -2, 2, -8, 10, -2, 18, -8, 20, -2, 10, 2, 2, -3, -6, 2, -14, -3]), eye(17, -5, 1.6)],
  spider: () => [...[-1, 1].map(s => P('k', [0, -10, s * 22, -18, s * 24, 0, s * 20, -14], 'leg', { flat: true })), P('m', circ(0, -12, 10, 8)), P('w', circ(-3, -14, 2, 5), undefined, { flat: true }), P('w', circ(3, -14, 2, 5), undefined, { flat: true })],
  seed: () => [P('m', [-8, -4, 0, -18, 8, -4, 0, 0]), P('d', [0, -18, 8, -4, 0, 0])],
  sprout: (_l, st) => { const h = 14 + st * 8; return [stem(h), LEAF(0, -h, -Math.PI * 0.85, 1.1 + st * 0.2), LEAF(0, -h + 2, -Math.PI * 0.15, 1.1 + st * 0.2)] },
  flower: () => [stem(36), LEAF(0, -12, -Math.PI * 0.2, 1), LEAF(0, -18, -Math.PI * 0.85, 0.9), ...petals(0, -40, 10, 5), P('y', circ(0, -40, 4.5, 6))],
  sunflower: () => [stem(52), LEAF(0, -18, -Math.PI * 0.2, 1.4), LEAF(0, -28, -Math.PI * 0.85, 1.3), ...petals(0, -58, 15, 10), P('b', circ(0, -58, 9, 8))],
  tulip: () => [stem(32), LEAF(0, -10, -Math.PI * 0.3, 1.3), P('m', [-10, -34, -10, -48, -4, -42, 0, -50, 4, -42, 10, -48, 10, -34, 0, -28]), P('d', [0, -50, 4, -42, 10, -48, 10, -34, 0, -28])],
  dandelion: (_l, st) => st < 0.5 ? [stem(28), ...petals(0, -32, 7, 8, 'y')] : [stem(30), P('w', circ(0, -38, 12, 10)), P('l', circ(0, -38, 7, 8))],
  lotus: () => [P('g', circ(0, 0, 26, 9, 0, 5)), ...[-1, 0, 1].map(i => P(i ? 'm' : 'l', [i * 10, -4, i * 12 - 7, -20, i * 14, -30, i * 12 + 7, -20])), P('y', circ(0, -12, 3, 5))],
  tree: (l) => [P('b', [-5, 0, 5, 0, 4, -46, -4, -46]), P('b', [0, -30, 14, -44, 12, -46, -1, -36]), P('g', circ(0, -70, 34, 9, 0.2, 30), 'canopy'), P('g', circ(-16, -56, 18, 7), 'canopy'), P('g', circ(18, -60, 18, 7), 'canopy'),
    ...(l.pattern === 'bloom' ? [[-14, -78], [10, -88], [22, -62], [-24, -56], [2, -64]].map(([x, y]) => P('pink', circ(x, y, 5, 5), 'canopy', { flat: true })) : []),
    ...(l.pattern === 'fruit' ? [[-14, -66], [12, -80], [20, -58], [-6, -84]].map(([x, y]) => P('r', circ(x, y, 4.5, 6), 'canopy', { flat: true })) : [])],
  pine: () => [P('b', rect(-4, -18, 8, 18)), P('g', [-30, -16, 0, -48, 30, -16], 'canopy'), P('g', [-24, -38, 0, -72, 24, -38], 'canopy'), P('g', [-16, -60, 0, -94, 16, -60], 'canopy')],
  willow: () => [P('b', [-5, 0, 5, 0, 3, -60, -3, -60]), P('g', circ(0, -70, 30, 9, 0, 16), 'canopy'), ...[-26, -14, -2, 10, 22].map(x => P('l', [x, -62, x + 4, -62, x + 2, -22, x - 1, -26], 'canopy'))],
  bamboo: () => [...[-8, 6].map((x, i) => P('m', rect(x, -70 + i * 14, 6, 70 - i * 14))), ...[-8, 6].flatMap(x => [-22, -44].map(y => P('d', rect(x - 1, y, 8, 2), undefined, { flat: true }))), LEAF(9, -50, -0.4, 1.2), LEAF(-6, -62, -2.6, 1.2)],
  grass: () => [P('m', [-12, 0, -16, -22, -6, 0]), P('l', [-5, 0, 0, -30, 4, 0]), P('m', [4, 0, 14, -20, 12, 0])],
  clover: () => [stem(16), ...[0, 1, 2, 3].map(i => P(i % 2 ? 'm' : 'l', circ(Math.cos(i * Math.PI / 2) * 5, -20 + Math.sin(i * Math.PI / 2) * 5, 5, 6)))],
  cactus: () => [P('m', [-8, 0, 8, 0, 8, -46, 0, -52, -8, -46]), P('m', [8, -22, 18, -22, 18, -36, 14, -38, 14, -28, 8, -28]), P('m', [-8, -16, -18, -16, -18, -30, -14, -32, -14, -22, -8, -22]), P('pink', circ(0, -54, 4, 5))],
  mushroom: () => [P('w', [-6, 0, 6, 0, 5, -14, -5, -14]), P('m', [-20, -12, -14, -28, 0, -32, 14, -28, 20, -12]), P('w', circ(-8, -22, 3, 5), undefined, { flat: true }), P('w', circ(7, -24, 3.5, 5), undefined, { flat: true })],
  leaf: () => [P('m', [-14, -6, 0, -18, 14, -8, 0, 2]), P('d', [-14, -6, 14, -8, 0, 2])],
  cloud: () => [P('m', circ(-16, -6, 16, 8)), P('m', circ(4, -14, 20, 9)), P('l', circ(22, -4, 14, 7)), P('d', [-30, 0, 34, 0, 30, 8, -26, 8])],
  drop: () => [P('m', [0, -30, 10, -12, 8, -4, 0, 0, -8, -4, -10, -12]), P('l', [0, -30, -10, -12, -8, -4, 0, 0])],
  puddle: () => [P('m', circ(0, -1, 26, 9, 0, 5), undefined, { flat: false })],
  snowflake: () => { const o: Poly[] = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; o.push(P(i % 2 ? 'm' : 'l', [0, -20, Math.cos(a - 0.2) * 8, -20 + Math.sin(a - 0.2) * 8, Math.cos(a) * 20, -20 + Math.sin(a) * 20, Math.cos(a + 0.2) * 8, -20 + Math.sin(a + 0.2) * 8])) } return o },
  swirl: () => [P('m', [-24, -20, 0, -34, 22, -26, 6, -24, 16, -18, -6, -12, 10, -6, -20, -8], 'spin'), P('l', [-14, -28, 10, -30, -4, -22], 'spin')],
  rainbow: () => { const cols: Role[] = ['r', 'o', 'y', 'g', 'sky', 'a']; return cols.map((c, i) => { const r1 = 60 - i * 7, r2 = r1 - 7; const pts: number[] = []; for (let k = 0; k <= 8; k++) { const a = Math.PI + k * Math.PI / 8; pts.push(Math.cos(a) * r1, Math.sin(a) * r1) } for (let k = 8; k >= 0; k--) { const a = Math.PI + k * Math.PI / 8; pts.push(Math.cos(a) * r2, Math.sin(a) * r2) } return P(c, pts, undefined, { flat: true }) }) },
  aurora: () => {
    const curtains: [Role, number, number, number][] = [
      ['g', -48, -30, -6],
      ['sky', -34, -44, -10],
      ['l', -18, -36, -4],
      ['m', -4, -48, -12],
      ['sky', 12, -40, -8],
      ['a', 26, -34, -4],
      ['pink', 38, -26, -2],
    ]
    return [
      P('sky', [-54, -20, -26, -34, 4, -24, 34, -36, 54, -18, 48, -10, 26, -24, 0, -14, -28, -22, -50, -10], 'flame', { flat: true }),
      ...curtains.map(([role, x, top, bot], i) =>
        P(role, [x - 7, top, x + 7, top - (i % 2 ? 5 : -4), x + 9, bot, x - 5, bot + 3], 'flame'),
      ),
    ]
  },
  sun: () => [...Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5; return P(i % 2 ? 'y' : 'o', [Math.cos(a - 0.15) * 22, Math.sin(a - 0.15) * 22, Math.cos(a) * 38, Math.sin(a) * 38, Math.cos(a + 0.15) * 22, Math.sin(a + 0.15) * 22], 'spin') }), P('m', circ(0, 0, 24, 10))],
  moon: () => [P('m', [0, -30, 14, -22, 20, -4, 14, 14, 0, 22, 10, 6, 12, -6, 8, -18]), P('l', [0, -30, 8, -18, 12, -6, 10, 6, 0, 22, -10, 6])],
  meteor: () => [P('l', [-40, -6, 0, -12, 0, -4], undefined, { flat: true }), ...SH.star5({ h: 0, s: 0, l: 0 }, 0, false).map(p => ({ ...p, pts: p.pts.map((v, i) => i % 2 ? (v + 30) * 0.5 - 8 : v * 0.5 + 6) }))],
  flame: () => [P('o', [-14, 0, -10, -22, -4, -14, 0, -38, 6, -16, 12, -26, 14, 0], 'flame'), P('y', [-7, 0, -4, -14, 0, -22, 5, -12, 7, 0], 'flame'), P('b', [-16, 0, 16, 0, 12, 4, -12, 4])],
  firework: () => [P('r', rect(-6, -30, 12, 30)), P('y', [-6, -30, 0, -40, 6, -30]), P('w', rect(-6, -18, 12, 4), undefined, { flat: true }), P('k', [0, -40, 2, -46], undefined, { flat: true })],
  bolt: () => [P('y', [-4, -60, 10, -60, 2, -34, 12, -34, -8, 0, -2, -26, -12, -26])],
  umbrella: (_l, _s, open) => open
    ? [P('k', [-1, -50, 1, -50, 1, -4, -1, -4], undefined, { flat: true }), P('k', [1, -4, 6, 0, 8, -4], undefined, { flat: true }), ...[-1, 0, 1, 2].map(i => P(i % 2 ? 'm' : 'l', [i * 14 - 28, -44, i * 14 - 14, -44, 0, -64]))]
    : [P('k', [-1, -56, 1, -56, 1, -4, -1, -4], undefined, { flat: true }), P('k', [1, -4, 6, 0, 8, -4], undefined, { flat: true }), P('m', [-6, -24, 0, -58, 6, -24]), P('d', [0, -58, 6, -24, 0, -26])],
  house: () => [P('m', rect(-30, -36, 60, 36)), P('d', rect(-30, -36, 8, 36)), P('a', [-38, -34, 0, -66, 38, -34]), P('d', [0, -66, 38, -34, 0, -38]), P('b', rect(-8, -22, 14, 22)), P('glow', rect(12, -28, 12, 10), 'eye', { flat: true }), P('d', rect(18, -70, 7, 14))],
  boat: () => [P('m', [-34, -12, 34, -12, 24, 4, -24, 4]), P('d', [0, -12, 34, -12, 24, 4, 0, 4]), P('l', [-14, -12, 0, -44, 14, -12]), P('d', [0, -44, 14, -12, 0, -12])],
  lantern: () => [P('k', [-1, -62, 1, -62, 1, -50, -1, -50], undefined, { flat: true }), P('d', rect(-10, -52, 20, 5)), P('m', circ(0, -32, 18, 10, 0, 16)), P('d', [-1, -48, 1, -48, 1, -16, -1, -16], undefined, { flat: true }), P('d', rect(-10, -18, 20, 5)), P('y', [-2, -13, 2, -13, 3, -4, -3, -4])],
  candle: () => [P('m', rect(-6, -26, 12, 26)), P('l', rect(-6, -26, 4, 26)), P('k', [0, -26, 0, -30], undefined, { flat: true }), P('o', [-3, -30, 0, -40, 3, -30, 0, -27], 'flame')],
  kite: () => [P('m', [0, -60, 18, -36, 0, -10, -18, -36]), P('a', [0, -60, 18, -36, 0, -36]), P('a', [0, -10, -18, -36, 0, -36]), P('r', [0, -10, -6, 0, 2, -4, -2, 4], 'tail', { pivot: [0, -10] })],
  plane: () => [P('l', [-26, -10, 26, -20, -16, -26]), P('m', [-26, -10, 26, -20, -10, -14]), P('d', [-26, -10, -10, -14, -16, -2])],
  balloon: () => [P('k', [0, -20, 2, -10, -1, 0], undefined, { flat: true }), P('m', circ(0, -42, 16, 9, 0, 20)), P('l', [-8, -52, -4, -58, 0, -50]), P('d', [-3, -22, 3, -22, 0, -18])],
  windmill: () => [P('b', [-8, 0, 8, 0, 4, -50, -4, -50]), ...[0, 1, 2, 3].map(i => { const a = i * Math.PI / 2; return P(i % 2 ? 'm' : 'w', [0, -50, Math.cos(a) * 30, -50 + Math.sin(a) * 30, Math.cos(a + 0.5) * 24, -50 + Math.sin(a + 0.5) * 24], 'spin', { pivot: [0, -50] }) }), P('y', circ(0, -50, 3, 5))],
  bell: () => [P('k', [-1, -42, 1, -42, 1, -36, -1, -36], undefined, { flat: true }), P('m', [-14, -10, -10, -30, 0, -38, 10, -30, 14, -10]), P('d', [0, -38, 10, -30, 14, -10, 0, -10]), P('o', circ(0, -8, 3, 5)), P('w', [-2, -6, 2, -6, 0, 6], 'tail', { pivot: [0, -8] })],
  envelope: () => [P('m', rect(-20, -26, 40, 26)), P('l', [-20, -26, 0, -12, 20, -26]), P('d', [-20, 0, 0, -12, 20, 0]), P('r', circ(0, -13, 3.5, 6))],
  gift: () => [P('m', rect(-16, -26, 32, 26)), P('d', rect(4, -26, 12, 26)), P('l', rect(-18, -32, 36, 8)), P('r', rect(-3, -32, 6, 32), undefined, { flat: true }), P('r', [0, -32, -12, -42, -8, -32]), P('r', [0, -32, 12, -42, 8, -32])],
  cup: () => [P('m', [-12, -24, 12, -24, 10, 0, -10, 0]), P('d', [0, -24, 12, -24, 10, 0, 0, 0]), P('m', [12, -18, 18, -16, 18, -8, 11, -6]), P('l', circ(0, -24, 12, 8, 0, 3))],
  bottle: () => [P('l', [-10, 0, 10, 0, 10, -22, 4, -30, 4, -38, -4, -38, -4, -30, -10, -22]), P('b', rect(-4, -42, 8, 5)), P('w', rect(-6, -18, 10, 10), undefined, { flat: true })],
  clock: () => [P('d', [-14, 0, -10, -6, -6, 0]), P('d', [14, 0, 10, -6, 6, 0]), P('m', circ(0, -20, 16, 10)), P('w', circ(0, -20, 12, 10)), P('k', [0, -20, 0, -29], undefined, { flat: true }), P('k', [0, -20, 6, -20], undefined, { flat: true }), P('a', circ(-12, -34, 5, 6)), P('a', circ(12, -34, 5, 6))],
  scarf: () => [P('m', [-22, -14, 22, -18, 22, -10, -22, -6]), P('d', [10, -14, 18, -14, 20, 4, 12, 4]), P('w', [12, 4, 20, 4, 19, 8, 13, 8], undefined, { flat: true })],
  pillow: () => [P('m', [-24, -2, -22, -18, 0, -22, 22, -18, 24, -2, 0, 2]), P('l', [-22, -18, 0, -22, 0, -10])],
  book: () => [P('w', [-22, -4, 0, 0, 0, -20, -22, -26]), P('l', [22, -4, 0, 0, 0, -20, 22, -26]), P('m', [-24, -2, 0, 3, 24, -2, 24, 0, 0, 5, -24, 0])],
  guitar: () => [P('b', rect(-2, -60, 4, 30)), P('m', circ(0, -16, 14, 8)), P('m', circ(0, -34, 10, 8)), P('k', circ(0, -22, 4, 6), undefined, { flat: true })],
  piano: () => [P('m', rect(-34, -36, 68, 30)), P('w', rect(-30, -14, 60, 8), undefined, { flat: true }), ...[-24, -14, -4, 6, 16].map(x => P('k', rect(x, -14, 4, 5), undefined, { flat: true })), P('d', rect(-32, -6, 4, 6)), P('d', rect(28, -6, 4, 6))],
  camera: () => [P('m', rect(-18, -22, 36, 22)), P('d', rect(-8, -26, 12, 4)), P('k', circ(0, -11, 8, 8)), P('sky', circ(0, -11, 4, 6), undefined, { flat: true })],
  ball: () => [P('m', circ(0, -14, 14, 8)), P('w', [0, -28, 10, -14, 0, 0, 0, -14])],
  snowball: () => [P('w', circ(0, -14, 14, 8)), P('l', circ(-4, -18, 6, 6))],
  car: () => [P('m', [-30, -8, -26, -20, -12, -20, -6, -30, 16, -30, 22, -20, 30, -18, 30, -8]), P('sky', [-4, -27, 14, -27, 18, -20, -8, -20], undefined, { flat: true }), P('k', circ(-16, -6, 6, 8), 'spin'), P('k', circ(18, -6, 6, 8), 'spin')],
  bike: () => [P('k', circ(-16, -10, 10, 10), 'spin'), P('k', circ(16, -10, 10, 10), 'spin'), P('m', [-16, -10, -2, -26, 16, -10, 0, -12]), P('d', [-4, -28, 4, -28, 2, -24])],
  train: () => [P('m', rect(-36, -30, 50, 24)), P('d', rect(14, -40, 22, 34)), P('k', rect(-30, -44, 8, 14)), P('sky', rect(18, -36, 12, 10), undefined, { flat: true }), ...[-26, -6, 24].map(x => P('k', circ(x, -6, 6, 8), 'spin'))],
  rocket: () => [P('m', [-10, -10, -10, -46, 0, -66, 10, -46, 10, -10]), P('sky', circ(0, -40, 5, 8), undefined, { flat: true }), P('r', [-10, -10, -20, 0, -10, -24]), P('r', [10, -10, 20, 0, 10, -24]), P('o', [-6, -10, 0, 2, 6, -10], 'flame')],
  planet: () => [P('a', circ(0, 0, 36, 12, 0, 8)), P('m', circ(0, 0, 22, 10)), P('d', [-22, 0, 22, 0, 16, 14, -16, 14])],
  ice: () => [P('l', [-16, -2, -18, -22, -4, -30, 14, -26, 18, -6, 6, 0]), P('m', [-4, -30, 14, -26, 18, -6, 4, -14]), P('w', [-12, -18, -8, -24, -4, -16], undefined, { flat: true })],
  gem: () => [P('l', [-16, -20, -8, -28, 8, -28, 16, -20]), P('m', [-16, -20, 0, 0, -6, -20]), P('d', [16, -20, 0, 0, 6, -20]), P('l', [-6, -20, 0, 0, 6, -20])],
  stone: () => [P('m', [-18, 0, -20, -10, -8, -20, 10, -18, 20, -8, 16, 0]), P('d', [10, -18, 20, -8, 16, 0, 2, -6])],
  snowman: () => [P('w', circ(0, -16, 16, 9)), P('w', circ(0, -42, 11, 8)), P('k', rect(-9, -58, 18, 6)), P('k', rect(-6, -70, 12, 12)), P('o', [4, -42, 16, -40, 4, -38]), eye(-4, -45, 1.8), eye(5, -46, 1.8), P('r', [-10, -32, 10, -32, 12, -28, -12, -28])],
  scarecrow: () => [P('b', rect(-2, -60, 4, 60)), P('b', rect(-26, -46, 52, 4)), P('a', [-14, -46, 14, -46, 10, -20, -10, -20]), P('y', circ(0, -58, 9, 7)), P('b', [-14, -62, 0, -76, 14, -62])],
  chest: () => [P('b', rect(-20, -22, 40, 22)), P('d', [-20, -22, -16, -32, 16, -32, 20, -22]), P('y', rect(-3, -18, 6, 6))],
  kettle: () => [P('m', [-14, 0, -16, -16, -6, -24, 6, -24, 16, -16, 14, 0]), P('d', [14, -14, 26, -24, 24, -26, 12, -18]), P('k', [-6, -28, 6, -28, 4, -24, -4, -24])],
  fridge: () => [P('m', rect(-18, -60, 36, 60)), P('d', rect(-18, -40, 36, 2), undefined, { flat: true }), P('k', rect(10, -56, 3, 10), undefined, { flat: true }), P('k', rect(10, -34, 3, 12), undefined, { flat: true })],
  stove: () => [P('m', rect(-22, -34, 44, 34)), P('k', rect(-12, -22, 24, 16)), P('o', [-8, -6, 0, -20, 8, -6], 'flame'), P('d', rect(-6, -48, 12, 14))],
  fan: () => [P('k', rect(-2, -30, 4, 30)), P('b', [-10, 0, 10, 0, 8, -4, -8, -4]), ...[0, 1, 2].map(i => { const a = i * Math.PI * 2 / 3; return P('m', [0, -36, Math.cos(a) * 16, -36 + Math.sin(a) * 16, Math.cos(a + 0.7) * 14, -36 + Math.sin(a + 0.7) * 14], 'spin', { pivot: [0, -36] }) })],
  magnet: () => [P('m', [-14, -30, -6, -30, -6, -12, 6, -12, 6, -30, 14, -30, 14, -4, -14, -4]), P('w', rect(-14, -30, 8, 6)), P('w', rect(6, -30, 8, 6))],
  mirror: () => [P('b', rect(-2, -10, 4, 10)), P('b', circ(0, -30, 18, 10, 0, 22)), P('sky', circ(0, -30, 14, 10, 0, 18)), P('w', [-6, -40, 0, -46, -10, -26])],
  apple: (l) => [P('m', circ(0, -14, 14, 8)), P('d', [0, -28, 14, -14, 0, 0]), P('b', [0, -28, 2, -34], undefined, { flat: true }), LEAF(1, -30, -0.6, 0.6), ...(l.pattern === 'seed' ? [[-5, -16], [4, -10], [-2, -8], [6, -20]].map(([x, y]) => P('y', circ(x, y, 1.2, 4), undefined, { flat: true })) : [])],
  banana: () => [P('m', [-20, -14, -10, -6, 10, -6, 20, -16, 18, -10, 8, -2, -10, -2]), P('d', [-20, -14, -22, -18, -18, -16])],
  grape: () => [...[[-6, -24], [6, -24], [0, -16], [-8, -14], [8, -14], [0, -6]].map(([x, y]) => P('m', circ(x, y, 6, 6))), LEAF(0, -30, -1.2, 0.7)],
  melon: () => [P('g', [-26, -4, 26, -4, 0, -30].map((v, i) => i % 2 ? v : v)), P('r', [-22, -6, 22, -6, 0, -26]), ...[-8, 0, 8].map(x => P('k', circ(x, -12, 1.4, 4), undefined, { flat: true }))],
  carrot: () => [P('m', [-6, -24, 6, -24, 0, 0]), LEAF(0, -24, -1.2, 0.8), LEAF(0, -24, -1.9, 0.8)],
  candy: () => [P('a', [-24, -16, -14, -22, -14, -10]), P('a', [24, -16, 14, -22, 14, -10]), P('m', circ(0, -16, 12, 8)), P('w', [-6, -24, 0, -16, -10, -12], undefined, { flat: true })],
  cake: () => [P('l', rect(-22, -22, 44, 22)), P('m', rect(-22, -26, 44, 8)), P('d', rect(-22, -12, 44, 4), undefined, { flat: true }), P('r', circ(0, -30, 4, 6))],
  icecream: () => [P('o', [-10, -20, 10, -20, 0, 0]), P('m', circ(0, -26, 11, 8)), P('l', circ(-4, -34, 8, 7))],
  bread: () => [P('m', [-20, 0, -22, -14, -12, -24, 12, -24, 22, -14, 20, 0]), P('d', [-8, -16, -4, -20, 0, -14], undefined, { flat: true }), P('d', [4, -16, 8, -20, 12, -14], undefined, { flat: true })],
  cookie: () => [P('m', circ(0, -12, 13, 9)), ...[[-5, -14], [4, -8], [3, -18]].map(([x, y]) => P('b', circ(x, y, 2, 4), undefined, { flat: true }))],
  honey: () => [P('m', [-12, 0, -14, -20, -8, -26, 8, -26, 14, -20, 12, 0]), P('b', rect(-9, -30, 18, 5)), P('l', [-14, -20, -16, -12, -12, -14])],
  bone: () => [P('m', rect(-14, -10, 28, 6)), P('m', circ(-16, -10, 4, 5)), P('m', circ(-16, -4, 4, 5)), P('m', circ(16, -10, 4, 5)), P('m', circ(16, -4, 4, 5))],
  cheese: () => [P('m', [-18, 0, 18, 0, 18, -14, -18, -22]), P('d', [-18, -22, 18, -14, 18, -18]), P('b', circ(-6, -8, 2.5, 5), undefined, { flat: true }), P('b', circ(8, -6, 2, 5), undefined, { flat: true })],
  dumpling: () => [P('m', [-18, 0, -14, -14, 0, -20, 14, -14, 18, 0]), ...[-8, 0, 8].map(x => P('d', [x - 2, -18, x, -24, x + 2, -18]))],
  bowl: () => [P('w', circ(0, -14, 14, 8, Math.PI, 8)), P('m', [-18, -12, 18, -12, 12, 0, -12, 0]), P('d', [0, -12, 18, -12, 12, 0, 0, 0])],
  egg: () => [P('m', circ(0, -14, 11, 8, 0, 14)), P('l', [-6, -24, -10, -14, -4, -18])],
  nut: () => [P('m', circ(0, -10, 10, 7)), P('b', [-8, -16, 0, -24, 8, -16])],
  heart: () => [P('m', [0, -6, -22, -28, -18, -40, -6, -40, 0, -32]), P('d', [0, -6, 22, -28, 18, -40, 6, -40, 0, -32])],
  note: () => [P('m', circ(-6, -8, 7, 7, 0, 5)), P('k', rect(0, -40, 3, 32)), P('m', [3, -40, 16, -34, 16, -28, 3, -32])],
  wave: () => [P('m', [-30, 0, -30, -14, -16, -30, 0, -24, -6, -16, 8, -14, 30, -8, 30, 0]), P('w', [-16, -30, 0, -24, -4, -32])],
  mountain: () => [P('m', [-40, 0, -6, -60, 30, 0]), P('d', [-6, -60, 30, 0, 4, 0]), P('w', [-6, -60, -14, -46, -4, -50, 2, -46])],
  road: () => [P('m', [-30, 0, 30, 0, 8, -10, -8, -10]), P('w', rect(-1, -8, 2, 6), undefined, { flat: true })],
  cap: () => [P('m', [-20, -18, 0, -26, 20, -18, 0, -10]), P('d', rect(-8, -14, 16, 10)), P('y', [12, -18, 14, -6, 10, -6], 'tail', { pivot: [12, -18] })],
  person: () => [P('m', [-4, -14, -6, 0], 'leg', { flat: true }), P('m', [4, -14, 6, 0], 'leg2', { flat: true }), P('a', [-14, -14, 0, -42, 14, -14]), P('m', circ(0, -48, 10, 8), 'head'), P('k', [-10, -52, 0, -60, 10, -52, 10, -48, 0, -54, -10, -48], 'head'), eye(-3, -48, 1.6), eye(4, -48, 1.6)],
  blob: () => [P('m', [-18, 0, -22, -16, -8, -30, 10, -28, 22, -14, 16, 0]), P('d', [-8, -30, 10, -28, 0, -14]), P('l', [-22, -16, -8, -30, 0, -14]), eye(-4, -16), eye(6, -16)],
  ...EXTRA_SHAPES,
}

export const BODIES = Object.keys(SH)

/** 生成某个身体的多边形；stage/open 会改变外形（发芽、开伞） */
export function shapeOf(body: string, look: Look, stage = 0, open = false): Poly[] {
  const f = SH[body] || SH.blob
  return f(look, stage, open)
}

/** 每个身体的“垂直重心”：用于漂浮物居中 */
export const CENTERED = new Set(['sun', 'moon', 'planet'])
