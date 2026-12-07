// 凡几 v5 · 五境纸庭声明式场景配置与地形-水面数学精确求交
// 通过岸肩约束 + 二分求交 (shoreL, shoreR) 从数学上根治河面悬空穿模，并支持无水域场景。

export type SceneId = 'creek' | 'cloud' | 'lantern' | 'onsen' | 'sea'
export type HSL = [number, number, number]

export const WORLD_W = 2400
export const WORLD_H = 640
export const SKY_Y = 150

export interface WaterSpec {
  l: number
  r: number
  bankW: number
  depth: number
  /** 水面低于最低岸肩的安全落差（>= 10px，确保岸边高于水面，永不出现垂直悬空水墙） */
  surfaceDrop: number
  /** 右侧开放入海（如潮汐纸海）：右侧岸线不回升 */
  openRight?: boolean
  colorDay: HSL
  colorNight: HSL
  canFreeze: boolean
  freezeTemp: number
  kind: 'pond' | 'onsen' | 'sea'
  /** 潮汐涨落幅度（像素，仅 sea > 0） */
  tideAmp?: number
}

export interface HillLayer {
  par: number
  seed: number
  base: number
  amp: number
  col: HSL
  step: number
}

export interface SceneConfig {
  id: SceneId
  name: string
  shortName: string
  subtitle: string
  eggHint: string
  worldW: number
  worldH: number
  skyY: number
  baseGroundY: (x: number) => number
  water: WaterSpec | null
  skyPalette: [number, HSL, HSL][]
  groundBySeason: Record<string, HSL>
  hills: HillLayer[]
  foliage: 'grass' | 'bamboo' | 'snow' | 'stone' | 'sea'
  physics: {
    tempOffset: number
    windMult: number
    rainProb: number
    evapRate: number
    cloudFloor?: boolean
    meteorRate?: number
    lanternRelay?: boolean
    shishiPeriod?: number
    ambientParticle?: 'snow' | 'petal' | 'steam' | 'none'
  }
  scenery: (geom: SceneGeometry) => { key: string; x: number; y?: number; size?: number; lit?: boolean }[]
}

export interface SceneGeometry {
  scene: SceneConfig
  waterY: number | null
  waterB: number | null
  shoreL: number | null
  shoreR: number | null
  groundY: (x: number) => number
  waterYAt: (pondLevel?: number, dayFrac?: number) => number | null
  inWater: (x: number) => boolean
  safeLandX: (preferX: number, rnd?: () => number) => number
}

const DEFAULT_SKY: [number, HSL, HSL][] = [
  [0.0, [232, 35, 18], [235, 30, 28]],
  [0.2, [240, 25, 30], [20, 55, 62]],
  [0.27, [205, 45, 74], [35, 70, 82]],
  [0.5, [198, 48, 78], [45, 45, 90]],
  [0.74, [205, 40, 72], [28, 70, 78]],
  [0.82, [260, 25, 38], [12, 60, 60]],
  [1.0, [232, 35, 18], [235, 30, 28]],
]

const WARM_DUSK_SKY: [number, HSL, HSL][] = [
  [0.0, [242, 36, 15], [22, 42, 24]],
  [0.22, [248, 28, 26], [24, 62, 52]],
  [0.32, [34, 48, 74], [38, 56, 86]],
  [0.52, [32, 42, 78], [40, 48, 89]],
  [0.72, [20, 54, 64], [28, 74, 72]],
  [0.82, [252, 32, 26], [16, 58, 42]],
  [1.0, [242, 36, 15], [22, 42, 24]],
]

const SNOW_SKY: [number, HSL, HSL][] = [
  [0.0, [224, 34, 17], [220, 26, 29]],
  [0.22, [220, 26, 36], [18, 44, 68]],
  [0.30, [206, 34, 78], [32, 32, 90]],
  [0.52, [204, 36, 84], [210, 22, 94]],
  [0.74, [212, 30, 74], [24, 52, 80]],
  [0.84, [235, 28, 32], [218, 28, 46]],
  [1.0, [224, 34, 17], [220, 26, 29]],
]

const SEA_SKY: [number, HSL, HSL][] = [
  [0.0, [226, 44, 14], [218, 36, 24]],
  [0.20, [230, 32, 28], [18, 66, 62]],
  [0.28, [198, 58, 72], [40, 68, 86]],
  [0.50, [194, 62, 76], [190, 36, 91]],
  [0.73, [204, 50, 68], [24, 76, 76]],
  [0.83, [244, 36, 28], [14, 58, 50]],
  [1.0, [226, 44, 14], [218, 36, 24]],
]

const smoothstep = (t: number) => {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

export const SCENES: Record<SceneId, SceneConfig> = {
  creek: {
    id: 'creek',
    name: '竹溪小院',
    shortName: '竹溪',
    subtitle: '曲水拱桥，细雨打荷',
    eggHint: '晴日池塘生汽成云，细雨打荷自有水循环',
    worldW: WORLD_W,
    worldH: WORLD_H,
    skyY: SKY_Y,
    baseGroundY: (x) => 492 + Math.sin(x * 0.0026) * 20 + Math.sin(x * 0.0071 + 1.3) * 9 + Math.sin(x * 0.019 + 0.4) * 2.5,
    water: {
      l: 1080,
      r: 1500,
      bankW: 95,
      depth: 62,
      surfaceDrop: 14,
      colorDay: [198, 46, 60],
      colorNight: [228, 38, 24],
      canFreeze: true,
      freezeTemp: 0,
      kind: 'pond',
    },
    skyPalette: DEFAULT_SKY,
    groundBySeason: { spring: [96, 36, 62], summer: [112, 34, 50], autumn: [56, 38, 56], winter: [204, 14, 88] },
    hills: [
      { par: 0.25, seed: 1.7, base: 330, amp: 70, col: [200, 14, 66], step: 26 },
      { par: 0.45, seed: 4.1, base: 380, amp: 50, col: [160, 18, 58], step: 22 },
      { par: 0.70, seed: 2.6, base: 430, amp: 34, col: [132, 22, 50], step: 18 },
    ],
    foliage: 'bamboo',
    physics: { tempOffset: 0, windMult: 1.0, rainProb: 0.42, evapRate: 1.0, ambientParticle: 'none' },
    scenery: (g) => {
      const sl = g.shoreL ?? 1080
      const sr = g.shoreR ?? 1500
      const wy = g.waterY ?? 510
      return [
        { key: 'house', x: 420 },
        { key: 'chime', x: 454, y: g.groundY(420) - 42 },
        { key: 'mushroom', x: 600 },
        { key: 'tree', x: 760 },
        { key: 'bamboo', x: 870 },
        { key: 'lantern', x: sl - 95 },
        { key: 'reed', x: sl - 28 },
        { key: 'lotus', x: sl + (sr - sl) * 0.32, y: wy },
        { key: 'lotus', x: sl + (sr - sl) * 0.72, y: wy },
        { key: 'reed', x: sr + 26 },
        { key: 'appletree', x: 1740 },
        { key: 'grass', x: 1920 },
        { key: 'pine', x: 2150 },
      ]
    },
  },

  cloud: {
    id: 'cloud',
    name: '山巅云台',
    shortName: '云台',
    subtitle: '万丈云海，风筝乘风',
    eggHint: '常驻山风助纸鸢腾空，夜空流星高频划过',
    worldW: WORLD_W,
    worldH: WORLD_H,
    skyY: 130,
    baseGroundY: (x) => {
      // 阶梯状青石山台：平滑起伏，无池塘
      const wave = Math.sin(x * 0.0022 + 0.5) * 28 + Math.sin(x * 0.0068) * 10
      const terrace = Math.tanh((x - 1200) * 0.004) * -18
      return 486 + wave + terrace
    },
    water: null,
    skyPalette: DEFAULT_SKY,
    groundBySeason: { spring: [152, 20, 64], summer: [148, 22, 56], autumn: [42, 26, 62], winter: [208, 16, 86] },
    hills: [
      { par: 0.20, seed: 3.1, base: 310, amp: 88, col: [212, 16, 74], step: 28 },
      { par: 0.40, seed: 5.4, base: 372, amp: 58, col: [202, 18, 66], step: 22 },
      { par: 0.65, seed: 1.2, base: 432, amp: 32, col: [176, 16, 56], step: 18 },
    ],
    foliage: 'grass',
    physics: {
      tempOffset: -3,
      windMult: 1.55,
      rainProb: 0.30,
      evapRate: 0,
      cloudFloor: true,
      meteorRate: 1 / 28,
      ambientParticle: 'petal',
    },
    scenery: (g) => [
      { key: 'pine', x: 340 },
      { key: 'windmill', x: 640 },
      { key: 'house', x: 1020 },
      { key: 'chime', x: 1054, y: g.groundY(1020) - 42 },
      { key: 'kite', x: 1340, y: 210 },
      { key: 'lantern', x: 1540 },
      { key: 'dandelion', x: 1760 },
      { key: 'pine', x: 2040 },
      { key: 'star', x: 2220, y: 170 },
    ],
  },

  lantern: {
    id: 'lantern',
    name: '秋灯夜市',
    shortName: '夜市',
    subtitle: '长街飞檐，一灯传百',
    eggHint: '点亮任意一盏灯或火星，暖灯沿长街依次传亮',
    worldW: WORLD_W,
    worldH: WORLD_H,
    skyY: 140,
    baseGroundY: (x) => 506 + Math.sin(x * 0.0024) * 8 + Math.sin(x * 0.009) * 3,
    water: null,
    skyPalette: WARM_DUSK_SKY,
    groundBySeason: { spring: [34, 24, 62], summer: [32, 22, 58], autumn: [28, 34, 54], winter: [30, 14, 70] },
    hills: [
      { par: 0.25, seed: 2.3, base: 340, amp: 52, col: [28, 22, 52], step: 26 },
      { par: 0.48, seed: 6.2, base: 392, amp: 36, col: [24, 24, 44], step: 22 },
      { par: 0.72, seed: 1.9, base: 444, amp: 20, col: [20, 26, 38], step: 18 },
    ],
    foliage: 'stone',
    physics: {
      tempOffset: 2,
      windMult: 0.85,
      rainProb: 0.25,
      evapRate: 0,
      lanternRelay: true,
      ambientParticle: 'petal',
    },
    scenery: (g) => [
      { key: 'house', x: 360 },
      { key: 'chime', x: 394, y: g.groundY(360) - 42 },
      { key: 'lantern', x: 640, lit: true },
      { key: 'tea', x: 820 },
      { key: 'lantern', x: 960, lit: false },
      { key: 'book', x: 1140 },
      { key: 'lantern', x: 1280, lit: false },
      { key: 'tree', x: 1480 },
      { key: 'lantern', x: 1620, lit: false },
      { key: 'firework', x: 1820 },
      { key: 'lantern', x: 1960, lit: false },
      { key: 'house', x: 2140 },
    ],
  },

  onsen: {
    id: 'onsen',
    name: '霜雪温泉',
    shortName: '温泉',
    subtitle: '红梅映雪，汤池生烟',
    eggHint: '池外飘雪池内恒温不冻，竹筒惊鹿定时“笃”响',
    worldW: WORLD_W,
    worldH: WORLD_H,
    skyY: SKY_Y,
    baseGroundY: (x) => 494 + Math.sin(x * 0.0028 + 0.8) * 22 + Math.sin(x * 0.0075) * 8,
    water: {
      l: 1020,
      r: 1440,
      bankW: 90,
      depth: 54,
      surfaceDrop: 14,
      colorDay: [186, 44, 68],
      colorNight: [204, 38, 38],
      canFreeze: false,
      freezeTemp: -30,
      kind: 'onsen',
    },
    skyPalette: SNOW_SKY,
    groundBySeason: { spring: [204, 18, 86], summer: [198, 16, 82], autumn: [206, 16, 85], winter: [208, 18, 92] },
    hills: [
      { par: 0.22, seed: 4.5, base: 320, amp: 76, col: [212, 18, 76], step: 26 },
      { par: 0.45, seed: 2.1, base: 378, amp: 52, col: [210, 16, 68], step: 22 },
      { par: 0.70, seed: 5.8, base: 432, amp: 32, col: [212, 14, 62], step: 18 },
    ],
    foliage: 'snow',
    physics: {
      tempOffset: -10,
      windMult: 0.9,
      rainProb: 0.55,
      evapRate: 1.6,
      shishiPeriod: 24,
      ambientParticle: 'snow',
    },
    scenery: (g) => {
      const sl = g.shoreL ?? 1020
      const sr = g.shoreR ?? 1440
      return [
        { key: 'pine', x: 320 },
        { key: 'house', x: 560 },
        { key: 'lantern', x: 840, lit: true },
        { key: 'stone', x: sl - 36 },
        { key: 'shishi', x: sr + 36 },
        { key: 'plum', x: 1680 },
        { key: 'lantern', x: 1860, lit: true },
        { key: 'pine', x: 2080 },
      ]
    },
  },

  sea: {
    id: 'sea',
    name: '潮汐纸海',
    shortName: '纸海',
    subtitle: '孤塔守潮，纸船逐浪',
    eggHint: '海面随昼夜涨落潮，退潮露贝壳，入夜灯塔扫光',
    worldW: WORLD_W,
    worldH: WORLD_H,
    skyY: 145,
    baseGroundY: (x) => {
      // 左侧 0..1040 为礁石高地与缓降沙滩，右侧入海
      const hill = 486 + Math.sin(x * 0.0032) * 16 + Math.sin(x * 0.0085 + 0.7) * 6
      return hill
    },
    water: {
      l: 1060,
      r: WORLD_W + 120,
      bankW: 130,
      depth: 74,
      surfaceDrop: 14,
      openRight: true,
      colorDay: [200, 56, 54],
      colorNight: [224, 44, 22],
      canFreeze: false,
      freezeTemp: -25,
      kind: 'sea',
      tideAmp: 12,
    },
    skyPalette: SEA_SKY,
    groundBySeason: { spring: [42, 42, 74], summer: [40, 48, 72], autumn: [36, 40, 66], winter: [38, 22, 76] },
    hills: [
      { par: 0.20, seed: 1.1, base: 360, amp: 38, col: [202, 26, 70], step: 28 },
      { par: 0.42, seed: 3.6, base: 404, amp: 24, col: [198, 28, 62], step: 24 },
      { par: 0.68, seed: 5.0, base: 446, amp: 14, col: [196, 26, 54], step: 20 },
    ],
    foliage: 'sea',
    physics: {
      tempOffset: 3,
      windMult: 1.35,
      rainProb: 0.36,
      evapRate: 1.3,
      ambientParticle: 'none',
    },
    scenery: (g) => {
      const sl = g.shoreL ?? 1060
      const wy = g.waterY ?? 508
      return [
        { key: 'stone', x: 260 },
        { key: 'lighthouse', x: 460, lit: true },
        { key: 'house', x: 740 },
        { key: 'shell', x: sl - 50 },
        { key: 'boat', x: sl + 160, y: wy },
        { key: 'bottle', x: sl + 420, y: wy },
        { key: 'whale', x: sl + 720, y: wy + 26 },
      ]
    },
  },
}

export const SCENE_LIST: SceneConfig[] = [
  SCENES.creek,
  SCENES.cloud,
  SCENES.lantern,
  SCENES.onsen,
  SCENES.sea,
]

export function normalizeSceneId(id?: string): SceneId {
  if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(SCENES, id)) return id as SceneId
  return 'creek'
}

function solveShore(groundY: (x: number) => number, waterY: number, x0: number, x1: number, risingToRight: boolean): number {
  let lo = x0, hi = x1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) * 0.5
    const dy = groundY(mid) - waterY
    if (risingToRight) {
      // 左侧在水里 (dy > 0)，右侧在岸上 (dy < 0)
      if (dy > 0) lo = mid
      else hi = mid
    } else {
      // 左侧在岸上 (dy < 0)，右侧在水里 (dy > 0)
      if (dy < 0) lo = mid
      else hi = mid
    }
  }
  return (lo + hi) * 0.5
}

export function buildSceneGeometry(sceneId?: string): SceneGeometry {
  const scene = SCENES[normalizeSceneId(sceneId)]
  const w = scene.water

  if (!w) {
    const groundY = (x: number) => scene.baseGroundY(x)
    return {
      scene,
      waterY: null,
      waterB: null,
      shoreL: null,
      shoreR: null,
      groundY,
      waterYAt: () => null,
      inWater: () => false,
      safeLandX: (preferX) => Math.max(80, Math.min(scene.worldW - 80, preferX)),
    }
  }

  // 计算左右岸肩处基准地形的最低点（Y 最大值），将安全水面压在岸肩之下至少 surfaceDrop 像素
  const leftBankY = scene.baseGroundY(w.l - w.bankW)
  const rightBankY = w.openRight ? leftBankY : scene.baseGroundY(w.r + w.bankW)
  const minBankClearanceY = Math.max(leftBankY, rightBankY)
  const waterY = minBankClearanceY + Math.max(10, w.surfaceDrop)
  const waterB = waterY + w.depth

  // 凹盆地形函数：在 [l - bankW, l] 平滑下凹到 waterB；非开放海湾在 [r, r + bankW] 平滑回升
  const groundY = (x: number): number => {
    const base = scene.baseGroundY(x)
    if (x <= w.l - w.bankW) return base
    if (!w.openRight && x >= w.r + w.bankW) return base
    if (x < w.l) {
      const k = smoothstep((x - (w.l - w.bankW)) / w.bankW)
      return base * (1 - k) + waterB * k
    }
    if (w.openRight || x <= w.r) {
      return waterB
    }
    const k = smoothstep((x - w.r) / w.bankW)
    return waterB * (1 - k) + base * k
  }

  const shoreL = solveShore(groundY, waterY, w.l - w.bankW, w.l, false)
  const shoreR = w.openRight
    ? scene.worldW + 120
    : solveShore(groundY, waterY, w.r, w.r + w.bankW, true)

  const waterYAt = (pondLevel = 1, dayFrac = 0.5) => {
    const lvlDelta = (1 - pondLevel) * 6 // 水多时略升，水少时略降
    const tide = w.tideAmp ? Math.sin(dayFrac * Math.PI * 2) * w.tideAmp : 0
    // 严格保证水面不超过岸肩 - 4px
    return Math.min(waterB - 14, Math.max(minBankClearanceY + 4, waterY + lvlDelta + tide))
  }

  const inWater = (x: number) => x > shoreL + 4 && x < shoreR - 4

  const safeLandX = (preferX: number, rnd: () => number = Math.random) => {
    let x = Math.max(90, Math.min(scene.worldW - 90, preferX))
    if (x > shoreL - 28 && x < shoreR + 28) {
      if (w.openRight) {
        x = Math.max(120, shoreL - 60 - rnd() * 260)
      } else {
        const goLeft = Math.abs(x - shoreL) < Math.abs(x - shoreR)
        x = goLeft ? Math.max(100, shoreL - 55 - rnd() * 160) : Math.min(scene.worldW - 100, shoreR + 55 + rnd() * 160)
      }
    }
    return x
  }

  return {
    scene,
    waterY,
    waterB,
    shoreL,
    shoreR,
    groundY,
    waterYAt,
    inWater,
    safeLandX,
  }
}
