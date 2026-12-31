// 凡几 · 纸性引擎 基础类型

export type Move =
  | 'walk' | 'hop' | 'fly' | 'swim' | 'amphi' | 'float' | 'static' | 'crawl' | 'drift'

export interface CustomPoly {
  role: 'm' | 'a' | 'd' | 'l' | 'w' | 'k' | 'o' | 'y' | 'r' | 'g' | 'b' | 'sky' | 'pink' | 'gray' | 'glow'
  pts: number[]
  part?: 'wing' | 'tail' | 'leg' | 'leg2' | 'head' | 'spin' | 'flame' | 'eye' | 'canopy'
  flat?: boolean
}

export interface Look {
  ear?: string; tail?: string; snout?: string; pattern?: string; neck?: string
  h: number; s: number; l: number
  ah?: number; as?: number; al?: number // accent
  rainbow?: boolean; ghost?: boolean; gold?: boolean
  customId?: string
  customPolys?: CustomPoly[]
}

/** 元素：在世界里以粒子或光环形式传播 */
export type Element =
  | 'rain' | 'snow' | 'heat' | 'cold' | 'light' | 'wind' | 'sound' | 'scent'
  | 'heart' | 'spark' | 'steam' | 'magic' | 'pollen' | 'ash' | 'petal' | 'bubble' | 'gloom'

export interface Concept {
  key: string
  name: string
  body: string
  look: Look
  move: Move
  size: number
  tags: string[]
  eats: string[]
  emits: Element[]
  /** 生成时的初始状态（例如“被雨淋湿的小狗”） */
  init?: Partial<EntState>
  /** 这个概念是怎样被推断出来的，用于界面解释 */
  origin?: string
  water?: number
}

export interface EntState {
  wet: number        // 0~1 湿
  frozen: number     // 0~1 结霜/冻住
  scorch: number     // 0~1 熏痕（纸不会被烧掉）
  burning: number    // 只有非纸笺的生成物会真的燃烧
  asleep: boolean
  mood: number       // -1 难过 ~ 1 开心
  glow: number       // 发光
  lit: boolean       // 灯/蜡烛是否点亮
  water: number      // 云的含水
  charge: number     // 带电
  stage: number      // 生长阶段
  snowy: number      // 身上的雪
  tint: number       // 彩虹染色 0~1
  sticky: number     // 粘了蜂蜜
  full: number       // 饱
  scared: number     // 受惊
  fly: boolean       // 被魔法变得会飞
}

export const freshState = (): EntState => ({
  wet: 0, frozen: 0, scorch: 0, burning: 0, asleep: false, mood: 0, glow: 0, lit: false,
  water: 0, charge: 0, stage: 0, snowy: 0, tint: 0, sticky: 0, full: 0, scared: 0, fly: false,
})
