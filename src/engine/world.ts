// 凡几 v5 · 纸庭世界模拟
// 物质 = 概念(标签) + 状态；元素以粒子/光环传播；接触触发配方；每个事件挂在一条“连锁”上
import type { Concept, Element, EntState } from './types'
import { freshState } from './types'
import { LEX } from './lexicon'
import { compose, hash } from './compose'
import { RULES } from './rules'
import {
  WORLD_W, WORLD_H, SKY_Y,
  buildSceneGeometry, normalizeSceneId,
  type SceneConfig, type SceneGeometry, type SceneId,
} from './scenes'

export { WORLD_W, WORLD_H, SKY_Y }
export type { SceneId, SceneConfig, SceneGeometry }

const DEFAULT_GEOM = buildSceneGeometry('creek')
export const POND_L = DEFAULT_GEOM.shoreL ?? 1080
export const POND_R = DEFAULT_GEOM.shoreR ?? 1500
export const POND_Y = DEFAULT_GEOM.waterY ?? 516
export const POND_B = DEFAULT_GEOM.waterB ?? 578
export const DAY_LEN = 600 // 一天 10 分钟

export const groundY = (x: number) => DEFAULT_GEOM.groundY(x)
export const inPond = (x: number) => DEFAULT_GEOM.inWater(x)

export const has = (e: Ent, t: string) => e.c.key === t || e.c.tags.includes(t)
export const any = (e: Ent, ...t: string[]) => t.some(x => has(e, x))
export const isAnimal = (e: Ent) => has(e, 'animal')
export const isSky = (e: Ent) => (has(e, 'sun') || has(e, 'moon')) && e.scenery
/** 蜡烛或灯笼：未点亮时不应发光、发热或引虫 */
export const isLamp = (e: Ent) => has(e, 'candle') || has(e, 'lantern') || e.c.body === 'candle' || e.c.body === 'lantern'
export const isLitLight = (e: Ent) => isLamp(e) ? e.s.lit : (e.c.emits.includes('light') || e.s.lit || e.s.glow > 0.5)
export const isLitHeat = (e: Ent) => ((isLamp(e) ? e.s.lit && e.c.emits.includes('heat') : e.c.emits.includes('heat')) && !isSky(e)) || e.s.burning > 0

/**
 * 纸笺/受保护的东西不该被吃掉、烧掉、拆掉。
 * 温和模式下所有纸笺都受保护；野性模式下只有冒险纸笺（adventurous）才接受这些事件。
 * 保护判定优先看 note.protected / 概念标签 protected，其次看 adventurous。
 */
export const isGuarded = (e: Ent, w: World) => {
  if (e.c.tags.includes('protected') || !!e.note?.protected) return true
  if (!e.note) return false
  const adventurous = e.note.adventurous ?? e.c.tags.includes('adventurous')
  return w.gentle || !adventurous
}

let NEXT_ID = 1

export interface NoteRef {
  id: string; author: string; mine: boolean; text?: string
  /** 纸笺心情（由主 Agent 写入概念属性，这里仅随纸笺一起保存） */
  mood?: string
  /** 受保护：任何模式下都不被吃掉/烧掉/拆掉 */
  protected?: boolean
  /** 冒险：野性模式下愿意参与更野的事件 */
  adventurous?: boolean
  /** 画活了：纸庭里用纸笺上的手绘代替折纸造型 */
  alive?: boolean
  /** 八音盒旋律（轻戳该纸生灵时也会轻轻奏响） */
  melody?: number[]
  /** 回折一封 · 两相羁绊指向的另一张纸笺 ID 与折物名 */
  replyToId?: string
  replyToPhrase?: string
}

export interface DuetSpawn {
  id: string
  kind: 'biyi' | 'bingdi' | 'starbottle' | 'tongxin'
  title: string
  myPhrase: string
  peerPhrase: string
  myAuthor: string
  peerAuthor: string
  at: number
}

/** 判断两只纸庭实体是否互为「回折一封 · 两相羁绊」 */
export const areBonded = (a: Ent, b: Ent): boolean =>
  !!(a.note && b.note && (
    (a.note.replyToId && a.note.replyToId === b.note.id) ||
    (b.note.replyToId && b.note.replyToId === a.note.id)
  ))

export class Ent {
  id: number
  c: Concept
  s: EntState
  x = 0; y = 0; vx = 0; vy = 0
  face = 1
  r: number
  note?: NoteRef
  scenery = false
  generated = false
  life = Infinity
  age = 0
  fold = 1
  phase = Math.random() * 10
  // 行为
  tx: number | null = null
  ty: number | null = null
  wanderT = 0
  seek: { id: number; why: string; t: number } | null = null
  shelter: number | null = null
  shelterT = 0
  ride: number | null = null
  rideT = 0
  inside: number | null = null
  insideT = 0
  falling = false
  held = false
  flyT = 0
  friends: Record<number, number> = {}
  chain: number | null = null
  chainT = -99
  emitT: Record<string, number> = {}
  cd: Record<string, number> = {}
  bubble: { text: string; t: number } | null = null
  open = false
  sadCloud = false
  burnT = 0
  tmp = false
  pokeCount = 0
  lastPokeT = -99

  constructor(c: Concept, x: number, y: number) {
    this.id = NEXT_ID++
    this.c = c
    this.s = { ...freshState(), ...(c.init || {}) }
    this.x = x; this.y = y
    this.r = 18 + c.size * 13
    if (c.tags.includes('sad') || (this.s.mood < -0.5)) this.sadCloud = true
  }
}

export interface Particle {
  k: Element | 'seed' | 'drip' | 'bolt' | 'ripple' | 'confetti'
  x: number; y: number; vx: number; vy: number; life: number; max: number
  src: number; chain: number | null; root?: string
  hits?: Set<number>; r?: number; h?: number
}

export interface WEvent { t: number; rule: string; ids: number[]; text: string; chain: number; emoji?: string; peer?: boolean }
export interface Chain { id: number; start: number; last: number; events: WEvent[]; written: boolean; ids: Set<number> }
export interface DiaryEntry { t: number; day: number; text: string; len: number; peer: boolean }
export interface CodexEntry { rule: string; names: string; first: number; count: number }
export interface GoneRecord {
  id: string
  name: string
  key: string
  kind: 'eaten' | 'swallowed' | 'melted' | 'burned' | 'sank' | 'morphed' | 'vanished'
  reason: string
  by?: string
  day: number
  t: number
  emoji: string
}

export const ROOT_TEXT: Partial<Record<string, string>> = {
  rain: '{s}下起了雨', snow: '{s}飘起了雪', sound: '{s}出了声', scent: '{s}的香味飘了出来', heart: '{s}冒出了小爱心',
  spark: '{s}迸出火星', steam: '{s}冒着热气', magic: '{s}撒下了魔法', pollen: '{s}的绒球被风吹散', petal: '{s}落下花瓣',
}

export class World {
  ents: Ent[] = []
  parts: Particle[] = []
  events: WEvent[] = []
  chains: Chain[] = []
  diary: DiaryEntry[] = []
  codex: Record<string, CodexEntry> = {}
  gone: GoneRecord[] = []

  /** 记录纸庭中生灵/物件的生态去向（被吃掉、吞入肚子、融化、烧成灰、沉水、蜕变或离开），方便在「去向录」回溯与再折回来 */
  recordGone(e: Ent, kind: GoneRecord['kind'], reason: string, emoji = '🍃', by?: string) {
    if (e.scenery) return
    const key = e.c.key.replace(/^w:/, '')
    if (['puddle', 'steam', 'ash', 'snowpile'].includes(key) && kind === 'vanished') return
    const last = this.gone[this.gone.length - 1]
    if (last && last.name === e.c.name && last.kind === kind && Math.abs(this.t - last.t) < 4) return
    this.gone.push({
      id: `${e.id}-${Math.floor(this.t * 10)}-${this.gone.length}`,
      name: e.c.name,
      key: e.c.name || key,
      kind,
      reason,
      by,
      day: this.day,
      t: this.t,
      emoji,
    })
    if (this.gone.length > 80) this.gone.splice(0, this.gone.length - 80)
  }
  newDiscoveries: { key: string; text: string; t: number }[] = []
  t = DAY_LEN * 0.32
  speed = 1
  seed: number
  rnd: () => number
  season = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date().getMonth()]
  gentle = true
  pondIce = 0
  pondLevel = 1
  groundWet = 0
  vapor = 0
  rainLevel = 0
  windBase = 0.4
  windSpell = 0
  gust = 0
  gustDir = 1
  peerName = 'TA'
  myName = '我'
  /** 已触发过双人同庭合折的纸笺配对键（持久化防重复生成） */
  duetPairs = new Set<string>()
  /** 待同步到纸约纪念册的新合折信物队列 */
  pendingDuets: DuetSpawn[] = []
  /** 当前在途慢递纸笺数量与预计送达提示（供纸庭天空飞鸽渲染） */
  transitCount = 0
  transitEta = ''
  geom: SceneGeometry
  private grid = new Map<number, Ent[]>()
  private evThrottle = new Map<string, number>()
  private auraT = 0
  private contactT = 0
  private pairCd = new Map<string, number>()
  private nextChain = 1
  private lastNight = false
  private shishiT = 0

  constructor(seed = 7, sceneId: SceneId = 'creek') {
    this.seed = seed
    this.geom = buildSceneGeometry(sceneId)
    let a = seed >>> 0
    this.rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  }

  get scene(): SceneConfig { return this.geom.scene }
  get sceneId(): SceneId { return this.geom.scene.id }
  groundY(x: number) { return this.geom.groundY(x) }
  waterYNow() { return this.geom.waterYAt(this.pondLevel, this.dayFrac) }
  inWater(x: number) { return this.geom.inWater(x) }
  safeLandX(x: number) { return this.geom.safeLandX(x, this.rnd) }

  /** 切换纸境：重算地形几何、替换布景，并将住户纸笺安全落位 */
  setScene(sceneId: SceneId, silent = false) {
    const nid = normalizeSceneId(sceneId)
    if (this.geom.scene.id === nid && this.ents.some(e => e.scenery)) return
    this.geom = buildSceneGeometry(nid)
    this.pondIce = 0
    // 清除旧场景风景（保留纸笺与太阳/月亮）
    this.ents = this.ents.filter(e => !e.scenery || isSky(e))
    this.populateScenery()
    // 重新将保留实体贴合到新地形（避开新水域）
    for (const e of this.ents) {
      if (isSky(e) || e.inside) continue
      const isWaterKind = e.c.move === 'swim' || has(e, 'floats') || has(e, 'water_plant')
      if (!isWaterKind && e.c.move !== 'fly' && e.c.move !== 'float') {
        e.x = this.safeLandX(e.x)
      } else if (isWaterKind && this.geom.shoreL !== null && this.geom.shoreR !== null) {
        const span = Math.min(WORLD_W - 80, this.geom.shoreR) - this.geom.shoreL
        e.x = this.geom.shoreL + Math.max(24, span * (0.2 + this.rnd() * 0.6))
      }
      e.y = this.restY(e, e.x)
      e.tx = null; e.ty = null
    }
    if (!silent) {
      this.ev('scene.change', [], `纸庭换境，眼下是「${this.scene.name}」——${this.scene.subtitle}`, { emoji: '🏞️' })
    }
  }

  private populateScenery() {
    if (!this.ents.some(e => has(e, 'sun') && e.scenery)) {
      const sun = this.spawn(this.C('sun'), 300, 100, { scenery: true }); sun.c.size = 3
    }
    if (!this.ents.some(e => has(e, 'moon') && e.scenery)) {
      const moon = this.spawn(this.C('moon'), 300, 100, { scenery: true }); moon.c.size = 2.4
    }
    for (const item of this.scene.scenery(this.geom)) {
      const e = this.spawn(this.C(item.key), item.x, item.y, { scenery: true })
      if (item.size) { e.c.size = item.size; e.r = 18 + item.size * 13 }
      if (item.lit !== undefined) e.s.lit = item.lit
    }
  }

  /** 戳一戳 / 逗一逗：让纸庭里的小生灵更有活、有人味 */
  poke(e: Ent) {
    if (this.t - e.lastPokeT > 12) e.pokeCount = 0
    e.lastPokeT = this.t
    e.pokeCount++
    e.s.asleep = false
    e.s.mood = Math.min(1, e.s.mood + 0.25)
    if (e.c.move !== 'static' && e.c.move !== 'float') { e.vy = -115; e.falling = true }
    const lines = [
      '别戳啦，纸要皱了',
      '在呢在呢，刚在发呆',
      '今天精神状态挺美丽',
      '再戳给你折个元宝',
      '贴贴～',
      '是不是有点想 TA 了？',
      '摸鱼被你抓住了',
      '本纸生灵很忙的！',
    ]
    const pick = e.pokeCount >= 3
      ? ['好啦好啦陪你玩！', '暴富好运接住！', '别戳啦快放我去找朋友'][Math.floor(this.rnd() * 3)]
      : lines[Math.floor(this.rnd() * lines.length)]
    e.bubble = { text: pick, t: 2.6 }
    if (e.pokeCount >= 3) {
      e.pokeCount = 0
      e.s.glow = 0.9
      for (let i = 0; i < 6; i++) this.emit(i % 2 ? 'heart' : 'magic', e.x + (this.rnd() - 0.5) * 30, e.y - e.r, (this.rnd() - 0.5) * 70, -40 - this.rnd() * 40, 3, e)
      this.ev('poke.fun', [e], `你连戳了${e.c.name}三下，它抖出一串星星说「${pick}」`, { emoji: '✨' })
    } else {
      this.emit('heart', e.x, e.y - e.r, (this.rnd() - 0.5) * 30, -30, 2.5, e)
    }
  }

  // ---------- 时间与天气 ----------
  get dayFrac() { return ((this.t % DAY_LEN) + DAY_LEN) % DAY_LEN / DAY_LEN }
  get day() { return Math.floor(this.t / DAY_LEN) + 1 }
  get isNight() { const d = this.dayFrac; return d < 0.22 || d > 0.8 }
  get bright() { return Math.max(0, Math.min(1, 0.5 - Math.cos(this.dayFrac * Math.PI * 2) * 0.75)) }
  get temp() {
    const base = { spring: 15, summer: 27, autumn: 13, winter: 1 }[this.season] ?? 15
    return base + this.scene.physics.tempOffset - Math.cos(this.dayFrac * Math.PI * 2) * 6 - this.rainLevel * 3
  }
  wind(x = 0) {
    const w0 = (this.windBase * (0.6 + 0.4 * Math.sin(this.t * 0.05)) + Math.sin(this.t * 0.31 + x * 0.003) * 0.25) * this.scene.physics.windMult
    return w0 * (this.windSpell > 0 ? 2.4 : 1) + this.gust * this.gustDir
  }
  get raining() { return this.rainLevel > 0.15 }
  get sunOut() { return !this.isNight && this.bright > 0.45 && this.ents.filter(e => has(e, 'raincloud') && e.s.water > 0.3).length < 2 }

  // ---------- 生成 ----------
  spawn(c: Concept, x?: number, y?: number, opt: Partial<Ent> = {}): Ent {
    const rawX = x ?? 120 + this.rnd() * (WORLD_W - 240)
    const isWaterKind = c.move === 'swim' || c.tags.includes('floats') || c.tags.includes('water_plant')
    const px = x !== undefined ? x : (isWaterKind || c.move === 'fly' || c.move === 'float' ? rawX : this.safeLandX(rawX))
    const e = new Ent(c, px, 0)
    Object.assign(e, opt)
    e.y = y ?? this.restY(e, px)
    if (has(e, 'raincloud') && c.key !== 'cloud') e.s.water = 0.7
    if (has(e, 'cloud') && c.key === 'cloud') e.s.water = 0.2
    if (has(e, 'balloon')) e.y = this.restY(e, px)
    this.ents.push(e)
    return e
  }
  restY(e: Ent, x: number) {
    const m = e.c.move
    const wy = this.waterYNow()
    if (e.c.body === 'sun' || e.c.body === 'moon' || has(e, 'celestial')) return 70 + this.rnd() * 60
    if (m === 'float') return has(e, 'cloud') ? 70 + this.rnd() * 70 : 150 + this.rnd() * 120
    if (m === 'fly') return 160 + this.rnd() * 150
    if (m === 'swim') return wy !== null && this.inWater(x) ? wy + 12 + this.rnd() * 36 : this.groundY(x)
    if ((has(e, 'floats') || has(e, 'water_plant')) && wy !== null && this.inWater(x)) return wy
    return this.groundY(x)
  }
  C(key: string) { return compose(LEX[key] ? LEX[key].name : key) }
  name(e: Ent | undefined) { return e ? e.c.name : '一阵风' }
  get(id: number | null | undefined) { return id ? this.ents.find(e => e.id === id) : undefined }

  // ---------- 事件与连锁 ----------
  ev(rule: string, ids: (Ent | undefined)[], text: string, opt: { from?: Ent | Particle; emoji?: string; root?: string } = {}) {
    const list = ids.filter(Boolean) as Ent[]
    const dk = rule + ':' + list.map(e => e.id).join(',')
    if ((this.evThrottle.get(dk) ?? -99) > this.t - 25) return
    this.evThrottle.set(dk, this.t)
    if (this.evThrottle.size > 2000) this.evThrottle.clear()
    let chainId: number | null = null
    const f = opt.from as any
    const fromParticle = !!f && 'k' in f
    if (f && 'chain' in f && f.chain && this.alive(f.chain)) chainId = f.chain
    if (!chainId && !fromParticle) for (const e of list) if (e.chain && this.t - e.chainT < 8 && this.alive(e.chain)) { chainId = e.chain; break }
    let ch: Chain
    if (chainId) ch = this.chains.find(c => c.id === chainId)!
    else {
      ch = { id: this.nextChain++, start: this.t, last: this.t, events: [], written: false, ids: new Set() }
      this.chains.push(ch)
      if (opt.root) ch.events.push({ t: this.t, rule: 'root', ids: [], text: opt.root, chain: ch.id })
    }
    if (f && 'chain' in f) f.chain = ch.id
    if (f instanceof Ent) { f.chain = ch.id; f.chainT = this.t; ch.ids.add(f.id) }
    if (ch.events.length > 80) return
    const peer = list.some(e => e.note && !e.note.mine)
    const evt: WEvent = { t: this.t, rule, ids: list.map(e => e.id), text, chain: ch.id, emoji: opt.emoji, peer }
    ch.events.push(evt); ch.last = this.t
    for (const e of list) { e.chain = ch.id; e.chainT = this.t; ch.ids.add(e.id) }
    this.events.push(evt)
    if (this.events.length > 400) this.events.splice(0, 100)
    const key = `${rule}|${list.map(e => e.c.name).join('+')}`
    if (!this.codex[key]) {
      this.codex[key] = { rule, names: list.map(e => e.c.name).join(' ＋ '), first: this.t, count: 1 }
      this.newDiscoveries.push({ key, text, t: this.t })
      if (this.newDiscoveries.length > 30) this.newDiscoveries.shift()
    } else this.codex[key].count++
    return evt
  }
  alive(id: number) { const c = this.chains.find(c => c.id === id); return !!c && this.t - c.last < 15 && c.events.length < 80 }
  chainOf(id: number) { return this.chains.find(c => c.id === id) }

  private closeChains() {
    for (const ch of this.chains) {
      if (!ch.written && this.t - ch.last > 12) {
        ch.written = true
        const evs = ch.events.filter(e => e.rule !== 'greet')
        const real = ch.events.filter(e => e.rule !== 'root')
        if (real.length === 0) continue
        if (real.length === 1 && ['greet', 'chase', 'play', 'emote'].includes(real[0].rule)) continue
        const conn = ['，', '，恰逢', '，惹得', '，竟叫', '，转眼', '，顺带', '，一时间']
        const parts = (evs.length ? evs : ch.events).slice(0, 9).map(e => e.text.replace(/[。！!]$/, ''))
        let text = parts[0]
        for (let i = 1; i < parts.length; i++) text += conn[i % conn.length] + parts[i]
        text += (ch.events.length > 9 ? '……满庭热闹停不下来。' : '。')
        this.diary.push({ t: ch.start, day: Math.floor(ch.start / DAY_LEN) + 1, text, len: real.length, peer: real.some(e => e.peer) })
        if (this.diary.length > 300) this.diary.shift()
      }
    }
    this.chains = this.chains.filter(c => this.t - c.last < 40)
  }

  // ---------- 发射粒子 ----------
  emit(k: Particle['k'], x: number, y: number, vx: number, vy: number, life: number, src?: Ent, root?: string, extra: Partial<Particle> = {}) {
    if (this.parts.length > 900) return
    const chain = src && src.chain && this.t - src.chainT < 12 && this.alive(src.chain) ? src.chain : null
    const rt = root ?? (src && ROOT_TEXT[k] ? ROOT_TEXT[k]!.replace('{s}', src.c.name) : undefined)
    this.parts.push({ k, x, y, vx, vy, life, max: life, src: src ? src.id : 0, chain, root: rt, ...extra })
  }

  // ---------- 从纸庭外面飘进来的事：轻语、心情天气、纪念日 ----------
  private noteCenter() {
    const ns = this.ents.filter(e => e.note && !e.inside)
    if (!ns.length) { const h = this.ents.find(e => has(e, 'house')); return h ? h.x + 160 : 800 }
    return ns.reduce((a, e) => a + e.x, 0) / ns.length
  }
  private pickNote(mine?: boolean) {
    const ns = this.ents.filter(e => e.note && !e.inside && (mine === undefined || e.note.mine === mine))
    const all = ns.length ? ns : this.ents.filter(e => e.note && !e.inside)
    return all.length ? all[Math.floor(this.rnd() * all.length)] : undefined
  }

  /** 轻语：对方没写字，只是想让你知道。who 是对方的名字；mine 表示落在谁写的纸笺上 */
  nudge(k: string, who: string, mineSide = true) {
    const R = this.rnd
    const t = this.pickNote(mineSide)
    const x = t ? t.x : this.noteCenter(), y = t ? t.y - t.r * 1.4 : 380
    const nm = t ? t.c.name : '纸庭'
    switch (k) {
      case 'miss': {
        const p = this.spawn(this.C('plane'), Math.max(40, x - 420), 120, { generated: true, life: 45, fold: 0.4 })
        p.c = { ...p.c, name: `${who}的纸飞机`, move: 'fly' }
        p.flyT = 16; p.tx = x; p.ty = y - 30; p.vx = 120
        for (let i = 0; i < 10; i++) this.emit('heart', x + (R() - 0.5) * 60, y - 50 - R() * 30, (R() - 0.5) * 50, -10 + R() * 30, 7, undefined, `${who}说想你了`)
        this.ev('nudge.miss', [p, t], `${who}折了一只纸飞机飞进纸庭，在${nm}头顶抖落一串小爱心`, { emoji: '💌', root: `${who}说想你了` })
        break
      }
      case 'morning': {
        this.useTool('sun', x, 200, 1)
        for (const e of this.ents) if (e.s.asleep && isAnimal(e)) { e.s.asleep = false; e.bubble = { text: '早！', t: 2 } }
        this.ev('nudge.morning', [t], `${who}说了声早安，纸庭里的大家都醒了`, { emoji: '🌤', root: `${who}说早安` })
        break
      }
      case 'night': {
        for (let i = 0; i < 18; i++) this.emit('magic', x + (R() - 0.5) * 360, 80 + R() * 160, (R() - 0.5) * 30, 18 + R() * 20, 6, undefined, `${who}说晚安`)
        let n = 0
        for (const e of this.ents) if (e.note && isAnimal(e) && !e.inside && n < 6) { e.s.asleep = true; e.bubble = { text: '晚安', t: 2.5 }; n++ }
        this.ev('nudge.night', [t], `${who}说了晚安，星星粉落下来，${n ? '大家一个个睡着了' : '纸庭安静了下来'}`, { emoji: '🌙', root: `${who}说晚安` })
        break
      }
      case 'hug': {
        const cx = this.noteCenter()
        for (const e of this.ents) if (e.note && !e.inside && e.c.move !== 'static') { e.tx = cx + (R() - 0.5) * 140; e.wanderT = 8; e.s.mood = Math.min(1, e.s.mood + 0.5) }
        for (let i = 0; i < 14; i++) this.emit('heart', cx + (R() - 0.5) * 200, 330 + R() * 80, (R() - 0.5) * 40, -26 - R() * 20, 6, undefined, `${who}抱了抱你`)
        this.ev('nudge.hug', [t], `${who}的抱抱落下来，纸庭里的大家都往一块儿凑`, { emoji: '🫂', root: `${who}抱了抱你` })
        break
      }
      case 'pat': {
        if (t) { t.s.mood = 1; t.s.tint = Math.max(t.s.tint, 0.3); t.bubble = { text: '嘿嘿', t: 2.5 }; t.sadCloud = false }
        for (let i = 0; i < 8; i++) this.emit('magic', x + (R() - 0.5) * 30, y - 10, (R() - 0.5) * 40, -20 - R() * 20, 3, undefined, `${who}摸了摸头`)
        this.ev('nudge.pat', [t], `${who}隔着纸庭摸了摸${nm}的头，它眯起了眼睛`, { emoji: '🖐', root: `${who}摸了摸头` })
        break
      }
      case 'cheer': {
        for (const e of this.ents) if (e.note && !e.inside) { e.s.glow = 1; e.s.mood = Math.min(1, e.s.mood + 0.4); if (e.c.move !== 'fly' && e.c.move !== 'float' && e.c.move !== 'static') { e.vy = -160; e.falling = true } }
        for (let i = 0; i < 24; i++) this.emit('confetti', x + (R() - 0.5) * 80, y - 60, (R() - 0.5) * 220, -R() * 160, 3, undefined, `${who}喊了声加油`)
        this.ev('nudge.cheer', [t], `${who}在纸庭外面喊了声加油，大家一起蹦了起来`, { emoji: '✊', root: `${who}喊了声加油` })
        break
      }
      case 'star': {
        const st = this.spawn(this.C('star'), x, 40, { generated: true, life: 180, falling: true, fold: 0.2 })
        this.ev('nudge.star', [st], `${who}叠的一颗星星落进了纸庭`, { emoji: '⭐', root: `${who}叠了一颗星星` })
        break
      }
      default:
        break
    }
  }

  /** 心情天气：某人今天的天气飘到纸庭上空。同一个人的旧天气会被换掉 */
  weatherOf(k: string, who: string) {
    const key = `weather:${who}`
    for (const e of this.ents) if (e.c.key === key) e.life = Math.min(e.life, e.age + 2)
    const x = this.noteCenter() + (this.rnd() - 0.5) * 300
    const make = (base: string, name: string, water: number) => {
      const c = this.C(base); c.key = key; c.name = name
      const e = this.spawn(c, x, 90, { generated: true, life: 600, fold: 0.3 })
      e.s.water = water
      return e
    }
    let e: Ent | undefined, text = ''
    switch (k) {
      case 'rain': e = make('raincloud', `${who}的小雨`, 1); text = `${who}今天是小雨，一朵乌云飘到了纸庭上空`; break
      case 'storm': e = make('storm', `${who}的雷雨`, 1.2); text = `${who}今天心里打雷，雷雨云压了过来`; break
      case 'snow': { e = make('cloud', `${who}的雪`, 1); e.c = { ...e.c, emits: ['snow'] }; text = `${who}今天下雪，纸庭也飘起了雪`; break }
      case 'cloudy': e = make('cloud', `${who}的云`, 0.3); text = `${who}今天多云，一朵云慢慢飘过`; break
      case 'rainbow': { const c = this.C('rainbow'); c.key = key; c.name = `${who}的彩虹`; e = this.spawn(c, x, undefined, { generated: true, life: 240, fold: 0 }); text = `${who}说雨过天晴，纸庭挂起一道彩虹`; break }
      default: { this.useTool('sun', x, 200, 1); text = `${who}今天是晴天，纸庭也跟着亮了` }
    }
    this.ev('weather.peer', e ? [e] : [], text, { emoji: k === 'rain' ? '🌧' : k === 'storm' ? '⛈' : k === 'snow' ? '❄️' : k === 'rainbow' ? '🌈' : '☀️', root: text })
  }

  /** 纪念日 / 见面日：放一场烟火，点亮所有灯 */
  festival(label: string) {
    const cx = this.noteCenter()
    for (let i = 0; i < 3; i++) {
      const f = this.spawn(this.C('firework'), cx + (i - 1) * 180, undefined, { generated: true, life: 90, fold: 0.5 })
      this.boom(f)
    }
    for (const e of this.ents) if (has(e, 'lantern') || has(e, 'candle') || has(e, 'light_at_night')) e.s.lit = true
    for (const e of this.ents) if (e.note) { e.s.mood = 1; e.bubble = { text: '🎉', t: 3 } }
    this.ev('fest.day', [], `${label}，纸庭里放起了烟火`, { emoji: '🎆', root: label })
  }

  /** 用户的手：在世界里放一点元素 */
  useTool(tool: string, x: number, y: number, dir = 1) {
    const R = this.rnd
    const T: Record<string, string> = { rain: '你招来一阵雨', snow: '你撒下一把雪', spark: '你划了一根火柴', wind: '你吹了一口气', sun: '你拨开了云', cold: '你呵出一口寒气', heart: '你轻轻比了个心', magic: '你撒了一把星星粉', sound: '你拍了拍手', seed: '你埋下一把种子' }
    const root = T[tool]
    if (tool === 'rain') for (let i = 0; i < 40; i++) this.emit('rain', x + (R() - 0.5) * 160, 40 + R() * 60, 0, 120 + R() * 80, 6, undefined, root)
    if (tool === 'snow') for (let i = 0; i < 40; i++) this.emit('snow', x + (R() - 0.5) * 180, 40 + R() * 60, 0, 30 + R() * 20, 14, undefined, root)
    if (tool === 'spark') for (let i = 0; i < 14; i++) this.emit('spark', x, y, (R() - 0.5) * 220, -R() * 200, 1.4, undefined, root)
    if (tool === 'heart') for (let i = 0; i < 8; i++) this.emit('heart', x + (R() - 0.5) * 40, y, (R() - 0.5) * 40, -30 - R() * 30, 5, undefined, root)
    if (tool === 'magic') for (let i = 0; i < 22; i++) this.emit('magic', x + (R() - 0.5) * 60, y + (R() - 0.5) * 40, (R() - 0.5) * 80, (R() - 0.5) * 80, 3, undefined, root)
    if (tool === 'sound') this.emit('sound', x, y, 0, 0, 1.6, undefined, root, { r: 0, hits: new Set() })
    if (tool === 'seed') for (let i = 0; i < 5; i++) this.emit('seed', x + (R() - 0.5) * 120, y - 40, (R() - 0.5) * 60, -40, 6, undefined, root)
    if (tool === 'wind') {
      this.gust = 2.2; this.gustDir = dir
      for (let i = 0; i < 18; i++) this.emit('wind', x - dir * 80 + (R() - 0.5) * 60, y + (R() - 0.5) * 120, dir * (260 + R() * 120), 0, 1.6, undefined, root)
      for (const e of this.near(x, y, 260)) this.applyWind(e, 2, undefined, root)
    }
    if (tool === 'sun') {
      this.rainLevel = 0
      for (const e of this.ents) if (has(e, 'cloud') && Math.abs(e.x - x) < 300) e.s.water = Math.max(0, e.s.water - 0.5)
      for (const e of this.near(x, y, 320)) this.applyHeat(e, 2, undefined, root)
      for (let i = 0; i < 10; i++) this.emit('light', x + (R() - 0.5) * 200, 20, 0, 160, 2.4, undefined, root)
    }
    if (tool === 'cold') {
      for (const e of this.near(x, y, 240)) this.applyCold(e, 2.5, undefined, root)
      for (let i = 0; i < 16; i++) this.emit('cold', x + (R() - 0.5) * 120, y + (R() - 0.5) * 80, (R() - 0.5) * 60, (R() - 0.5) * 60, 1.6, undefined, root)
    }
  }

  // ---------- 主循环 ----------
  tick(dtReal: number) {
    const dt = Math.min(0.05, dtReal) * this.speed
    if (dt <= 0) return
    this.t += dt
    this.rainLevel = Math.max(0, this.rainLevel - dt * 0.12)
    this.gust = Math.max(0, this.gust - dt * 0.6)
    if (this.windSpell > 0) this.windSpell -= dt
    else if (this.rnd() < dt / 90) this.windSpell = 20 + this.rnd() * 30
    for (const e of this.ents) this.stepEnt(e, dt)
    this.grid.clear()
    for (const e of this.ents) {
      if (e.inside) continue
      const k = Math.floor(e.x / 90)
      let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a) } a.push(e)
    }
    this.stepParticles(dt)
    this.auraT -= dt
    if (this.auraT <= 0) { this.auraT = 0.4; this.auras() }
    this.contactT -= dt
    if (this.contactT <= 0) { this.contactT = 0.25; this.contacts() }
    this.ambient(dt)
    this.closeChains()
    // 清理：纸笺、风景、受保护的东西永远保留；普通造物只留最近的一批，避免无限增长
    const kept: Ent[] = []
    for (const e of this.ents) {
      if (e.age < e.life || e.note || e.scenery || e.c.tags.includes('protected')) { kept.push(e); continue }
      const already = this.gone.some(g => g.name === e.c.name && Math.abs(this.t - g.t) < 6)
      if (!already && !e.tmp) this.recordGone(e, 'vanished', `${e.c.name}在纸庭游历了一阵，悄悄告别离开了`, '🍃')
    }
    this.ents = kept
    const transient = this.ents.filter(e => !e.note && !e.scenery && !e.c.tags.includes('protected'))
    if (transient.length > 200) {
      const drop = new Set(transient.slice(0, transient.length - 200))
      this.ents = this.ents.filter(e => !drop.has(e))
    }
  }

  near(x: number, y: number, r: number) {
    const out: Ent[] = []
    const k0 = Math.floor((x - r) / 90), k1 = Math.floor((x + r) / 90)
    for (let k = k0; k <= k1; k++) {
      const a = this.grid.get(k); if (!a) continue
      for (const e of a) { const dx = e.x - x, dy = (e.y - e.r * 0.6) - y; if (dx * dx + dy * dy < r * r) out.push(e) }
    }
    return out
  }

  private ambient(dt: number) {
    const night = this.isNight
    if (night !== this.lastNight) {
      this.lastNight = night
      if (!night) {
        const roo = this.ents.find(e => has(e, 'morning_call') || has(e, 'chicken'))
        if (roo) { roo.bubble = { text: '喔喔喔——', t: 3 }; this.emit('sound', roo.x, roo.y - roo.r, 0, 0, 1.8, roo, `天亮了，${roo.c.name}打起了鸣`, { r: 0, hits: new Set() }) }
        for (const e of this.ents) if (e.s.asleep && !has(e, 'night') && !e.inside) {
          e.s.asleep = false
          if (has(e, 'tired') || has(e, 'sleepy') || e.s.mood < -0.2) {
            e.s.mood = Math.min(1, e.s.mood + 0.25)
            e.c = { ...e.c, tags: e.c.tags.filter(t => t !== 'tired') }
            this.ev('soc.rested', [e], `${e.c.name}睡了一觉，伸了个懒腰醒过来，眼睛亮亮的`, { emoji: '🌤️' })
          }
        }
      } else {
        for (const e of this.ents) if (has(e, 'light_at_night') && !e.s.lit) { e.s.lit = true }
        for (const e of this.ents) if (has(e, 'night') && e.s.asleep && !e.inside) e.s.asleep = false
        const owl = this.ents.find(e => has(e, 'owl') || has(e, 'wolf'))
        if (owl) { owl.bubble = { text: has(owl, 'wolf') ? '嗷呜——' : '咕咕', t: 3 }; this.emit('sound', owl.x, owl.y - owl.r, 0, 0, 1.6, owl, `夜深了，${owl.c.name}醒了过来`, { r: 0, hits: new Set() }) }
      }
    }
    // 夜行动物在夜里不该一直睡着（除非它真的累了）；不依赖整点切换，任何时刻都检查
    if (night) for (const e of this.ents) {
      if (has(e, 'night') && e.s.asleep && !e.inside && !e.shelter && !has(e, 'tired')) e.s.asleep = false
    }
    // 池塘结冰/融化与水循环（仅在有水域的场景运行）
    const T = this.temp
    const wSpec = this.scene.water
    const wy = this.waterYNow()
    if (wSpec && wy !== null && this.geom.shoreL !== null && this.geom.shoreR !== null) {
      const spanL = this.geom.shoreL
      const spanR = Math.min(WORLD_W - 40, this.geom.shoreR)
      if (wSpec.canFreeze) {
        if (T < wSpec.freezeTemp) this.pondIce = Math.min(1, this.pondIce + dt * 0.02)
        else if (T > wSpec.freezeTemp + 3) this.pondIce = Math.max(0, this.pondIce - dt * 0.03)
      } else {
        this.pondIce = 0
      }
      // 温泉恒温冒白汽 + 晴日水体蒸发成云
      const evap = this.scene.physics.evapRate
      if (evap > 0 && ((wSpec.kind === 'onsen') || (!night && this.bright > 0.6 && this.pondIce < 0.5))) {
        this.vapor = Math.min(2, this.vapor + dt * 0.006 * evap * (this.temp > 20 || wSpec.kind === 'onsen' ? 1.8 : 1))
        if (this.rnd() < dt * 0.45 * evap) {
          this.emit('steam', spanL + this.rnd() * Math.max(40, spanR - spanL), wy, 0, -32, 6, undefined, wSpec.kind === 'onsen' ? '温泉池腾起白汽' : '太阳晒着池塘')
        }
      }
      if (this.raining) this.pondLevel = Math.min(1.3, this.pondLevel + dt * 0.004)
      else this.pondLevel = Math.max(0.8, this.pondLevel - dt * 0.001)
      const clouds = this.ents.filter(e => has(e, 'cloud') && !e.note)
      if (this.vapor > 1 && clouds.length < 4) {
        this.vapor = 0
        const c = this.spawn(this.C('cloud'), spanL + this.rnd() * Math.max(80, Math.min(360, spanR - spanL)), 90, { generated: true, life: 600, fold: 0 })
        c.s.water = 0.35
        this.ev('vapor.cloud', [c], wSpec.kind === 'onsen' ? '温泉的热汽飘到半空聚成一朵雪云' : '池塘的水汽聚成了一朵云', { emoji: '☁️', root: '水汽成云' })
      }
      // 潮汐纸海：退潮时岸边偶尔冲上贝壳/海星
      if (wSpec.kind === 'sea' && Math.sin(this.dayFrac * Math.PI * 2) > 0.45 && this.rnd() < dt / 45 && this.ents.filter(e => e.generated && (has(e, 'shell') || has(e, 'starfish'))).length < 4) {
        const sh = this.spawn(this.C(this.rnd() < 0.6 ? 'shell' : 'starfish'), spanL - 10 - this.rnd() * 60, undefined, { generated: true, life: 260, fold: 0.2 })
        this.ev('sea.tide_gift', [sh], `退潮了，海浪把一只${sh.c.name}留在了沙滩上`, { emoji: '🐚' })
      }
    } else {
      this.pondIce = 0
    }
    this.groundWet = Math.max(0, Math.min(1, this.groundWet + (this.raining ? dt * 0.05 : -dt * 0.01 * this.bright)))

    // 场景专属环境演出：飘雪/花瓣、山巅流星、秋灯传灯、温泉惊鹿
    if (this.scene.physics.ambientParticle === 'snow' && this.rnd() < dt * 2.5) {
      this.emit('snow', this.rnd() * WORLD_W, 20, 0, 32 + this.rnd() * 18, 12)
    } else if (this.scene.physics.ambientParticle === 'petal' && this.rnd() < dt * 0.9) {
      this.emit('petal', this.rnd() * WORLD_W, 40, this.wind() * 20, 18 + this.rnd() * 14, 10)
    }
    if (this.scene.physics.meteorRate && night && this.rnd() < dt * this.scene.physics.meteorRate && !this.ents.some(e => has(e, 'meteor'))) {
      const mt = this.spawn(this.C('meteor'), 260 + this.rnd() * (WORLD_W - 520), 65 + this.rnd() * 60, { generated: true, life: 22, fold: 0.4 })
      mt.vx = 110; mt.tx = mt.x + 420
      this.ev('cloud.meteor', [mt], '山巅夜空划过一颗流星，下面一阵窸窸窣窣许起愿来', { emoji: '🌠' })
    }
    if (this.scene.physics.shishiPeriod) {
      this.shishiT += dt
      if (this.shishiT >= this.scene.physics.shishiPeriod) {
        this.shishiT = 0
        const sh = this.ents.find(e => has(e, 'shishi'))
        if (sh) {
          sh.bubble = { text: '笃——', t: 1.8 }
          this.emit('sound', sh.x, sh.y - sh.r, 0, 0, 1.5, sh, '竹筒惊鹿轻轻敲响', { r: 0, hits: new Set() })
        }
      }
    }
    if (this.scene.physics.lanternRelay) {
      const lants = this.ents.filter(e => has(e, 'lantern') && !e.inside).sort((a, b) => a.x - b.x)
      for (let i = 0; i < lants.length; i++) {
        if (!lants[i].s.lit) continue
        for (const j of [i - 1, i + 1]) {
          const nb = lants[j]
          if (nb && !nb.s.lit && Math.abs(nb.x - lants[i].x) < 380 && (nb.cd.relay ?? -99) < this.t - 3) {
            nb.cd.relay = this.t
            if (this.rnd() < dt * 1.4) {
              nb.s.lit = true
              this.emit('spark', nb.x, nb.y - nb.r, (this.rnd() - 0.5) * 40, -40, 1, lants[i])
              this.ev('lantern.relay', [lants[i], nb], `暖光顺着灯绳传过去，下一盏${nb.c.name}也亮了`, { from: lants[i], emoji: '🏮' })
            }
          }
        }
      }
    }
    // 天上总要有两朵野云来来去去
    const clouds = this.ents.filter(e => has(e, 'cloud') && !e.note)
    if (clouds.length < 2 && this.rnd() < dt / 20) {
      const rainy = this.rnd() < this.scene.physics.rainProb
      const c = this.spawn(this.C(rainy ? 'raincloud' : 'cloud'), this.rnd() < 0.5 ? -80 : WORLD_W + 80, 70 + this.rnd() * 60, { generated: true, life: 400 })
      c.s.water = rainy ? 0.6 : 0.15
    }
    // 想念：带着想念的纸笺，过一会儿就去找对方写的纸笺
    for (const e of this.ents) {
      if (!e.note || e.inside || e.seek || e.s.asleep || !has(e, 'miss') || e.c.move === 'static') continue
      if (this.rnd() > dt / 18) continue
      const other = this.ents.filter(o => o.note && o.note.mine !== e.note!.mine && !o.inside)
      if (!other.length) continue
      const t = other[Math.floor(this.rnd() * other.length)]
      e.seek = { id: t.id, why: 'friend', t: 30 }
      e.bubble = { text: '…', t: 1.5 }
    }
    // 果树掉果子（先拍快照，循环里新生成的不参与本轮）
    const snap = this.ents.slice()
    for (const e of snap) {
      if (has(e, 'fruit_bearer') && this.rnd() < dt / 70 && this.ents.filter(x => x.generated && has(x, 'fruit')).length < 6) {
        const f = this.spawn(this.C('apple'), e.x + (this.rnd() - 0.5) * e.r, e.y - e.r * 1.6, { generated: true, life: 240, falling: true })
        f.vy = 0
        f.chain = null
        this.ev('tree.drop', [e, f], `${e.c.name}掉下一个${f.c.name}`, { emoji: '🍎' })
        f.chainT = this.t
      }
      if (has(e, 'wind_seed') && Math.abs(this.wind(e.x)) > 0.9 && (e.cd.puff ?? -99) < this.t - 25) {
        e.cd.puff = this.t
        for (let i = 0; i < 6; i++) this.emit('seed', e.x, e.y - e.r, this.wind(e.x) * 40 + (this.rnd() - 0.5) * 20, -20 - this.rnd() * 30, 9, e, `风吹散了${e.c.name}`)
        this.ev('wind.dandelion', [e], `风吹散了${e.c.name}，绒球飘了起来`, { emoji: '🌬️' })
      }
    }
  }

  // ---------- 光环（热、冷、光、风） ----------
  private auras() {
    for (const src of this.ents) {
      if (src.inside) continue
      const hot = isLitHeat(src)
      const cold = src.c.emits.includes('cold')
      const light = isLitLight(src) && !isSky(src)
      const windy = src.c.emits.includes('wind') && !has(src, 'wind_turn')
      if (!hot && !cold && !light && !windy) continue
      const R = src.r * 2.6
      for (const e of this.near(src.x, src.y - src.r * 0.5, R)) {
        if (e === src) continue
        if (hot) this.applyHeat(e, src.s.burning > 0 || has(src, 'fire') ? 1.4 : 0.7, src)
        if (cold) this.applyCold(e, 0.8, src)
        if (light && this.isNight) this.applyLight(e, src)
        if (windy) this.applyWind(e, 1, src)
      }
    }
    // 阳光
    if (this.sunOut) {
      const sun = this.ents.find(e => has(e, 'sun') && e.scenery)
      for (const e of this.ents) {
        if (e.inside || e.shelter) continue
        if (e.s.wet > 0) {
          const before = e.s.wet
          e.s.wet = Math.max(0, e.s.wet - 0.03 * this.bright)
          if (before > 0.3 && e.s.wet <= 0.3 && e.note) this.ev('sun.dry', [e, sun], `太阳出来了，晒干了${e.c.name}`, { emoji: '☀️' })
        }
        if (has(e, 'melt') && this.temp > 6 && this.rnd() < 0.05) this.applyHeat(e, 1, sun)
        if (has(e, 'raincloud') && !e.note && e.s.water < 0.2 && this.rnd() < 0.02) e.s.water = Math.max(0, e.s.water - 0.05)
      }
      // 雨后出太阳 → 彩虹
      if (this.rainLevel > 0.05 && this.rainLevel < 0.5 && !this.ents.some(e => has(e, 'rainbow') && e.generated) && (this.pairCd.get('rainbow') ?? -999) < this.t - 90) {
        this.pairCd.set('rainbow', this.t)
        const rb = this.spawn(this.C('rainbow'), 300 + this.rnd() * (WORLD_W - 600), undefined, { generated: true, life: 60, fold: 0 })
        this.ev('sun.rainbow', [sun, rb], '雨还没停透，太阳就出来了，天边挂起一道彩虹', { emoji: '🌈' })
      }
    }
    // 大风
    const w = this.wind()
    if (Math.abs(w) > 1.1) for (const e of this.ents) if (any(e, 'wind_lift', 'light_weight', 'wind_carry', 'ring_in_wind', 'wind_turn', 'wind_dancer', 'fragile_flame')) this.applyWind(e, Math.abs(w) - 0.5)
  }

  applyHeat(e: Ent, p: number, src?: Ent, root?: string) {
    const o = { from: src, root }
    if (e.s.wet > 0.3) { e.s.wet = Math.max(0, e.s.wet - 0.15 * p); if (e.s.wet <= 0.3 && e.note && src) this.ev('heat.dry', [src, e], `${src.c.name}烘干了湿漉漉的${e.c.name}`, { ...o, emoji: '♨️' }) }
    if (e.s.frozen > 0) { e.s.frozen = Math.max(0, e.s.frozen - 0.2 * p); if (e.s.frozen === 0) this.ev('heat.thaw', [src, e], `${e.c.name}身上的冰化开了，又能动了`, { ...o, emoji: '💧' }) }
    if (e.s.snowy > 0) e.s.snowy = Math.max(0, e.s.snowy - 0.1 * p)
    if (has(e, 'ice') && !e.note && this.rnd() < 0.15 * p) { this.morph(e, 'puddle'); this.ev('heat.melt_ice', [src, e], `${e.c.name}被晒化了，变成一摊水`, { ...o, emoji: '💧' }) }
    if (has(e, 'snowman') && !e.note && this.rnd() < 0.05 * p) {
      const cr = this.spawn(this.C('carrot'), e.x, undefined, { generated: true, life: 200 })
      this.spawn(this.C('scarf'), e.x + 20, undefined, { generated: true, life: 200 })
      this.morph(e, 'puddle')
      this.ev('heat.snowman', [src, e, cr], `雪人慢慢化了，地上只剩一根胡萝卜和一条围巾`, { ...o, emoji: '⛄' })
    }
    if (has(e, 'snowpile') && !e.note && this.rnd() < 0.1 * p) { this.morph(e, 'puddle'); this.ev('heat.melt_snow', [src, e], `雪堆化成了水洼`, o) }
    if (has(e, 'melt_heat') && (e.cd.melt ?? -99) < this.t - 30 && p > 0.6) {
      e.cd.melt = this.t
      if (!e.note) { this.morph(e, 'honey'); e.c.name = `化掉的${LEX[e.c.key]?.name ?? '糖'}` } else e.s.wet = 0.6
      this.ev('heat.melt_sweet', [src, e], `${e.c.name}热得化了，甜味飘了出来`, { ...o, emoji: '🍦' })
      this.emit('scent', e.x, e.y - 10, 0, -15, 6, e)
    }
    if (has(e, 'hatchable')) { e.s.stage += 0.05 * p; if (e.s.stage > 1) this.hatch(e, src) }
    if ((has(e, 'candle') || has(e, 'lantern')) && !e.s.lit && p > 1) { e.s.lit = true; this.ev('heat.light', [src, e], `${src ? src.c.name : '热气'}点亮了${e.c.name}`, { ...o, emoji: '🕯️' }) }
    if (has(e, 'firework') && p > 1 && (e.cd.boom ?? -99) < this.t - 40) this.boom(e, src)
    if (p > 1.2 && any(e, 'wood', 'paper', 'leaf', 'scarecrow', 'grass') && !e.note && !e.scenery && e.generated && !isGuarded(e, this) && e.s.burning <= 0 && !this.gentle && this.rnd() < 0.2) {
      e.s.burning = 1; e.burnT = 12
      this.ev('fire.spread', [src, e], `火苗跳到了${e.c.name}上`, { ...o, emoji: '🔥' })
    }
    if (p > 1.2 && isAnimal(e) && !has(e, 'fire_bird') && !has(e, 'fire_breath')) {
      e.s.scorch = Math.min(0.6, e.s.scorch + 0.08)
      if ((e.cd.flee ?? -99) < this.t - 15) {
        e.cd.flee = this.t; e.s.scared = 1
        e.tx = e.x + (src && src.x < e.x ? 220 : -220)
        this.ev('fire.flee', [src, e], `${e.c.name}被${src ? src.c.name : '火'}烤得一激灵，跑开了，边上熏黄了一圈`, { ...o, emoji: '💨' })
      }
    }
    if (isAnimal(e) && has(e, 'cold_lover') && p > 0.5 && (e.cd.hotsad ?? -99) < this.t - 40) { e.cd.hotsad = this.t; e.s.mood -= 0.3; this.ev('heat.penguin', [src, e], `${e.c.name}热得直扇翅膀`, o) }
  }

  applyCold(e: Ent, p: number, src?: Ent, root?: string) {
    const o = { from: src, root }
    if (has(e, 'puddle') && !e.note && this.rnd() < 0.2 * p) { this.morph(e, 'ice'); this.ev('cold.freeze_puddle', [src, e], `水洼结成了冰`, { ...o, emoji: '🧊' }) }
    if (e.s.wet > 0.4 && isAnimal(e) && !has(e, 'cold_lover') && e.s.frozen < 0.5) {
      e.s.frozen = Math.min(1, e.s.frozen + 0.25 * p)
      if (e.s.frozen >= 0.5) this.ev('cold.freeze', [src, e], `湿透的${e.c.name}被冻住了，结了一身霜`, { ...o, emoji: '🥶' })
    }
    if (has(e, 'flower') && (e.cd.frost ?? -99) < this.t - 60) { e.cd.frost = this.t; e.s.frozen = 0.4; this.ev('cold.frost_flower', [src, e], `${e.c.name}的花瓣上结了霜花`, { ...o, emoji: '❄️' }) }
    if (has(e, 'cold_lover') && (e.cd.cool ?? -99) < this.t - 30) { e.cd.cool = this.t; e.s.mood = Math.min(1, e.s.mood + 0.5); e.bubble = { text: '好凉快！', t: 2 }; this.ev('cold.happy', [src, e], `${e.c.name}觉得好凉快`, o) }
    if (has(e, 'fire') && !e.note && !isGuarded(e, this) && this.rnd() < 0.3 * p) { this.morph(e, 'steam'); this.ev('cold.fire', [src, e], `${e.c.name}被寒气压灭了`, o) }
    if (has(e, 'raincloud_able') && !e.note) { e.c = { ...e.c, emits: ['snow'] }; }
    if (has(e, 'melt_wet')) e.s.frozen = 0.4
  }

  applyLight(e: Ent, src: Ent) {
    if (has(e, 'light_lover') && e.seek?.id !== src.id && (e.cd.light ?? -99) < this.t - 30) {
      e.cd.light = this.t
      e.seek = { id: src.id, why: 'light', t: 15 }
      this.ev('light.attract', [src, e], `${e.c.name}被${src.c.name}的光吸引，绕着它飞`, { from: src, emoji: '✨' })
    }
    if (isAnimal(e) && has(e, 'timid') && e.s.scared > 0.2) { e.s.scared = 0; if ((e.cd.calm ?? -99) < this.t - 40) { e.cd.calm = this.t; this.ev('light.calm', [src, e], `${src.c.name}亮着，胆小的${e.c.name}不怕黑了`, { from: src }) } }
    if (has(e, 'flower') && e.s.stage < 1 && this.rnd() < 0.1) { e.s.glow = 0.4 }
  }

  applyWind(e: Ent, p: number, src?: Ent, root?: string) {
    const o = { from: src, root }
    const dir = src ? Math.sign(e.x - src.x) || 1 : Math.sign(this.wind(e.x)) || 1
    if (any(e, 'wind_lift') && e.y > SKY_Y + 60 && (e.cd.wind ?? -99) < this.t - 25) {
      e.cd.wind = this.t; e.flyT = 12
      this.ev('wind.lift', [src, e], `${e.c.name}被风托了起来，飞上了天`, { ...o, emoji: '🪁' })
    }
    if (any(e, 'light_weight', 'wind_carry', 'leaf') && !e.held) { e.vx += dir * 30 * p }
    if (has(e, 'fragile_flame') && e.s.lit && p > 0.9) { e.s.lit = false; this.ev('wind.candle', [src, e], `风一吹，${e.c.name}灭了`, { ...o, emoji: '🌬️' }) }
    if (has(e, 'ring_in_wind') && (e.cd.ring ?? -99) < this.t - 15) {
      e.cd.ring = this.t; e.bubble = { text: '叮铃——', t: 2 }
      this.ev('wind.chime', [src, e], `风吹响了${e.c.name}`, { ...o, emoji: '🎐' })
      this.emit('sound', e.x, e.y - e.r, 0, 0, 1.5, e, undefined, { r: 0, hits: new Set() })
    }
    if (has(e, 'wind_turn') && (e.cd.turn ?? -99) < this.t - 20) {
      e.cd.turn = this.t; e.s.glow = 1
      this.ev('wind.windmill', [src, e], `${e.c.name}呼呼地转了起来`, { ...o, emoji: '🌀' })
      for (let i = 0; i < 6; i++) this.emit('wind', e.x, e.y - e.r, dir * 220, (this.rnd() - 0.5) * 40, 1.2, e)
    }
    if (has(e, 'wind_dancer') && (e.cd.dance ?? -99) < this.t - 40) { e.cd.dance = this.t; this.ev('wind.dance', [src, e], `${e.c.name}的枝条随风摆了起来`, o) }
    if (has(e, 'cloud') && !e.scenery) e.vx += dir * 8 * p
    if (has(e, 'fire') && !e.note && p > 0.8 && this.rnd() < 0.4) {
      for (let i = 0; i < 4; i++) this.emit('spark', e.x, e.y - e.r, dir * (80 + this.rnd() * 80), -60, 1.5, e, `风把${e.c.name}吹旺了`)
    }
    const wy = this.waterYNow()
    if (has(e, 'boat') && wy !== null && e.y >= wy - 8 && this.inWater(e.x) && (e.cd.sail ?? -99) < this.t - 30) { e.cd.sail = this.t; e.vx += dir * 40; this.ev('wind.sail', [src, e], `风推着${e.c.name}在水面上漂`, { ...o, emoji: '⛵' }) }
    if (has(e, 'balloon') && !e.note) e.vx += dir * 20
  }

  private boom(e: Ent, src?: Ent) {
    e.cd.boom = this.t
    for (let i = 0; i < 26; i++) this.emit('spark', e.x, e.y - e.r * 2, Math.cos(i) * 160 * this.rnd(), -120 - this.rnd() * 160, 1.6, e, `${e.c.name}炸开了`)
    this.emit('sound', e.x, e.y - e.r, 0, 0, 2, e, `${e.c.name}炸开了`, { r: 0, hits: new Set() })
    for (let i = 0; i < 20; i++) this.emit('confetti', e.x, e.y - 100, (this.rnd() - 0.5) * 200, -this.rnd() * 160, 3, e)
    this.ev('spark.firework', [src, e], `${e.c.name}“砰”地一声在天上炸开`, { from: src, emoji: '🎆' })
  }

  // ---------- 粒子 ----------
  private stepParticles(dt: number) {
    const keep: Particle[] = []
    for (const p of this.parts) {
      p.life -= dt
      if (p.life <= 0) continue
      const w = this.wind(p.x)
      let alive = true
      switch (p.k) {
        case 'rain': case 'snow': case 'drip': {
          p.x += (p.vx + w * (p.k === 'snow' ? 40 : 18)) * dt + (p.k === 'snow' ? Math.sin(p.life * 3) * 0.6 : 0)
          p.y += p.vy * dt
          for (const e of this.near(p.x, p.y, 40)) {
            if (e.id === p.src || isSky(e) || e.inside) continue
            if (this.inBox(e, p.x, p.y)) { this.hit(p, e); alive = false; break }
          }
          const wy = this.waterYNow()
          const inW = wy !== null && this.inWater(p.x)
          if (alive && (p.y > this.groundY(p.x) || (inW && p.y > wy!))) {
            alive = false
            if (inW && p.k !== 'snow') { if (this.rnd() < 0.3) this.emit('ripple', p.x, wy!, 0, 0, 0.8) }
            else if (p.k === 'snow' && this.temp < 4 && this.rnd() < 0.02 && this.ents.filter(e => has(e, 'snowpile')).length < 5) {
              const sp = this.spawn(this.C('snowpile'), p.x, undefined, { generated: true, life: 500, fold: 0.3 })
              this.ev('snow.pile', [sp], '地上的雪积成了一小堆', { from: p, emoji: '❄️' })
            } else if (p.k === 'rain' && this.groundWet > 0.6 && this.rnd() < 0.004 && this.ents.filter(e => has(e, 'puddle')).length < 4) {
              const pd = this.spawn(this.C('puddle'), p.x, undefined, { generated: true, life: 300, fold: 0.3 })
              this.ev('rain.puddle', [pd], '地上积起了一个小水洼', { from: p, emoji: '💧' })
            }
          }
          break
        }
        case 'sound': {
          p.r = (p.r ?? 0) + 160 * dt
          for (const e of this.near(p.x, p.y, p.r)) {
            if (e.id === p.src || p.hits!.has(e.id) || isSky(e)) continue
            p.hits!.add(e.id); this.hit(p, e)
          }
          break
        }
        case 'scent': case 'heart': case 'magic': case 'seed': case 'steam': case 'spark': {
          p.x += (p.vx + (p.k === 'spark' ? 0 : w * 20)) * dt; p.y += p.vy * dt
          if (p.k === 'spark') p.vy += 260 * dt
          if (p.k === 'heart' || p.k === 'scent') p.x += Math.sin(p.life * 4) * 0.5
          if (p.k === 'seed') { p.vy = Math.min(p.vy + 10 * dt, 20); }
          if (p.k === 'steam' && p.y < 80) {
            alive = false
            const cl = this.ents.find(e => has(e, 'cloud') && Math.abs(e.x - p.x) < 200)
            if (cl) { cl.s.water = Math.min(1.2, cl.s.water + 0.08); if (cl.s.water > 0.5 && !has(cl, 'raincloud') && !cl.note && this.rnd() < 0.2) { this.ev('steam.cloud', [cl], `水汽飘上天，${cl.c.name}越来越沉`, { from: p, emoji: '☁️' }) } }
            else this.vapor = Math.min(2, this.vapor + 0.15)
          }
          if (alive) for (const e of this.near(p.x, p.y, p.k === 'scent' ? 70 : 26)) {
            if (e.id === p.src || isSky(e) || e.inside) continue
            if (p.k === 'scent' || this.inBox(e, p.x, p.y)) { if (this.hit(p, e) !== false) { alive = false; break } }
          }
          if (alive && p.y > this.groundY(p.x) && !this.inWater(p.x)) {
            alive = false
            if (p.k === 'seed' && this.rnd() < 0.5 && this.ents.filter(e => e.generated && has(e, 'plant')).length < 18) {
              const s = this.spawn(this.C('dandelion'), p.x, undefined, { generated: true, life: 900, fold: 0.2 })
              s.s.stage = 0
              this.ev('seed.land', [s], `一粒种子落了地，长出一棵新的${s.c.name}`, { from: p, emoji: '🌱' })
            }
            if (p.k === 'spark') for (const e of this.near(p.x, p.y - 10, 30)) if (any(e, 'grass') && !e.scenery && !this.gentle) this.hit(p, e)
          }
          break
        }
        default: {
          p.x += (p.vx + w * 15) * dt; p.y += p.vy * dt
          const wy = this.waterYNow()
          if (p.k === 'petal' || p.k === 'ash' || p.k === 'confetti') { p.vy = Math.min(40, p.vy + 30 * dt); p.x += Math.sin(p.life * 5) * 0.8 }
          if (p.k === 'bubble') { p.vy = -25; if (wy !== null && p.y < wy) alive = false }
          if (p.k === 'petal' && wy !== null && p.y > wy && this.inWater(p.x)) { alive = false; this.emit('ripple', p.x, wy, 0, 0, 1) }
          if ((p.k === 'petal' || p.k === 'ash' || p.k === 'confetti') && p.y > this.groundY(p.x)) alive = false
        }
      }
      if (alive) keep.push(p)
    }
    this.parts = keep
  }

  inBox(e: Ent, x: number, y: number) {
    const top = e.y - e.r * 1.5, bottom = e.y + 4
    return x > e.x - e.r && x < e.x + e.r && y > top && y < bottom
  }

  /** 元素落在物质上 —— 一张反应表 */
  hit(p: Particle, e: Ent): boolean | void {
    const src = this.get(p.src)
    const o = { from: p, root: p.root }
    const N = e.c.name
    switch (p.k) {
      case 'rain': case 'drip': {
        if (e.shelter) return
        if (e.s.burning > 0) { e.s.burning = 0; this.ev('rain.douse', [e], `雨浇灭了${N}身上的火`, { ...o, emoji: '💨' }); this.emit('steam', e.x, e.y - e.r, 0, -40, 5, e); return }
        if (has(e, 'fire') && !e.note && !isGuarded(e, this)) { this.morph(e, 'steam'); this.ev('rain.douse', [e], `雨浇灭了${N}，冒起一股白汽`, { ...o, emoji: '💨' }); this.emit('steam', e.x, e.y - e.r, 0, -40, 5, e); return }
        if (has(e, 'fire') && e.note) { if ((e.cd.douse ?? -99) < this.t - 30) { e.cd.douse = this.t; e.s.glow = 0; this.ev('rain.douse_note', [e], `雨打在${N}上，它缩成小小一团，还亮着`, { ...o }) } return }
        if (has(e, 'candle') && e.s.lit) { e.s.lit = false; this.ev('rain.candle', [e], `雨点浇灭了${N}`, o); return }
        if (has(e, 'umbrella') || has(e, 'openable') && has(e, 'rain_guard')) { if (!e.open) { e.open = true; this.ev('rain.umbrella', [e], `${N}被雨点敲开了`, { ...o, emoji: '☂️' }) } return }
        if (any(e, 'seed', 'sprout')) { e.s.water += 0.08; if (e.s.water > 0.5) { e.s.water = 0; this.grow(e, o) } return }
        if (any(e, 'flower', 'tree', 'grass', 'plant')) { if ((e.cd.bloom ?? -99) < this.t - 50 && this.rnd() < 0.3) { e.cd.bloom = this.t; e.s.glow = 1; e.s.stage = Math.min(2, e.s.stage + 0.5); this.ev('rain.bloom', [e], `${N}喝饱了雨水，精神了`, { ...o, emoji: '🌿' }); if (has(e, 'flower')) this.emit('scent', e.x, e.y - e.r, 0, -15, 6, e) } return }
        if (has(e, 'fertile') || has(e, 'ash')) { if (!e.note) { this.morph(e, 'sprout'); this.ev('rain.ash', [e], `雨落进灰烬里，冒出了一棵嫩芽`, { ...o, emoji: '🌱' }) } return }
        if (has(e, 'melt_wet') && (e.cd.mw ?? -99) < this.t - 30) { e.cd.mw = this.t; if (!e.note) this.morph(e, 'honey'); this.ev('rain.melt', [e], `雨把${N}淋化了，变成一摊甜水`, { ...o, emoji: '🍬' }); this.emit('scent', e.x, e.y, 0, -15, 7, e); return }
        if (has(e, 'soggy_wet') && (e.cd.sog ?? -99) < this.t - 40) { e.cd.sog = this.t; e.s.wet = 1; this.ev('rain.soggy', [e], `${N}被雨泡软了`, o); return }
        if (has(e, 'cloud') || has(e, 'water_life') || has(e, 'liquid')) return
        if (e.s.charge > 0) {
          e.s.charge = 0
          this.ev('rain.short', [e], `雨点打在带电的${N}上，噼啪冒出火花`, { ...o, emoji: '⚡' })
          for (let i = 0; i < 6; i++) this.emit('spark', e.x, e.y - e.r, (this.rnd() - 0.5) * 200, -100, 1, e)
          // 长链 1：电流沿 160px 内湿物/金属连续跳传
          for (const nb of this.near(e.x, e.y, 160)) {
            if (nb === e || nb.inside) continue
            if ((nb.s.wet > 0.3 || has(nb, 'metal') || has(nb, 'lantern')) && (nb.cd.arc ?? -99) < this.t - 15) {
              nb.cd.arc = this.t
              this.emit('bolt', e.x, e.y - e.r * 0.5, nb.x, nb.y - nb.r * 0.5, 0.35, e)
              if (has(nb, 'lantern') && !nb.s.lit) { nb.s.lit = true; this.ev('arc.light', [e, nb], `电流一跳，把${nb.c.name}也顺手点亮了`, { from: e, emoji: '⚡' }) }
              else if (has(nb, 'metal')) { nb.s.charge = 1 }
            }
          }
          return
        }
        if (has(e, 'rain_lover')) { if ((e.cd.rl ?? -99) < this.t - 40) { e.cd.rl = this.t; e.s.mood = 1; e.bubble = { text: '下雨啦～', t: 2 }; this.ev('rain.happy', [e], `${N}最喜欢下雨，高兴得叫了起来`, { ...o, emoji: '🐸' }); this.emit('sound', e.x, e.y - e.r, 0, 0, 1.4, e, undefined, { r: 0, hits: new Set() }) } return }
        if (has(e, 'dislike_water') && (e.cd.dw ?? -99) < this.t - 30) { e.cd.dw = this.t; e.s.scared = 0.7; e.s.wet += 0.2; this.ev('rain.cat', [e], `${N}最讨厌水，炸着毛找地方躲`, { ...o, emoji: '😾' }); this.seekShelter(e); return }
        if (e.sadCloud && p.src === e.id) { e.s.wet = Math.min(1, e.s.wet + 0.01); return }
        if (isAnimal(e) || has(e, 'paper') || e.note) {
          const before = e.s.wet
          e.s.wet = Math.min(1, e.s.wet + 0.07)
          if (before < 0.6 && e.s.wet >= 0.6 && (e.cd.wet ?? -99) < this.t - 25) {
            e.cd.wet = this.t
            this.ev('rain.wet', [src, e], `雨淋湿了${N}`, { ...o, emoji: '💧' })
            if (isAnimal(e)) this.seekShelter(e)
          }
          if (e.s.wet > 0.4 && e.s.charge === 0 && this.temp < 0) this.applyCold(e, 1, undefined)
        }
        return
      }
      case 'snow': {
        if (e.shelter) return
        if (has(e, 'fire') && !e.note) { this.morph(e, 'steam'); this.ev('snow.fire', [e], `雪落进${N}里，滋的一声灭了`, o); return }
        if (has(e, 'ball') || has(e, 'snowpile')) { if (has(e, 'snowpile')) { e.c.size = Math.min(3, e.c.size + 0.05); e.r = 18 + e.c.size * 13 } return }
        if (has(e, 'cold_lover')) { if ((e.cd.cl ?? -99) < this.t - 40) { e.cd.cl = this.t; e.s.mood = 1; this.ev('snow.happy', [e], `${N}在雪里打了个滚`, { ...o, emoji: '🐧' }) } return }
        e.s.snowy = Math.min(1, e.s.snowy + 0.06)
        if (e.s.snowy > 0.6 && (e.cd.snowy ?? -99) < this.t - 40) { e.cd.snowy = this.t; this.ev('snow.cover', [e], `${N}身上落满了雪，白白的一层`, { ...o, emoji: '⛄' }) }
        if (isAnimal(e) && e.s.wet > 0.5) this.applyCold(e, 0.5)
        return
      }
      case 'sound': {
        if (e.s.asleep) return this.wake(e, p, src)
        if ((has(e, 'echo') || has(e, 'ring_in_wind') || has(e, 'ice') || has(e, 'glass')) && (e.cd.echo ?? -99) < this.t - 20) {
          e.cd.echo = this.t
          this.ev('sound.echo', [src, e], `${N}跟着声波清脆共振，把声音又荡了出去`, o)
          this.emit('sound', e.x, e.y - 10, 0, 0, 1.35, e, undefined, { r: 0, hits: new Set([p.src]) })
          // 长链 3：共振震落附近果树或花树
          for (const tr of this.near(e.x, e.y, 180)) {
            if (has(tr, 'fruit_bearer') && (tr.cd.shake ?? -99) < this.t - 30) {
              tr.cd.shake = this.t
              const fr = this.spawn(this.C('apple'), tr.x + (this.rnd() - 0.5) * tr.r, tr.y - tr.r * 1.5, { generated: true, life: 220, falling: true })
              this.ev('sound.shake', [e, tr, fr], `共振把${tr.c.name}摇得簌簌响，震落一颗${fr.c.name}`, { from: e, emoji: '🍎' })
            } else if (has(tr, 'plum') || has(tr, 'flower')) {
              for (let i = 0; i < 6; i++) this.emit('petal', tr.x + (this.rnd() - 0.5) * 40, tr.y - tr.r, (this.rnd() - 0.5) * 40, -10, 4, tr)
            }
          }
          return
        }
        if (has(e, 'fear_thunder') && src && has(src, 'thunder') && (e.cd.ft ?? -99) < this.t - 30) { e.cd.ft = this.t; e.s.scared = 1; this.ev('sound.thunder', [src, e], `雷声一响，${N}吓得直往有遮挡的地方钻`, { ...o, emoji: '😨' }); this.seekShelter(e); return }
        if (has(e, 'timid') && isAnimal(e) && (e.cd.tim ?? -99) < this.t - 30) { e.cd.tim = this.t; e.s.scared = 0.8; e.tx = e.x + (e.x > p.x ? 200 : -200); this.ev('sound.scare', [src, e], `${src ? src.c.name + '的声音' : '一声响'}把胆小的${N}吓跑了`, { ...o, emoji: '💦' }); return }
        if (has(e, 'bird') && e.y > this.groundY(e.x) - 40 && (e.cd.fly ?? -99) < this.t - 30) { e.cd.fly = this.t; e.flyT = 8; e.ty = 120; this.ev('sound.birds', [src, e], `${N}被惊得扑棱棱飞了起来`, { ...o, emoji: '🕊️' }); return }
        if ((has(e, 'playful') || has(e, 'sing') || has(e, 'music')) && src && (has(src, 'music') || has(src, 'sing')) && (e.cd.dance ?? -99) < this.t - 30) {
          e.cd.dance = this.t; e.s.mood = Math.min(1, e.s.mood + 0.4); e.bubble = { text: '♪', t: 2 }
          this.ev('sound.dance', [src, e], `${N}跟着${src.c.name}的调子晃了起来`, { ...o, emoji: '🎵' })
          if (has(e, 'sing') && this.rnd() < 0.5) this.emit('sound', e.x, e.y - e.r, 0, 0, 1.2, e, undefined, { r: 0, hits: new Set([p.src]) })
          return
        }
        if (has(e, 'dog') && (e.cd.bark ?? -99) < this.t - 40 && this.rnd() < 0.4) { e.cd.bark = this.t; e.bubble = { text: '汪！', t: 1.5 }; this.ev('sound.bark', [src, e], `${N}竖起耳朵，冲着声音叫了一声`, { ...o, emoji: '🐶' }); this.emit('sound', e.x, e.y - e.r, 0, 0, 1.2, e, undefined, { r: 0, hits: new Set([p.src]) }); return }
        return
      }
      case 'scent': {
        if (!isAnimal(e) || e.s.asleep || !src) return false
        if (this.wants(e, src) && !e.seek && (e.cd.smell ?? -99) < this.t - 25) {
          e.cd.smell = this.t; e.seek = { id: src.id, why: 'food', t: 20 }
          this.ev('scent.lure', [src, e], `${N}闻到了${src.c.name}的味道，循着香味走过去`, { ...o, emoji: '👃' })
          return true
        }
        return false
      }
      case 'heart': {
        if (!isAnimal(e) && !e.note) return false
        if (e.s.mood < -0.3 || e.sadCloud) {
          e.s.mood = 0.6; e.sadCloud = false
          this.ev('heart.comfort', [src, e], `${src ? src.c.name + '的' : ''}小爱心落到${N}身上，它头顶的小乌云散了`, { ...o, emoji: '💗' })
          if (this.rnd() < 0.5) { const rb = this.spawn(this.C('rainbow'), e.x, undefined, { generated: true, life: 25, fold: 0 }); rb.c.size = 1.2; rb.r = 30; this.ev('heart.rainbow', [e, rb], `${N}的头顶冒出一道小彩虹`, { emoji: '🌈' }) }
          return
        }
        if (e.s.mood < 0.8) { e.s.mood = Math.min(1, e.s.mood + 0.3); if ((e.cd.ht ?? -99) < this.t - 40) { e.cd.ht = this.t; this.ev('heart.warm', [src, e], `${N}被小爱心碰了一下，开心起来`, { ...o, emoji: '💕' }) } }
        return
      }
      case 'spark': {
        if (has(e, 'firework')) return this.boom(e, src)
        if ((has(e, 'candle') || has(e, 'lantern')) && !e.s.lit) { e.s.lit = true; this.ev('spark.light', [src, e], `火星落在${N}上，把它点亮了`, { ...o, emoji: '🕯️' }); return }
        if (has(e, 'fire') && !e.note) { e.c.size = Math.min(3, e.c.size + 0.2); e.r = 18 + e.c.size * 13; return }
        if (has(e, 'metal') && e.s.charge === 0) { e.s.charge = 1; this.ev('spark.charge', [src, e], `${N}带上了电，滋滋作响`, { ...o, emoji: '⚡' }); return }
        if (has(e, 'rocket') && (e.cd.launch ?? -99) < this.t - 60) { e.cd.launch = this.t; e.flyT = 10; e.vy = -300; e.ty = 40; this.ev('spark.rocket', [src, e], `${N}点火升空了！`, { ...o, emoji: '🚀' }); this.emit('sound', e.x, e.y, 0, 0, 2, e, undefined, { r: 0, hits: new Set() }); return }
        if (has(e, 'balloon') && !e.note) { this.pop(e, o); return }
        if (has(e, 'balloon') && e.note) { e.s.scared = 0.5; return }
        if (any(e, 'grass', 'leaf', 'scarecrow', 'wood') && !e.note && !e.scenery && !isGuarded(e, this) && !this.gentle && e.s.burning <= 0) { e.s.burning = 1; e.burnT = 10; this.ev('spark.ignite', [src, e], `火星点着了${N}`, { ...o, emoji: '🔥' }); return }
        if (isAnimal(e) && (e.cd.zap ?? -99) < this.t - 20) { e.cd.zap = this.t; e.s.scared = 0.6; e.vy = -120; e.s.scorch = Math.min(0.5, e.s.scorch + 0.05); this.ev('spark.jump', [src, e], `一颗火星溅到${N}脚边，它蹦了起来`, { ...o, emoji: '😳' }); return }
        return
      }
      case 'steam': {
        if (has(e, 'cloud')) { e.s.water = Math.min(1.2, e.s.water + 0.1); return }
        return false
      }
      case 'magic': {
        if ((e.cd.magic ?? -99) > this.t - 50 || has(e, 'cloud')) return false
        e.cd.magic = this.t
        const r = Math.floor(this.rnd() * 6)
        if (r === 0 && e.c.move !== 'fly' && !e.scenery) { e.s.fly = true; e.flyT = 20; this.ev('magic.fly', [src, e], `魔法落在${N}身上，它慢慢飘了起来`, { ...o, emoji: '✨' }) }
        else if (r === 1) { e.s.tint = 1; this.ev('magic.rainbow', [src, e], `${N}被魔法染成了彩虹色`, { ...o, emoji: '🌈' }) }
        else if (r === 2) { e.s.glow = 1; this.ev('magic.glow', [src, e], `${N}亮了起来，像一盏小灯`, { ...o, emoji: '💡' }) }
        else if (r === 3 && any(e, 'seed', 'sprout', 'flower')) { this.grow(e, o); this.ev('magic.grow', [src, e], `魔法让${N}一下子长大了`, { ...o, emoji: '🌸' }) }
        else if (r === 4 && !e.note && !e.scenery && !any(e, 'gift', 'weather', 'aurora', 'whirlpetal', 'skylantern', 'riverlantern', 'tanghulu', 'duet_keepsake')) { const nk = ['candy', 'star', 'flower', 'gift', 'butterfly', 'gem'][Math.floor(this.rnd() * 6)]; const old = N; this.morph(e, nk); this.ev('magic.morph', [src, e], `${old}“噗”地一下变成了${e.c.name}`, { ...o, emoji: '🪄' }) }
        else { e.s.mood = 1; e.bubble = { text: '✧', t: 2 }; this.ev('magic.happy', [src, e], `${N}沾了一身星星粉`, o) }
        return
      }
      case 'seed': {
        if (has(e, 'flower') || has(e, 'puddle')) return false
        return false
      }
    }
  }

  wants(e: Ent, food: Ent) {
    if (food === e || food.inside) return false
    if (e.c.eats.some(x => has(food, x))) return true
    if (has(e, 'sweet_tooth') && any(food, 'sweet', 'honey')) return true
    if (has(e, 'pollinator') && any(food, 'nectar_src', 'flower')) return true
    if (has(e, 'shiny_lover') && any(food, 'shiny', 'gem')) return true
    return false
  }

  wake(e: Ent, p: Particle, src?: Ent) {
    e.s.asleep = false
    e.bubble = { text: '！？', t: 1.5 }
    this.ev('sound.wake', [src, e], `${src ? src.c.name : '一声响'}把${e.c.name}吵醒了`, { from: p, emoji: '⏰' })
    if (has(e, 'bear') && (e.cd.grr ?? -99) < this.t - 30) { e.cd.grr = this.t; this.emit('sound', e.x, e.y - e.r, 0, 0, 1.5, e, undefined, { r: 0, hits: new Set([p.src]) }); this.ev('sound.grumpy', [e], `${e.c.name}被吵醒，不高兴地吼了一声`, { emoji: '🐻' }) }
    else if (has(e, 'baby') && (e.cd.cry ?? -99) < this.t - 30) { e.cd.cry = this.t; e.s.mood = -0.6; e.sadCloud = true; this.ev('sound.cry', [e], `${e.c.name}被吵醒了，委屈地哭了`, { emoji: '😢' }) }
  }

  pop(e: Ent, o: any) {
    this.ev('pop', [e], `${e.c.name}“啪”地一声破了`, { ...o, emoji: '💥' })
    this.emit('sound', e.x, e.y - e.r, 0, 0, 1.6, e, undefined, { r: 0, hits: new Set() })
    for (let i = 0; i < 12; i++) this.emit('confetti', e.x, e.y - e.r, (this.rnd() - 0.5) * 160, -this.rnd() * 120, 2.5, e)
    e.age = e.life + 1
  }

  grow(e: Ent, o: any = {}) {
    const old = e.c.name
    if (has(e, 'seed')) { this.morph(e, 'sprout', true); this.ev('grow.sprout', [e], `${old}喝饱了水，发芽了`, { ...o, emoji: '🌱' }) }
    else if (has(e, 'sprout')) { const nk = this.rnd() < 0.7 ? (this.season === 'spring' ? 'sakura' : 'flower') : 'sunflower'; this.morph(e, nk, true); this.ev('grow.flower', [e], `${old}开出了一朵${LEX[nk].name}`, { ...o, emoji: '🌸' }); this.emit('scent', e.x, e.y - e.r, 0, -15, 6, e) }
    else { e.s.stage = Math.min(2, e.s.stage + 0.5) }
  }

  hatch(e: Ent, src?: Ent) {
    const old = e.c.name
    this.morph(e, 'chick', true)
    e.s.mood = 1; e.bubble = { text: '叽！', t: 2 }
    this.ev('heat.hatch', [src, e], `${old}被焐得暖暖的，“咔”地裂开，钻出一只小鸡`, { from: src, emoji: '🐣' })
    this.emit('sound', e.x, e.y - e.r, 0, 0, 1.3, e, undefined, { r: 0, hits: new Set() })
  }

  /** 物质转化。纸笺折物保留原名与纸笺，只换身体 */
  morph(e: Ent, key: string, keepNameForNote = true) {
    const oldName = e.c.name
    const oldKey = e.c.key
    const nc = this.C(key)
    if (!e.note && !e.scenery && oldKey !== key && !['seed', 'sprout'].includes(oldKey)) {
      const kind: GoneRecord['kind'] = key === 'ash' ? 'burned' : (key === 'puddle' || key === 'honey') ? 'melted' : 'morphed'
      const em = kind === 'burned' ? '🌫️' : kind === 'melted' ? '💧' : '✨'
      const why = kind === 'burned' ? `${oldName}烧成了一小撮灰` : kind === 'melted' ? `${oldName}融化变成了${nc.name}` : `${oldName}形态蜕变成了${nc.name}`
      this.recordGone(e, kind, why, em)
    }
    if (e.note && keepNameForNote) { nc.name = e.c.name; nc.tags = [...new Set([...nc.tags, 'paper'])] }
    nc.look = e.note ? { ...nc.look, h: e.c.look.h, s: e.c.look.s, l: e.c.look.l } : nc.look
    e.c = nc
    e.r = 18 + nc.size * 13
    e.fold = Math.min(e.fold, 0.4)
    e.s.stage = 0
    e.s.lit = false
    e.s.burning = 0
    e.s.charge = 0
    e.s.glow = 0
    if (nc.move !== 'fly' && nc.move !== 'float') e.y = this.restY(e, e.x)
    if (!e.note && !e.scenery) { e.generated = true; if (e.life === Infinity) e.life = e.age + 400 }
  }

  seekShelter(e: Ent) {
    if (e.shelter || e.c.move === 'swim' || e.c.move === 'static') return
    let best: Ent | null = null, bd = 520
    for (const s of this.ents) {
      if (s === e || !any(s, 'shelter', 'shelter_small') || s.inside) continue
      if (has(s, 'shelter_small') && e.c.size > 1.3) continue
      const d = Math.abs(s.x - e.x)
      if (d < bd) { bd = d; best = s }
    }
    if (best) e.seek = { id: best.id, why: 'shelter', t: 20 }
  }

  arrive(e: Ent, t: Ent) {
    const why = e.seek!.why
    e.seek = null
    if (why === 'shelter') {
      e.shelter = t.id; e.shelterT = 0
      if (has(t, 'umbrella')) t.open = true
      const how = has(t, 'umbrella') ? `挤到了${t.c.name}下面` : has(t, 'house') ? `钻进了${t.c.name}` : has(t, 'shelter_small') ? `躲到了${t.c.name}底下` : `躲到了${t.c.name}下面`
      this.ev('shelter', [e, t], `${e.c.name}${how}`, { emoji: '☂️' })
      if (has(t, 'umbrella') && t.note && e.note) t.bubble = { text: '…', t: 2 }
      return
    }
    // 其他到达交给接触规则
    this.tryRules(e, t, true)
  }

  // ---------- 移动 ----------
  private stepEnt(e: Ent, dt: number) {
    e.age += dt
    if (e.fold < 1) e.fold = Math.min(1, e.fold + dt * (e.note ? 0.55 : 1.4))
    if (e.bubble) { e.bubble.t -= dt; if (e.bubble.t <= 0) e.bubble = null }
    // 状态衰减
    const s = e.s
    s.scared = Math.max(0, s.scared - dt * 0.15)
    const baseGlow = (!isLamp(e) && (has(e, 'glow') || has(e, 'bright'))) ? 0.6 : 0
    s.glow = Math.max(baseGlow, s.glow - dt * 0.03)
    s.tint = Math.max(0, s.tint - dt * 0.006)
    s.scorch = Math.max(0, s.scorch - dt * 0.002 * this.bright)
    s.sticky = Math.max(0, s.sticky - dt * 0.01)
    // 长链 4：沾花香/蜂蜜或彩虹色的生灵走动时成为移动传播源
    if ((s.sticky > 0.35 || s.tint > 0.5) && isAnimal(e) && (e.emitT.trail ?? 0) < this.t) {
      e.emitT.trail = this.t + 3.2
      this.emit(s.tint > 0.5 ? 'magic' : 'scent', e.x, e.y - e.r * 0.6, (this.rnd() - 0.5) * 24, -18, 4.5, e)
    }
    // 长链 2：孔明灯缓缓升空，碰触高空云朵可破云降雨
    if (has(e, 'skylantern') && !e.held) {
      e.y = Math.max(70, e.y - 26 * dt)
      e.s.lit = true
      if (e.y < 145) {
        const cl = this.ents.find(c => has(c, 'cloud') && Math.abs(c.x - e.x) < 120)
        if (cl && (e.cd.pierce ?? -99) < this.t - 35) {
          e.cd.pierce = this.t
          cl.s.water = Math.min(1.2, cl.s.water + 0.65)
          this.ev('sky.pierce_cloud', [e, cl], `${e.c.name}乘着热气升到云边，把${cl.c.name}戳开下起了阵雨`, { from: e, emoji: '🏮' })
        }
      }
    }
    s.full = Math.max(0, s.full - dt * 0.004)
    s.frozen = Math.max(0, s.frozen - dt * (this.temp > 2 ? 0.02 : 0))
    s.snowy = Math.max(0, s.snowy - dt * (this.temp > 3 ? 0.01 : 0))
    if (!e.shelter) s.wet = Math.max(0, s.wet - dt * 0.002)
    s.mood += (0 - s.mood) * dt * 0.004
    if (e.sadCloud && (e.emitT.sad ?? 0) < this.t) {
      e.emitT.sad = this.t + 0.4
      this.emit('rain', e.x + (this.rnd() - 0.5) * e.r, e.y - e.r * 2.6, 0, 80, 1.2, e)
    }
    if (s.burning > 0) {
      e.burnT -= dt
      if ((e.emitT.burn ?? 0) < this.t) { e.emitT.burn = this.t + 0.3; this.emit('spark', e.x, e.y - e.r, (this.rnd() - 0.5) * 60, -80, 1, e) }
      if (e.burnT <= 0) { s.burning = 0; const old = e.c.name; this.morph(e, 'ash'); this.ev('fire.ash', [e], `${old}烧成了一小撮灰`, { emoji: '🌫️' }) }
    }
    if (e.inside) {
      const host = this.get(e.inside)
      e.insideT -= dt
      if (!host || e.insideT <= 0) {
        e.inside = null
        if (host) { e.x = host.x + host.face * host.r; e.y = this.restY(e, e.x); e.vy = -150; host.s.full = 0; this.ev('spit', [host, e], `${host.c.name}打了个嗝，把${e.c.name}吐了出来`, { emoji: '😮‍💨' }) }
      } else { e.x = host.x; e.y = host.y - host.r * 0.5 }
      return
    }
    this.emitFrom(e, dt)
    if (e.held) return
    this.moveEnt(e, dt)
  }

  private emitFrom(e: Ent, dt: number) {
    const R = this.rnd
    const due = (k: string, every: number) => { if ((e.emitT[k] ?? 0) > this.t) return false; e.emitT[k] = this.t + every * (0.7 + R() * 0.6); return true }
    if (has(e, 'cloud') && !has(e, 'fog') && !has(e, 'abstract')) {
      if (!e.note) e.s.water = Math.min(1.2, e.s.water + dt * (has(e, 'raincloud') ? 0.01 : 0.002))
      else e.s.water = Math.min(1.2, e.s.water + dt * 0.01)
      const threshold = has(e, 'raincloud') ? 0.45 : 0.85
      if (e.s.water > threshold) {
        const snow = this.temp < 2 || e.c.emits.includes('snow') && !e.c.emits.includes('rain')
        if (due('rain', 0.07)) {
          this.emit(snow ? 'snow' : 'rain', e.x + (R() - 0.5) * e.r * 1.6, e.y + e.r * 0.3, 0, snow ? 35 : 170, snow ? 14 : 5, e)
          this.rainLevel = Math.min(1, this.rainLevel + 0.01)
          e.s.water -= e.note ? 0.0015 : 0.004
        }
        if (has(e, 'thunder') && e.s.water > 0.6 && R() < dt / 22 && (e.cd.bolt ?? -99) < this.t - 12) { e.cd.bolt = this.t; this.lightning(e) }
      }
      if (e.s.water < 0.1 && (e.cd.stop ?? -99) < this.t - 60 && e.emitT.rain && this.t - (e.emitT.rain ?? 0) < 2) {
        e.cd.stop = this.t
        this.ev('rain.stop', [e], `${e.c.name}下完了雨，轻了好多`, { emoji: '🌤️' })
      }
      return
    }
    if (has(e, 'water_spray') && due('spray', 30) && (this.temp > 20 || this.inWater(e.x))) {
      for (let i = 0; i < 14; i++) this.emit('drip', e.x + e.face * e.r, e.y - e.r * 2, e.face * (40 + R() * 80), -160 - R() * 80, 3, e, `${e.c.name}扬起鼻子喷了一道水`)
      this.ev('spray', [e], `${e.c.name}喷出一道水柱`, { emoji: '⛲' })
    }
    for (const el of e.c.emits) {
      switch (el) {
        case 'sound':
          if (has(e, 'cloud')) break
          if ((has(e, 'music') || has(e, 'sing')) && !e.s.asleep && due('sound', has(e, 'music') ? 18 : 28)) {
            if (has(e, 'night') !== this.isNight && has(e, 'sing') && !has(e, 'music')) break
            e.bubble = { text: has(e, 'music') ? '♪♫' : '啾～', t: 1.6 }
            this.emit('sound', e.x, e.y - e.r, 0, 0, 1.5, e, has(e, 'music') ? `${e.c.name}响起一段曲子` : `${e.c.name}唱起了歌`, { r: 0, hits: new Set() })
          }
          break
        case 'scent': if (due('scent', 9)) this.emit('scent', e.x, e.y - e.r, (R() - 0.5) * 10, -12, 7, e); break
        case 'heart': if ((e.s.mood > 0.5 || has(e, 'love')) && due('heart', 14)) this.emit('heart', e.x, e.y - e.r * 1.3, (R() - 0.5) * 20, -25, 6, e); break
        case 'spark': if (!has(e, 'firework') && !has(e, 'rocket') && !has(e, 'thunder') && due('spark', has(e, 'fire') ? 2 : 12)) this.emit('spark', e.x, e.y - e.r * 1.2, (R() - 0.5) * 120, -100 - R() * 80, 1.2, e); break
        case 'steam': if (due('steam', 3)) this.emit('steam', e.x, e.y - e.r, 0, -26, 8, e); break
        case 'magic': if ((this.isNight || !has(e, 'star')) && due('magic', 16)) for (let i = 0; i < 5; i++) this.emit('magic', e.x, e.y - e.r, (R() - 0.5) * 70, (R() - 0.2) * 50, 3.5, e); break
        case 'petal': if (due('petal', 3)) this.emit('petal', e.x + (R() - 0.5) * e.r * 2, e.y - e.r * 1.8, 0, 10, 10, e); break
        case 'bubble': if (this.inWater(e.x) && due('bubble', 4)) this.emit('bubble', e.x, e.y - 6, 0, -25, 3, e); break
        case 'rain': if (!has(e, 'cloud') && !has(e, 'water_spray') && due('rain', 0.5)) this.emit('rain', e.x + (R() - 0.5) * 20, e.y - e.r, 0, 140, 4, e); break
        case 'snow': if (!has(e, 'cloud') && due('snow', 0.6)) this.emit('snow', e.x + (R() - 0.5) * 60, e.y - e.r * 2, 0, 30, 10, e); break
      }
    }
  }

  lightning(cloud: Ent) {
    let best: Ent | null = null, bh = 1e9
    for (const e of this.ents) {
      if (Math.abs(e.x - cloud.x) > 260 || isSky(e) || has(e, 'cloud') || e.inside || e.c.move === 'float' || e.c.move === 'fly' || e.flyT > 0) continue
      const top = e.y - e.r * (has(e, 'tall') ? 3 : 1.5)
      if (top < bh) { bh = top; best = e }
    }
    if (!best) return
    this.emit('bolt', cloud.x, cloud.y + cloud.r * 0.3, best.x, best.y - best.r * 1.4, 0.35, cloud)
    this.emit('sound', best.x, best.y - best.r, 0, 0, 2.2, cloud, `${cloud.c.name}劈下一道闪电`, { r: 0, hits: new Set() })
    const t = best
    const root = `${cloud.c.name}劈下一道闪电`
    if (any(t, 'candle', 'lantern') && !t.s.lit) { t.s.lit = true; this.ev('bolt.light', [cloud, t], `闪电点亮了${t.c.name}`, { from: cloud, root, emoji: '⚡' }) }
    else if (has(t, 'metal') || has(t, 'magnet')) { t.s.charge = 1; this.ev('bolt.charge', [cloud, t], `闪电劈中了${t.c.name}，它浑身带电`, { from: cloud, root, emoji: '⚡' }) }
    else if (any(t, 'tree', 'wood') && !this.gentle && t.generated && !t.note && !isGuarded(t, this)) { t.s.burning = 1; t.burnT = 16; this.ev('bolt.fire', [cloud, t], `闪电劈中了${t.c.name}，烧了起来`, { from: cloud, root, emoji: '🔥' }) }
    else if (any(t, 'tree', 'tall')) { t.s.scorch = Math.min(0.6, t.s.scorch + 0.3); this.ev('bolt.tree', [cloud, t], `闪电落在${t.c.name}的树梢，熏黑了一片叶子`, { from: cloud, root, emoji: '⚡' }) }
    else if (has(t, 'firework')) this.boom(t, cloud)
    else if (isAnimal(t)) { t.s.scared = 1; t.s.charge = 0.5; this.ev('bolt.near', [cloud, t], `闪电落在${t.c.name}身边，它的毛都竖起来了`, { from: cloud, root, emoji: '⚡' }); this.seekShelter(t) }
    else this.ev('bolt.ground', [cloud, t], `闪电劈在${t.c.name}旁边`, { from: cloud, root, emoji: '⚡' })
  }

  private moveEnt(e: Ent, dt: number) {
    const R = this.rnd
    const c = e.c
    // 天体
    if (e.scenery && (has(e, 'sun') || has(e, 'moon'))) {
      const d = this.dayFrac
      const k = has(e, 'sun') ? (d - 0.22) / 0.58 : ((d + 0.2) % 1) / 0.42
      e.x = WORLD_W * 0.08 + Math.max(0, Math.min(1, k)) * WORLD_W * 0.84
      e.y = 190 - Math.sin(Math.max(0, Math.min(1, k)) * Math.PI) * 140
      return
    }
    // 骑乘
    if (e.ride) {
      const h = this.get(e.ride)
      e.rideT -= dt
      if (!h || e.rideT <= 0 || h.inside) { e.ride = null; e.vy = -80; e.falling = true; if (h) this.ev('ride.off', [e, h], `${e.c.name}从${h.c.name}身上跳了下来`) }
      else { e.x = h.x; e.y = h.y - h.r * (has(h, 'boat') ? 0.5 : 1.3); e.face = h.face; return }
    }
    if (e.s.frozen > 0.5) return
    // 抛出/下落
    const wy = this.waterYNow()
    const sl = this.geom.shoreL
    const sr = this.geom.shoreR
    if (e.falling || Math.abs(e.vy) > 1 && c.move !== 'fly' && c.move !== 'float' && !e.s.fly && e.flyT <= 0) {
      e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 520 * dt; e.vx *= 0.99
      e.x = Math.max(30, Math.min(WORLD_W - 30, e.x))
      // 山巅云台：跌入谷底前由云海温柔托起
      if (this.scene.physics.cloudFloor && e.y > WORLD_H - 65) {
        e.y = WORLD_H - 65; e.vy = -240; e.bubble = { text: '云海接住了！', t: 1.8 }
        for (let i = 0; i < 6; i++) this.emit('steam', e.x + (R() - 0.5) * 40, e.y, (R() - 0.5) * 40, -35, 2.5, e)
      }
      const inW = wy !== null && this.inWater(e.x)
      const floor = inW && this.pondIce < 0.5 && (c.move === 'swim' || has(e, 'floats') || c.move === 'amphi')
        ? wy! + (c.move === 'swim' ? 20 : 0)
        : inW && this.pondIce >= 0.5 ? wy! : this.groundY(e.x)
      if (e.falling) for (const o of this.near(e.x, e.y, e.r + 10)) {
        if (o === e || isSky(o) || o.inside) continue
        if (isAnimal(o) && e.vy > 60 && (o.cd.bonk ?? -99) < this.t - 8) {
          o.cd.bonk = this.t; o.s.scared = 0.5; o.bubble = { text: '哎哟', t: 1.5 }
          e.vy = -e.vy * 0.4; e.vx = (e.x > o.x ? 1 : -1) * 90
          this.ev('bonk', [e, o], `${e.c.name}正好砸在${o.c.name}头上`, { from: e, emoji: '💫' })
          this.emit('sound', o.x, o.y - o.r, 0, 0, 1.2, o, undefined, { r: 0, hits: new Set() })
          if (this.wants(o, e)) o.seek = { id: e.id, why: 'food', t: 10 }
          break
        }
      }
      if (inW && e.y >= wy! && this.pondIce < 0.5 && c.move !== 'swim' && !has(e, 'floats') && c.move !== 'amphi' && !has(e, 'water_life') && (e.cd.splash ?? -99) < this.t - 10) {
        e.cd.splash = this.t
        for (let i = 0; i < 10; i++) this.emit('drip', e.x, wy!, (R() - 0.5) * 140, -120 - R() * 100, 2, e)
        this.emit('ripple', e.x, wy!, 0, 0, 1.2)
        if (isAnimal(e)) {
          if (this.scene.water?.kind === 'onsen') {
            e.s.frozen = 0; e.s.snowy = 0; e.s.mood = 1; e.bubble = { text: '好暖和～', t: 2.2 }
            this.emit('heart', e.x, wy! - 16, 0, -28, 3, e)
            this.ev('onsen.soak', [e], `${e.c.name}跳进温泉池泡得浑身暖洋洋的`, { from: e, emoji: '♨️' })
          } else {
            e.s.wet = 1
            this.ev('splash', [e], `${e.c.name}扑通一声掉进了水里`, { from: e, emoji: '💦' })
          }
          const midW = sl !== null && sr !== null ? (sl + Math.min(WORLD_W, sr)) / 2 : WORLD_W / 2
          e.vy = -200; e.vx = e.x < midW ? -150 : 150; return
        }
        else if (!e.note) { e.age = e.life + 1; this.recordGone(e, 'sank', `${e.c.name}扑通一声沉进了溪水里`, '🌊'); this.ev('splash.sink', [e], `${e.c.name}沉进了水里`, { from: e }); return }
      }
      if (e.y >= floor) {
        e.y = floor
        if (Math.abs(e.vy) > 160 && has(e, 'bouncy')) { e.vy = -e.vy * 0.55 }
        else { e.vy = 0; e.falling = false; e.vx *= 0.5 }
      }
      return
    }
    // 魔法让它飞 / 被风托起
    const flying = e.s.fly && e.flyT > 0 || e.flyT > 0 && c.move !== 'fly'
    if (e.flyT > 0) { e.flyT -= dt; if (e.flyT <= 0) { e.s.fly = false; if (c.move !== 'fly' && c.move !== 'float') { e.falling = true; e.vy = 0 } } }
    // 避雨
    if (e.shelter) {
      const sh = this.get(e.shelter)
      e.shelterT += dt
      if (!sh || (!this.raining && e.shelterT > 8 && e.s.scared < 0.3) || e.shelterT > 90) {
        e.shelter = null
        if (sh) this.ev('shelter.leave', [e, sh], this.raining ? `${e.c.name}从${sh.c.name}下面钻了出来` : `雨停了，${e.c.name}从${sh.c.name}下面走出来，抖了抖身上的水`)
        if (sh && has(sh, 'umbrella')) sh.open = false
      } else { e.x += (sh.x + (e.id % 2 ? 6 : -6) - e.x) * dt * 2; e.y = has(sh, 'house') ? sh.y - 4 : this.restY(e, e.x); return }
    }
    if (e.s.asleep) return
    // 夜里：困了的回家睡觉
    if (this.isNight && isAnimal(e) && !has(e, 'night') && !e.seek && c.move !== 'swim' && R() < dt / 30) {
      if (has(e, 'sleepy') || has(e, 'nap') || has(e, 'baby') || R() < 0.4) { e.s.asleep = true; return }
    }
    if (has(e, 'night') && !this.isNight && isAnimal(e) && R() < dt / 40) { e.s.asleep = true; return }
    // 找东西
    if (e.seek) {
      e.seek.t -= dt
      const tg = this.get(e.seek.id)
      if (!tg || e.seek.t <= 0 || tg.inside) e.seek = null
      else {
        e.tx = tg.x; e.ty = e.seek.why === 'light' ? tg.y - tg.r - 20 + Math.sin(this.t * 3) * 20 : null
        if (Math.abs(tg.x - e.x) < (tg.r + e.r) * 0.6 && Math.abs((tg.y - tg.r * 0.5) - (e.y - e.r * 0.5)) < 120) this.arrive(e, tg)
      }
    }
    // 漫游（回折羁绊生灵优先循着折痕彼此靠近）
    e.wanderT -= dt
    if (!e.seek && (e.wanderT <= 0 || e.tx === null)) {
      e.wanderT = 3 + R() * 6
      const bonded = e.note ? this.ents.find(o => o !== e && !o.inside && areBonded(e, o)) : undefined
      const fr = Object.entries(e.friends).find(([, v]) => v >= 3)
      const f = fr && R() < 0.5 ? this.get(Number(fr[0])) : undefined
      if (bonded && Math.abs(bonded.x - e.x) > 85 && R() < 0.72) e.tx = bonded.x + (R() - 0.5) * 44
      else if (f) e.tx = f.x + (R() - 0.5) * 60
      else e.tx = Math.max(60, Math.min(WORLD_W - 60, e.x + (R() - 0.5) * 420))
      e.ty = null
      if (c.move === 'fly' || flying) e.ty = 150 + R() * 200
      if (c.move === 'float') e.ty = has(e, 'cloud') ? 70 + R() * 70 : 150 + R() * 120
      if (c.move === 'swim') {
        if (wy !== null && sl !== null && sr !== null) {
          const rightLim = Math.min(WORLD_W - 40, sr - 24)
          e.tx = sl + 24 + R() * Math.max(40, rightLim - sl - 24)
          e.ty = wy + 15 + R() * 40
        } else {
          e.tx = Math.max(80, Math.min(WORLD_W - 80, e.x + (R() - 0.5) * 260))
          e.ty = this.groundY(e.tx) - 8
        }
      }
    }
    const sp = (c.move === 'fly' ? 55 : c.move === 'swim' ? 36 : c.move === 'crawl' ? 9 : c.move === 'float' ? 12 : c.move === 'drift' ? 14 : 30) * (1 - e.s.wet * 0.45) * (e.s.scared > 0.5 ? 2.2 : 1) * (has(e, 'fast') ? 1.6 : 1) * (has(e, 'slow') ? 0.4 : 1) * (has(e, 'lazy') ? 0.6 : 1)
    const dx = (e.tx ?? e.x) - e.x
    if (Math.abs(dx) > 3) e.face = dx > 0 ? 1 : -1
    if (c.move === 'fly' || flying || c.move === 'float') {
      const ty = e.ty ?? e.y
      e.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt) + this.wind(e.x) * (c.move === 'float' ? 14 : 4) * dt + e.vx * dt
      e.y += (ty - e.y) * Math.min(1, dt * 1.1) + e.vy * dt + (c.move === 'fly' ? Math.sin(this.t * 4 + e.phase) * 0.4 : 0)
      e.vx *= 0.96
      e.vy *= 0.92
      e.y = Math.max(32, Math.min(this.groundY(e.x), e.y))
      if (c.move === 'float' && e.generated && (e.x < -150 || e.x > WORLD_W + 150)) e.age = e.life + 1
      if (!e.generated || c.move !== 'float') e.x = Math.max(30, Math.min(WORLD_W - 30, e.x))
      // 鸟偶尔落地
      if (c.move === 'fly' && has(e, 'bird') && R() < dt / 25 && !flying) { e.ty = this.groundY(e.x) - 2 }
      return
    }
    if (c.move === 'swim') {
      // 无水域场景安全分支：鱼儿乘云吐泡缓行，永不产生 NaN
      if (wy === null || sl === null || sr === null) {
        e.x = Math.max(40, Math.min(WORLD_W - 40, e.x + Math.sign(dx) * Math.min(Math.abs(dx), sp * 0.45 * dt) + e.vx * dt))
        e.vx *= 0.94
        e.y += (this.groundY(e.x) - 10 + Math.sin(this.t * 2 + e.phase) * 4 - e.y) * Math.min(1, dt * 4)
        if ((e.emitT.airbub ?? 0) < this.t) { e.emitT.airbub = this.t + 3.5; this.emit('bubble', e.x, e.y - 12, 0, -24, 2, e) }
        return
      }
      if (!this.inWater(e.x) || this.pondIce > 0.5) {
        if (!this.inWater(e.x)) {
          e.tx = (sl + Math.min(WORLD_W - 40, sr)) / 2
          if ((e.emitT.flop ?? 0) < this.t) { e.emitT.flop = this.t + 1; e.vy = -140; e.vx = Math.sign(e.tx - e.x) * 80; e.falling = true; if ((e.cd.flopev ?? -99) < this.t - 30) { e.cd.flopev = this.t; this.ev('fish.flop', [e], `${e.c.name}离了水，一蹦一蹦地往水里挪`, { emoji: '🐟' }) } }
        }
        return
      }
      const ty = e.ty ?? wy + 20
      e.x += Math.sign(dx) * Math.min(Math.abs(dx), sp * dt) + e.vx * dt; e.vx *= 0.95
      e.y += (ty - e.y) * dt * 0.8
      e.x = Math.max(sl + 20, Math.min(Math.min(WORLD_W - 30, sr - 20), e.x))
      return
    }
    if (c.move === 'static' || c.move === 'drift' && !has(e, 'wind_carry')) {
      if (any(e, 'wind_lift') && e.flyT > 0) { e.y += ((150 + Math.sin(this.t + e.phase) * 30) - e.y) * dt; e.x += this.wind(e.x) * 30 * dt; return }
      if (has(e, 'balloon') && !e.scenery) { e.y += (120 - e.y) * dt * 0.1; e.x += (this.wind(e.x) * 20 + e.vx) * dt; e.vx *= 0.97; if (e.y < 130 && !e.note && e.generated) e.age = Math.max(e.age, e.life - 5); return }
      e.x += e.vx * dt; e.vx *= 0.9
      const floats = has(e, 'floats') || has(e, 'water_plant')
      const inW = wy !== null && this.inWater(e.x)
      const yT = inW && (floats || this.pondIce > 0.5) ? wy! + Math.sin(this.t * 1.5 + e.phase) * 2 : this.groundY(e.x)
      if (inW && !floats && this.pondIce < 0.5 && e.y < wy! - 2 && !e.scenery) { e.falling = true; return }
      e.y += (yT - e.y) * Math.min(1, dt * 6)
      return
    }
    if (c.move === 'drift' && has(e, 'wind_carry')) {
      const w = this.wind(e.x)
      e.x += (w * 40 + e.vx) * dt; e.vx *= 0.97
      const gy = this.groundY(e.x)
      if (Math.abs(w) > 0.8 && e.y > gy - 200) e.y -= Math.abs(w) * 20 * dt
      else e.y = Math.min(gy, e.y + 20 * dt)
      e.x = Math.max(30, Math.min(WORLD_W - 30, e.x))
      return
    }
    // 地面上走的
    let nx = e.x + Math.sign(dx) * Math.min(Math.abs(dx), sp * dt) + e.vx * dt
    e.vx *= 0.9
    const water = wy !== null && this.inWater(nx) && this.pondIce < 0.5
    if (water && c.move !== 'amphi' && !has(e, 'swim')) {
      const midW = sl !== null && sr !== null ? (sl + Math.min(WORLD_W, sr)) / 2 : WORLD_W / 2
      nx = e.x; e.tx = e.x + (nx < midW ? -200 : 200); e.wanderT = 2
    }
    e.x = Math.max(30, Math.min(WORLD_W - 30, nx))
    let gy = wy !== null && this.inWater(e.x) ? (this.pondIce >= 0.5 ? wy : wy + 10) : this.groundY(e.x)
    if (c.move === 'hop' || has(e, 'hop')) gy -= Math.abs(Math.sin(e.x * 0.08)) * 14
    e.y += (gy - e.y) * Math.min(1, dt * 10)
    if (wy !== null && this.pondIce >= 0.5 && this.inWater(e.x) && isAnimal(e) && (e.cd.slide ?? -99) < this.t - 60) { e.cd.slide = this.t; e.vx = e.face * 120; this.ev('ice.slide', [e], `${e.c.name}在结冰的水面上滑了一跤`, { emoji: '⛸️' }) }
  }

  // ---------- 接触 ----------
  private contacts() {
    for (const a of this.ents) {
      if (a.inside || a.fold < 0.9) continue
      for (const b of this.near(a.x, a.y - a.r * 0.5, a.r + 70)) {
        // 天体不参与雨水/声音等粒子命中，但它们彼此之间（日月相逢、对月嚎叫）仍是“相遇”
        if (b.id <= a.id || b.inside || b.fold < 0.9) continue
        const dx = Math.abs(a.x - b.x), dy = Math.abs((a.y - a.r * 0.5) - (b.y - b.r * 0.5))
        if (dx > (a.r + b.r) * 0.8 || dy > (a.r + b.r) * 0.9) continue
        this.tryRules(a, b, false)
      }
    }
    for (const [k, v] of this.pairCd) if (v < this.t - 600 && k !== 'rainbow') this.pairCd.delete(k)
  }

  tryRules(a: Ent, b: Ent, forced: boolean) {
    for (const r of RULES) {
      for (const [x, y] of [[a, b], [b, a]] as [Ent, Ent][]) {
        if (!r.a(x, this) || !r.b(y, this)) continue
        const key = `${r.id}:${Math.min(x.id, y.id)}:${Math.max(x.id, y.id)}`
        if ((this.pairCd.get(key) ?? -9999) > this.t - (forced ? Math.min(8, r.cd) : r.cd)) continue
        if (r.run(x, y, this) !== false) { this.pairCd.set(key, this.t); return true }
      }
    }
    return false
  }

  // ---------- 存档（v2：持久化实体 id 以无损重映射 friends + 场景 ID） ----------
  serialize() {
    return {
      v: 2,
      sceneId: this.sceneId,
      t: this.t,
      seed: this.seed,
      saved: Date.now(),
      gentle: this.gentle,
      season: this.season,
      pondIce: this.pondIce,
      pondLevel: this.pondLevel,
      groundWet: this.groundWet,
      vapor: this.vapor,
      lastNight: this.isNight,
      ents: this.ents
        .filter(e => !(e.generated && (e.life - e.age) < 20))
        .map(e => ({
          id: e.id,
          c: e.c, s: e.s, x: e.x, y: e.y, note: e.note, sc: e.scenery, g: e.generated,
          life: e.life === Infinity ? -1 : e.life - e.age,
          fr: e.friends, sad: e.sadCloud, open: e.open,
        })),
      diary: this.diary.slice(-200),
      codex: this.codex,
      gone: this.gone.slice(-80),
      duetPairs: [...this.duetPairs].slice(-200),
    }
  }
  static restore(d: any): World {
    const w = new World(d.seed, normalizeSceneId(d.sceneId))
    w.t = d.t; w.gentle = d.gentle ?? true; w.pondIce = d.pondIce ?? 0; w.vapor = d.vapor ?? 0
    w.pondLevel = typeof d.pondLevel === 'number' ? d.pondLevel : 1
    w.groundWet = typeof d.groundWet === 'number' ? d.groundWet : 0
    w.lastNight = typeof d.lastNight === 'boolean' ? d.lastNight : w.isNight
    if (d.season) w.season = d.season
    if (Array.isArray(d.duetPairs)) {
      for (const k of d.duetPairs) if (typeof k === 'string') w.duetPairs.add(k)
    }
    if (Array.isArray(d.gone)) {
      w.gone = d.gone.slice(-80)
    }
    const idMap = new Map<number, number>()
    const rawEnts = Array.isArray(d.ents) ? d.ents : []
    const created: { ent: Ent; fr: any }[] = []
    for (const s of rawEnts) {
      const e = new Ent(s.c, s.x, s.y)
      e.s = { ...e.s, ...s.s }; e.note = s.note; e.scenery = !!s.sc; e.generated = !!s.g; e.life = s.life < 0 ? Infinity : s.life
      e.sadCloud = !!s.sad; e.open = !!s.open
      e.s.asleep = false
      if (typeof s.id === 'number') idMap.set(s.id, e.id)
      w.ents.push(e)
      created.push({ ent: e, fr: s.fr })
    }
    // 第二遍：用 idMap 重映射 friends，防止重启后好友关系错乱或失效
    const hasIds = (d.v ?? 1) >= 2 && idMap.size > 0
    for (const { ent, fr } of created) {
      const remapped: Record<number, number> = {}
      if (hasIds && fr && typeof fr === 'object') {
        for (const [k, v] of Object.entries(fr)) {
          const nid = idMap.get(Number(k))
          if (nid && typeof v === 'number') remapped[nid] = v
        }
      }
      ent.friends = remapped
    }
    w.diary = d.diary || []; w.codex = d.codex || {}
    // 离线的时间：钟照走，世界补演最多 3 分钟
    const gap = Math.max(0, (Date.now() - (d.saved || Date.now())) / 1000)
    if (gap > 5) {
      w.t += Math.max(0, gap - 180)
      const before = w.diary.length
      const n = Math.min(120, Math.floor(gap / 0.5))
      const sp = w.speed; w.speed = 10
      for (let i = 0; i < n; i++) w.tick(0.05)
      w.speed = sp
      w.awayCount = w.diary.length - before
    }
    return w
  }
  awayCount = 0

  /** 新纸庭的布景 */
  static fresh(seed: number, sceneId: SceneId = 'creek') {
    const w = new World(seed, sceneId)
    w.populateScenery()
    for (let i = 0; i < 2; i++) {
      const c = w.spawn(w.C('cloud'), 400 + i * 1100, 90, { generated: true, life: 400 })
      c.s.water = 0.3
    }
    return w
  }
}

export const hashSeed = (s: string) => hash(s)
