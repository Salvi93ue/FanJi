// 凡几 · 接触配方：两样东西碰到一起会发生什么
// a/b 是判定函数，run 执行并记事件。规则按顺序匹配，越具体的越靠前。
import type { Ent, World } from './world'
import { has, any, isAnimal, isGuarded, isLamp, areBonded } from './world'
import { LEX } from './lexicon'
import { EXTRA_RULES } from './rulesExtra'
import { ECO_RULES } from './rulesEco'

export interface Rule {
  id: string
  name: string
  hint: string
  cd: number
  a: (e: Ent, w: World) => boolean
  b: (e: Ent, w: World) => boolean
  run: (a: Ent, b: Ent, w: World) => boolean | void
}

const T = (...t: string[]) => (e: Ent) => any(e, ...t)
const ANIMAL = (e: Ent) => isAnimal(e) && !e.s.asleep && e.s.frozen < 0.5
const AWAKE = (e: Ent) => isAnimal(e) && !e.s.asleep
const SAFE = (e: Ent, w: World) => w.gentle || !!(e.note && (e.c.tags.includes('sad') || e.s.mood < -0.5))
const nm = (e: Ent) => e.c.name

/** 双人同庭合折信物前置校验：必须分属「我」与「TA」的两张真实纸笺，且每对仅合折一次、全庭上限 6 件 */
function canDuet(a: Ent, b: Ent, w: World): boolean {
  if (!a.note || !b.note) return false
  if (a.note.id.startsWith('sb:') || b.note.id.startsWith('sb:') || a.note.id.startsWith('demo:') || b.note.id.startsWith('demo:')) return false
  if (a.note.mine === b.note.mine) return false
  if (has(a, 'duet_keepsake') || has(b, 'duet_keepsake')) return false
  const pairKey = [a.note.id, b.note.id].sort().join('~')
  if (w.duetPairs.has(pairKey)) return false
  if (w.ents.filter(e => has(e, 'duet_keepsake')).length >= 6) return false
  return true
}

function spawnDuetKeepsake(
  a: Ent, b: Ent, w: World,
  kind: 'biyi' | 'bingdi' | 'starbottle' | 'tongxin',
  lexKey: string, title: string, emoji: string,
) {
  const pairKey = [a.note!.id, b.note!.id].sort().join('~')
  w.duetPairs.add(pairKey)
  const mineEnt = a.note!.mine ? a : b
  const peerEnt = a.note!.mine ? b : a
  const midX = (a.x + b.x) / 2
  const c = w.C(lexKey)
  const spawnY = c.move === 'fly' || c.move === 'float'
    ? Math.min(a.y, b.y) - 36
    : (has({ c } as Ent, 'floats') && w.waterYNow() !== null ? w.waterYNow()! : undefined)
  const ks = w.spawn(c, has({ c } as Ent, 'floats') ? midX : w.safeLandX(midX), spawnY, { generated: false, life: Infinity, fold: 0.1 })
  ks.s.lit = true; ks.s.glow = 0.9; ks.s.mood = 1
  a.s.mood = 1; b.s.mood = 1; a.sadCloud = false; b.sadCloud = false
  a.friends[b.id] = Math.max(4, (a.friends[b.id] || 0) + 2)
  b.friends[a.id] = Math.max(4, (b.friends[a.id] || 0) + 2)
  a.bubble = { text: `合折成${title}啦！`, t: 2.8 }
  b.bubble = { text: '两相心意合一 ✦', t: 2.8 }
  for (let i = 0; i < 10; i++) {
    w.emit(i % 2 ? 'heart' : 'magic', midX + (w.rnd() - 0.5) * 48, ks.y - 16, (w.rnd() - 0.5) * 90, -35 - w.rnd() * 55, 3.6, ks)
  }
  const myAuthor = mineEnt.note!.author || w.myName || '我'
  const peerAuthor = peerEnt.note!.author || w.peerName || 'TA'
  w.pendingDuets.push({
    id: pairKey,
    kind,
    title,
    myPhrase: mineEnt.c.name,
    peerPhrase: peerEnt.c.name,
    myAuthor,
    peerAuthor,
    at: Date.now(),
  })
  w.ev(`duet.${kind}`, [a, b, ks], `${myAuthor}的「${mineEnt.c.name}」与${peerAuthor}的「${peerEnt.c.name}」在庭中心意相撞，合折成双人信物「${title}」！`, { from: a, emoji })
}

export const RULES: Rule[] = [
  // ---------- v5 二阶纸艺合成（越具体的合成越靠前；带产物自排除 + 实体自身冷却 + 同屏上限，严防正反馈刷屏） ----------
  { id: 'craft.skylantern', name: '孔明灯升空', hint: '灯笼 ＋ 火/热汽', cd: 140,
    a: (e) => has(e, 'lantern') && !has(e, 'skylantern') && !has(e, 'riverlantern'),
    b: (e) => any(e, 'fire', 'steam', 'flame', 'stove') && !has(e, 'skylantern'),
    run: (a, b, w) => {
      if ((a.cd.craft ?? -999) > w.t - 140 || w.ents.filter(e => e.generated && has(e, 'skylantern')).length >= 3) return false
      a.cd.craft = w.t
      const sl = w.spawn(w.C('skylantern'), a.x, a.y - 24, { generated: true, life: 120, fold: 0.2 })
      sl.s.lit = true; sl.bubble = { text: '许个愿吧', t: 2.5 }
      w.emit('spark', a.x, a.y - a.r, 0, -60, 1.5, a)
      w.ev('craft.skylantern', [a, b, sl], `${nm(b)}把${nm(a)}烘得鼓鼓的，化作一盏孔明灯缓缓升向夜空`, { from: a, emoji: '🏮' })
    } },
  { id: 'craft.riverlantern', name: '放河灯', hint: '纸船 ＋ 蜡烛/星星', cd: 140,
    a: (e) => has(e, 'boat') && !has(e, 'riverlantern'),
    b: (e) => any(e, 'candle', 'star', 'lantern') && !has(e, 'riverlantern') && !has(e, 'skylantern'),
    run: (a, b, w) => {
      if ((a.cd.craft ?? -999) > w.t - 140 || w.ents.filter(e => e.generated && has(e, 'riverlantern')).length >= 3) return false
      a.cd.craft = w.t
      const rl = w.spawn(w.C('riverlantern'), a.x + 12, w.waterYNow() ?? a.y, { generated: true, life: 180, fold: 0.2 })
      rl.s.lit = true; rl.s.glow = 0.9
      w.emit('magic', rl.x, rl.y - 12, 0, -25, 3, rl)
      w.ev('craft.riverlantern', [a, b, rl], `${nm(a)}载着${nm(b)}漂开，点成一盏温柔发亮的河灯`, { from: a, emoji: '🪷' })
    } },
  { id: 'craft.tanghulu', name: '冰糖葫芦', hint: '冰/雪 ＋ 糖/果子', cd: 160,
    a: (e) => any(e, 'ice', 'snowpile', 'snowflake') && !has(e, 'tanghulu'),
    b: (e) => any(e, 'candy', 'apple', 'cherry', 'fruit', 'honey') && !has(e, 'tanghulu'),
    run: (a, b, w) => {
      if ((a.cd.craft ?? -999) > w.t - 160 || (b.cd.craft ?? -999) > w.t - 160 || w.ents.filter(e => e.generated && has(e, 'tanghulu')).length >= 3) return false
      a.cd.craft = w.t; b.cd.craft = w.t
      const th = w.spawn(w.C('tanghulu'), (a.x + b.x) / 2, undefined, { generated: true, life: 220, fold: 0.2 })
      w.emit('scent', th.x, th.y - 16, 0, -20, 6, th)
      w.ev('craft.tanghulu', [a, b, th], `${nm(a)}裹住了${nm(b)}，“咔嚓”凝成一串甜脆的冰糖葫芦`, { from: b, emoji: '🍡' })
    } },
  { id: 'craft.aurora', name: '纸雕极光', hint: '彩虹 ＋ 音乐/星星（入夜）', cd: 200,
    a: (e, w) => has(e, 'rainbow') && !has(e, 'aurora') && (w.isNight || w.bright < 0.45),
    b: (e) => any(e, 'music', 'star', 'moon', 'song') && !has(e, 'aurora'),
    run: (a, b, w) => {
      if ((a.cd.craft ?? -999) > w.t - 200 || w.ents.some(e => e.generated && has(e, 'aurora'))) return false
      a.cd.craft = w.t
      const au = w.spawn(w.C('aurora'), (a.x + b.x) / 2, 110, { generated: true, life: 90, fold: 0.2 })
      for (const e of w.ents) if (isAnimal(e) && !e.inside && Math.abs(e.x - au.x) < 320) { e.s.mood = 1; e.s.glow = 0.7; e.bubble = { text: '好美！', t: 2.2 } }
      w.ev('craft.aurora', [a, b, au], `${nm(a)}和${nm(b)}在夜空撞出一条纸雕极光，满庭生灵都仰头看呆了`, { from: a, emoji: '🌌' })
    } },
  { id: 'craft.whirlpetal', name: '花旋风', hint: '风/风车 ＋ 花/红梅/落叶', cd: 140,
    a: (e) => any(e, 'wind_maker', 'wind_turn', 'swirl', 'fan') && !has(e, 'whirlpetal'),
    b: (e) => any(e, 'flower', 'plum', 'leaf', 'sakura') && !has(e, 'whirlpetal'),
    run: (a, b, w) => {
      if ((a.cd.craft ?? -999) > w.t - 140 || (b.cd.craft ?? -999) > w.t - 140 || w.ents.filter(e => e.generated && has(e, 'whirlpetal')).length >= 2) return false
      a.cd.craft = w.t; b.cd.craft = w.t
      const wp = w.spawn(w.C('whirlpetal'), b.x, b.y - 12, { generated: true, life: 36, fold: 0.2 })
      for (let i = 0; i < 14; i++) w.emit('petal', b.x + (w.rnd() - 0.5) * 60, b.y - 20, (w.rnd() - 0.5) * 140, -60 - w.rnd() * 80, 4, wp)
      w.ev('craft.whirlpetal', [a, b, wp], `${nm(a)}卷起${nm(b)}，转出一阵漫天飞舞的花旋风`, { from: a, emoji: '🌸' })
    } },

  // ---------- 两相寄送 · 回折羁绊重逢 & 双人同庭合折信物 ----------
  { id: 'bond.reunion', name: '回折重逢', hint: '来信折物 ＋ 回折折物', cd: 95,
    a: (e) => !!e.note,
    b: (e) => !!e.note,
    run: (a, b, w) => {
      if (!areBonded(a, b)) return false
      a.s.mood = 1; b.s.mood = 1; a.sadCloud = false; b.sadCloud = false; a.s.scared = 0; b.s.scared = 0
      a.friends[b.id] = Math.max(4, (a.friends[b.id] || 0) + 2)
      b.friends[a.id] = Math.max(4, (b.friends[a.id] || 0) + 2)
      if (a.c.move !== 'static' && a.c.move !== 'float') { a.vy = -115; a.falling = true }
      if (b.c.move !== 'static' && b.c.move !== 'float') { b.vy = -115; b.falling = true }
      a.bubble = { text: '终于等到你的回折！', t: 2.8 }
      b.bubble = { text: '顺着红线找来啦～', t: 2.8 }
      const mx = (a.x + b.x) / 2
      for (let i = 0; i < 8; i++) w.emit(i % 2 ? 'heart' : 'magic', mx + (w.rnd() - 0.5) * 36, Math.min(a.y, b.y) - 18, (w.rnd() - 0.5) * 60, -32 - w.rnd() * 36, 3.4, a)
      w.ev('bond.reunion', [a, b], `${a.note!.author}的「${nm(a)}」与${b.note!.author}回折的「${nm(b)}」循着折痕重逢，贴在一起舍不得分开`, { from: a, emoji: '🧧' })
    } },
  { id: 'duet.biyi', name: '合折·比翼鹤', hint: '两人的纸笺（含飞鸟/纸鹤/纸飞机或回折羁绊）', cd: 180,
    a: (e) => !!e.note && !has(e, 'duet_keepsake'),
    b: (e) => !!e.note && !has(e, 'duet_keepsake'),
    run: (a, b, w) => {
      if (!canDuet(a, b, w)) return false
      if (!(areBonded(a, b) || any(a, 'bird', 'crane', 'plane', 'kite', 'butterfly') || any(b, 'bird', 'crane', 'plane', 'kite', 'butterfly'))) return false
      spawnDuetKeepsake(a, b, w, 'biyi', 'biyicrane', '比翼鹤', '🕊️')
    } },
  { id: 'duet.bingdi', name: '合折·并蒂莲灯', hint: '两人的纸笺（含花草/小船/暖灯）', cd: 180,
    a: (e) => !!e.note && !has(e, 'duet_keepsake'),
    b: (e) => !!e.note && !has(e, 'duet_keepsake'),
    run: (a, b, w) => {
      if (!canDuet(a, b, w)) return false
      if (!(any(a, 'flower', 'lotus', 'plum', 'boat', 'lantern', 'candle') || any(b, 'flower', 'lotus', 'plum', 'boat', 'lantern', 'candle'))) return false
      spawnDuetKeepsake(a, b, w, 'bingdi', 'bingdilotus', '并蒂莲灯', '🪷')
    } },
  { id: 'duet.starbottle', name: '合折·同心星瓶', hint: '两人的纸笺（含星月/云雪/彩虹/宝石）', cd: 180,
    a: (e) => !!e.note && !has(e, 'duet_keepsake'),
    b: (e) => !!e.note && !has(e, 'duet_keepsake'),
    run: (a, b, w) => {
      if (!canDuet(a, b, w)) return false
      if (!(any(a, 'star', 'moon', 'cloud', 'snow', 'gem', 'rainbow') || any(b, 'star', 'moon', 'cloud', 'snow', 'gem', 'rainbow'))) return false
      spawnDuetKeepsake(a, b, w, 'starbottle', 'starbottle', '同心星瓶', '✨')
    } },
  { id: 'duet.tongxin', name: '合折·同心纸胜', hint: '两人的任意纸笺在庭中相伴结缘', cd: 180,
    a: (e) => !!e.note && !has(e, 'duet_keepsake'),
    b: (e) => !!e.note && !has(e, 'duet_keepsake'),
    run: (a, b, w) => {
      if (!canDuet(a, b, w)) return false
      if ((a.friends[b.id] || 0) < 1 && (b.friends[a.id] || 0) < 1 && a.age < 10 && b.age < 10) return false
      spawnDuetKeepsake(a, b, w, 'tongxin', 'tongxinknot', '同心纸胜', '💞')
    } },

  // ---------- 元素配方 ----------
  { id: 'mix.steam', name: '水火相遇', hint: '火 ＋ 水/冰/雪', cd: 20, a: T('fire'), b: T('puddle', 'ice', 'snowpile', 'liquid', 'snowman'),
    run: (a, b, w) => { w.emit('steam', a.x, a.y - a.r, 0, -40, 6, a); w.emit('steam', b.x, b.y - b.r, 0, -40, 6, b)
      if (!a.note) w.morph(a, 'steam'); if (!b.note && !has(b, 'sea')) w.morph(b, has(b, 'ice') || has(b, 'snowman') ? 'puddle' : 'steam')
      w.ev('mix.steam', [a, b], `${nm(a)}碰上${nm(b)}，“嗤”地冒起一大团白汽`, { from: a, emoji: '♨️' }) } },
  { id: 'mix.cloud_merge', name: '云云相聚', hint: '云 ＋ 云', cd: 400, a: T('cloud'), b: T('cloud'),
    run: (a, b, w) => { if (a.note || b.note) { w.ev('mix.cloud_meet', [a, b], `${nm(a)}和${nm(b)}挨在一起，天暗了一块`, { emoji: '☁️' }); a.s.water += 0.2; return }
      a.s.water = Math.min(1.2, a.s.water + b.s.water); a.c.size = Math.min(4.5, a.c.size + 0.5); a.r = 18 + a.c.size * 13; b.age = b.life + 1
      if (a.s.water > 0.6 && !has(a, 'raincloud')) { a.c = { ...a.c, tags: [...a.c.tags, 'raincloud', 'dark'], look: { ...a.c.look, l: 60, s: 10 } } }
      w.ev('mix.cloud_merge', [a, b], `两朵云撞在一起，合成一朵沉甸甸的${has(a, 'raincloud') ? '乌云' : '大云'}`, { emoji: '☁️' }) } },
  { id: 'mix.rainbow_star', name: '彩虹落星', hint: '彩虹 ＋ 星星', cd: 60, a: T('rainbow'), b: T('star'),
    run: (a, b, w) => { b.s.tint = 1; for (let i = 0; i < 12; i++) w.emit('magic', b.x, b.y - b.r, (Math.random() - 0.5) * 100, -Math.random() * 80, 3, b); w.ev('mix.rainbow_star', [a, b], `${nm(b)}从彩虹上滑下来，拖出一道七彩的尾巴`, { emoji: '🌠' }) } },
  { id: 'mix.snowman', name: '堆雪人', hint: '雪堆 ＋ 雪堆', cd: 30, a: T('snowpile'), b: T('snowpile'),
    run: (a, b, w) => { if (a.note || b.note) return false; w.morph(a, 'snowman'); b.age = b.life + 1; w.ev('mix.snowman', [a, b], '两团雪滚到一起，堆成了一个雪人', { emoji: '⛄' }) } },
  { id: 'mix.snowball', name: '滚雪球', hint: '球 ＋ 雪堆', cd: 30, a: T('ball', 'rollable'), b: T('snowpile'),
    run: (a, b, w) => { a.s.snowy = 1; a.c.size = Math.min(3, a.c.size + 0.4); a.r = 18 + a.c.size * 13; if (!b.note) b.age = b.life + 1; w.ev('mix.snowball', [a, b], `${nm(a)}滚过${nm(b)}，裹成了一个大雪球`, { emoji: '⚪' }) } },
  { id: 'mix.mud', name: '和泥', hint: '水洼 ＋ 沙/土', cd: 40, a: T('puddle'), b: T('sand', 'soil', 'ash'),
    run: (a, b, w) => { if (a.note) return false; w.morph(a, 'mud'); w.ev('mix.mud', [a, b], `${nm(b)}掉进水洼，和成了一摊泥`, { emoji: '🟤' }) } },
  { id: 'mud.pig', name: '泥坑打滚', hint: '爱泥巴的 ＋ 泥', cd: 60, a: T('mud_lover'), b: T('mud', 'puddle'),
    run: (a, b, w) => { a.s.wet = 0.5; a.s.mood = 1; a.bubble = { text: '哼哼～', t: 2 }; w.ev('mud.pig', [a, b], `${nm(a)}在${nm(b)}里打了个滚，舒服得直哼哼`, { emoji: '🐷' }) } },
  { id: 'mix.ice_slide', name: '冰面打滑', hint: '动物 ＋ 冰', cd: 40, a: ANIMAL, b: T('ice', 'slippery'),
    run: (a, b, w) => { a.vx = a.face * 160; a.s.mood = Math.min(1, a.s.mood + 0.2); w.ev('mix.ice_slide', [a, b], `${nm(a)}踩到${nm(b)}，哧溜滑出去老远`, { emoji: '⛸️' }) } },
  { id: 'mix.seed_water', name: '种子喝水', hint: '种子 ＋ 水', cd: 20, a: T('seed', 'sprout'), b: T('puddle', 'liquid', 'water', 'dew'),
    run: (a, b, w) => { w.grow(a, { from: b }); if (!b.note && has(b, 'puddle')) b.age = b.life + 1 } },
  { id: 'mix.ash_seed', name: '灰里发芽', hint: '灰烬 ＋ 种子/水', cd: 40, a: T('ash', 'fertile'), b: T('seed', 'puddle', 'water'),
    run: (a, b, w) => { if (a.note) return false; w.morph(a, 'sprout'); w.ev('mix.ash_seed', [a, b], '灰烬底下冒出了一棵嫩芽', { emoji: '🌱' }) } },
  { id: 'mix.lotus_rain', name: '荷叶接雨', hint: '荷花 ＋ 雨', cd: 60, a: T('lotus'), b: T('raincloud'),
    run: (a, b, w) => { w.ev('mix.lotus', [b, a], `${nm(a)}的叶子接住了雨珠，滚来滚去`, { emoji: '🪷' }) } },

  // ---------- 生灵与物件 ----------
  { id: 'eco.pollinate', name: '采蜜', hint: '蜜蜂/蝴蝶 ＋ 花', cd: 40, a: T('pollinator'), b: T('nectar_src', 'flower'),
    run: (a, b, w) => { a.s.full = Math.min(1, a.s.full + 0.4); b.s.stage = Math.min(2, b.s.stage + 0.3)
      if (has(a, 'bee') && a.s.full >= 0.8 && w.ents.filter(e => has(e, 'honey') && e.generated).length < 3) { a.s.full = 0; const h = w.spawn(w.C('honey'), b.x + 30, undefined, { generated: true, life: 400, fold: 0.3 }); w.ev('eco.honey', [a, h], `${nm(a)}采够了蜜，酿出一罐蜂蜜`, { from: a, emoji: '🍯' }); return }
      if (b.s.stage >= 2 && has(b, 'flower') && !b.note && w.rnd() < 0.5) { const f = w.spawn(w.C('fruit'), b.x, undefined, { generated: true, life: 300, fold: 0.3 }); b.s.stage = 0; w.ev('eco.fruit', [b, f], `${nm(b)}结出了一颗小果子`, { from: a, emoji: '🍒' }); return }
      w.ev('eco.pollinate', [a, b], `${nm(a)}在${nm(b)}上停了停，沾了一身花粉`, { emoji: '🐝' }); w.emit('pollen', b.x, b.y - b.r, 20, -10, 3, b) } },
  { id: 'eco.eat', name: '吃东西', hint: '饿的 ＋ 爱吃的', cd: 30, a: AWAKE, b: (e) => !isAnimal(e) || has(e, 'food') || has(e, 'edible'),
    run: (a, b, w) => { if (!w.wants(a, b) || has(b, 'flower') || a.s.full > 0.8) return false
      a.s.full = 1; a.s.mood = Math.min(1, a.s.mood + 0.5); a.seek = null
      if (has(b, 'sticky') || has(b, 'honey')) a.s.sticky = 1
      if (b.note) { a.bubble = { text: '舔舔', t: 2 }; w.ev('eco.taste', [a, b], `${nm(a)}凑过去闻了闻${nm(b)}，舔了一口，舍不得吃`, { emoji: '😋' }); return }
      const sleepy = has(a, 'bear') || has(a, 'big') && w.rnd() < 0.4
      b.age = b.life + 1
      w.recordGone(b, 'eaten', `${nm(b)}被${nm(a)}一口吃掉了`, '🍽️', nm(a))
      w.ev('eco.eat', [a, b], `${nm(a)}吃掉了${nm(b)}`, { from: b, emoji: '😋' })
      if (sleepy) { a.s.asleep = true; a.bubble = { text: 'Zzz', t: 3 }; w.ev('eco.food_coma', [a], `${nm(a)}吃饱了，倒头就睡，打起了呼噜`, { emoji: '💤' }); w.emit('sound', a.x, a.y - a.r, 0, 0, 1.6, a, undefined, { r: 0, hits: new Set() }) } } },
  { id: 'eco.ant_line', name: '蚂蚁搬家', hint: '蚂蚁 ＋ 甜的', cd: 60, a: T('ant'), b: T('sweet', 'honey'),
    run: (a, b, w) => { if (w.ents.filter(e => has(e, 'ant') && e.generated).length < 6) for (let i = 0; i < 3; i++) w.spawn(w.C('ant'), b.x + 20 + i * 14, undefined, { generated: true, life: 120 })
      w.ev('eco.ant_line', [a, b], `${nm(a)}发现了${nm(b)}，叫来了一队小蚂蚁`, { emoji: '🐜' }) } },
  { id: 'eco.hunt', name: '追捕', hint: '捕猎者 ＋ 猎物', cd: 60, a: (e) => has(e, 'hunter') && AWAKE(e), b: (e) => isAnimal(e) && !has(e, 'big'),
    run: (a, b, w) => { if (!a.c.eats.some(x => has(b, x)) || a.s.full > 0.6) return false
      if (isGuarded(b, w) || SAFE(b, w) || SAFE(a, w) || b.c.size > a.c.size) { b.s.scared = 1; b.tx = b.x + (b.x > a.x ? 260 : -260); a.tx = b.tx; w.ev('eco.chase', [a, b], `${nm(a)}追着${nm(b)}跑了一圈，谁也没抓到谁`, { emoji: '🏃' }); return }
      b.inside = a.id; b.insideT = 20 + w.rnd() * 25; a.s.full = 1; a.c = { ...a.c }; a.bubble = { text: '嗝', t: 2 }
      w.recordGone(b, 'swallowed', `${nm(b)}被${nm(a)}吞进肚子里打盹（稍后会吐出来）`, '🫢', nm(a))
      w.ev('eco.swallow', [a, b], `${nm(a)}一口把${nm(b)}吞进了肚子里，${nm(b)}在里面睡着了`, { emoji: '🫢' }) } },
  { id: 'eco.cat_fish', name: '猫盯鱼', hint: '猫 ＋ 鱼', cd: 60, a: T('cat'), b: T('fish'),
    run: (a, b, w) => { a.bubble = { text: '…', t: 3 }; a.s.mood += 0.2; w.ev('eco.cat_fish', [a, b], `${nm(a)}蹲在岸边，盯着${nm(b)}看了好久`, { emoji: '🐱' }) } },
  { id: 'eco.dog_bone', name: '叼骨头', hint: '狗 ＋ 骨头/球', cd: 50, a: T('dog'), b: T('bone', 'ball', 'dog_toy'),
    run: (a, b, w) => { if (has(b, 'ball')) { b.vx = a.face * 220; b.vy = -160; b.falling = true; a.seek = { id: b.id, why: 'toy', t: 8 }; w.ev('eco.fetch', [a, b], `${nm(a)}一头把${nm(b)}顶飞了，又追了过去`, { from: a, emoji: '⚽' }); return }
      a.s.mood = 1; a.bubble = { text: '汪汪！', t: 2 }; w.ev('eco.bone', [a, b], `${nm(a)}叼起${nm(b)}，尾巴摇个不停`, { emoji: '🦴' }) } },
  { id: 'eco.ball_hit', name: '球滚过来', hint: '球 ＋ 任何东西', cd: 30, a: T('ball', 'bouncy'), b: (e) => !has(e, 'ball'),
    run: (a, b, w) => { if (Math.abs(a.vx) < 50) return false; a.vx = -a.vx * 0.6; a.vy = -100; a.falling = true
      if (isAnimal(b)) { b.s.scared = 0.3; if (has(b, 'playful')) { b.seek = { id: a.id, why: 'toy', t: 8 }; w.ev('eco.ball_play', [a, b], `${nm(a)}滚到${nm(b)}脚下，${nm(b)}来了兴致`, { from: a, emoji: '⚽' }); return } }
      w.ev('eco.ball_bump', [a, b], `${nm(a)}撞上了${nm(b)}，弹了回去`, { from: a }) } },
  { id: 'eco.web', name: '织网', hint: '蜘蛛 ＋ 树/房子', cd: 120, a: T('web_maker'), b: T('tree', 'house', 'flower'),
    run: (a, b, w) => { b.s.glow = 0.3; w.ev('eco.web', [a, b], `${nm(a)}在${nm(b)}上织了一张网，挂着露珠`, { emoji: '🕸️' }) } },
  { id: 'eco.perch', name: '落脚', hint: '鸟 ＋ 高处', cd: 90, a: (e) => has(e, 'bird') && e.c.move === 'fly', b: T('tree', 'house', 'scarecrow', 'tall', 'windmill'),
    run: (a, b, w) => { if (has(b, 'scarecrow')) return false; a.tx = b.x; a.ty = b.y - b.r * 2.2; a.wanderT = 8; w.ev('eco.perch', [a, b], `${nm(a)}落在${nm(b)}顶上歇脚`, { emoji: '🪶' }) } },
  { id: 'eco.scarecrow', name: '吓跑鸟', hint: '稻草人 ＋ 鸟', cd: 60, a: T('scare_birds'), b: T('bird'),
    run: (a, b, w) => { b.flyT = 8; b.s.scared = 1; b.tx = b.x + (b.x > a.x ? 300 : -300); b.ty = 120; w.ev('eco.scarecrow', [a, b], `${nm(b)}看见${nm(a)}，吓得扑腾着飞走了`, { from: a, emoji: '😱' }) } },
  { id: 'eco.cactus_pop', name: '扎破', hint: '带刺的 ＋ 气球', cd: 20, a: T('prickly'), b: T('fragile_pop'),
    run: (a, b, w) => { if (isGuarded(b, w)) { b.s.scared = 1; b.vx = 80; w.ev('eco.prick', [a, b], `${nm(b)}差点被${nm(a)}扎破，赶紧飘开了`, { emoji: '😬' }); return } w.pop(b, { from: a }) } },
  { id: 'eco.magpie_gem', name: '捡亮东西', hint: '喜鹊/乌鸦 ＋ 亮的', cd: 60, a: T('shiny_lover'), b: T('shiny', 'gem', 'mirror'),
    run: (a, b, w) => { if (b.note || b.scenery) { w.ev('eco.shiny_look', [a, b], `${nm(a)}围着亮闪闪的${nm(b)}转了好几圈`, { emoji: '✨' }); return } b.ride = a.id; b.rideT = 30; w.ev('eco.magpie', [a, b], `${nm(a)}叼起${nm(b)}飞走了`, { emoji: '💎' }) } },
  { id: 'eco.squirrel', name: '藏坚果', hint: '松鼠 ＋ 坚果', cd: 60, a: T('squirrel'), b: T('nut_food'),
    run: (a, b, w) => { if (!b.note) { b.age = b.life + 1; if (w.rnd() < 0.5) { const t = w.spawn(w.C('sprout'), a.x + 40, undefined, { generated: true, life: 900, fold: 0.2 }); w.ev('eco.squirrel_tree', [a, t], `${nm(a)}把${nm(b)}埋进土里，忘了埋在哪，第二天冒出一棵嫩芽`, { emoji: '🐿️' }); return } }
      w.ev('eco.squirrel', [a, b], `${nm(a)}抱着${nm(b)}，塞进了腮帮子`, { emoji: '🐿️' }) } },
  { id: 'eco.panda', name: '啃竹子', hint: '熊猫 ＋ 竹子', cd: 60, a: T('panda'), b: T('bamboo', 'food_panda'),
    run: (a, b, w) => { a.s.full = 1; a.s.asleep = w.rnd() < 0.5; w.ev('eco.panda', [a, b], `${nm(a)}抱着${nm(b)}啃了半天${a.s.asleep ? '，啃着啃着睡着了' : ''}`, { emoji: '🐼' }) } },
  { id: 'eco.frog_fly', name: '青蛙捕虫', hint: '青蛙 ＋ 小虫', cd: 60, a: T('frog'), b: (e) => has(e, 'insect') && !has(e, 'big'),
    run: (a, b, w) => { b.flyT = 5; b.tx = b.x + 200; w.ev('eco.frog_fly', [a, b], `${nm(a)}吐出舌头，差一点就粘到了${nm(b)}`, { emoji: '🐸' }) } },
  { id: 'eco.tadpole', name: '蝌蚪长大', hint: '蝌蚪 ＋ 荷花/水草', cd: 120, a: T('grow_frog'), b: T('lotus', 'water_plant', 'reed'),
    run: (a, b, w) => { const old = nm(a); w.morph(a, 'frog'); w.ev('eco.tadpole', [a, b], `${old}在${nm(b)}边上长出了腿，变成一只小青蛙`, { emoji: '🐸' }) } },
  { id: 'eco.snail_shell', name: '缩进壳', hint: '蜗牛/乌龟 ＋ 受惊', cd: 40, a: T('shelter_self'), b: ANIMAL,
    run: (a, b, w) => { if (b.c.size <= a.c.size) return false; a.s.asleep = true; a.bubble = { text: '…', t: 2 }; w.ev('eco.shell', [a, b], `${nm(b)}凑过来，${nm(a)}一下缩进了壳里`, { emoji: '🐢' }) } },
  { id: 'eco.hedgehog', name: '刺猬背果', hint: '刺猬 ＋ 果子', cd: 60, a: T('hedgehog'), b: T('fruit', 'apple', 'leaf'),
    run: (a, b, w) => { if (b.note) return false; b.ride = a.id; b.rideT = 60; w.ev('eco.hedgehog', [a, b], `${nm(a)}打了个滚，把${nm(b)}扎在背上带走了`, { emoji: '🦔' }) } },
  { id: 'eco.monkey_banana', name: '剥香蕉', hint: '猴子 ＋ 香蕉', cd: 60, a: T('monkey'), b: T('banana'),
    run: (a, b, w) => { if (!b.note) b.age = b.life + 1; a.s.mood = 1; const p = w.spawn(w.C('leaf'), a.x + 30, undefined, { generated: true, life: 120 }); p.c.name = '香蕉皮'; p.c.look = { h: 50, s: 80, l: 60 }; p.c.tags.push('slippery'); w.ev('eco.banana', [a, b], `${nm(a)}剥开${nm(b)}吃了，随手把香蕉皮一扔`, { emoji: '🍌' }) } },
  { id: 'eco.slip', name: '踩到香蕉皮', hint: '谁 ＋ 香蕉皮', cd: 30, a: ANIMAL, b: T('slippery'),
    run: (a, b, w) => { if (has(b, 'ice')) return false; a.vy = -160; a.vx = a.face * 100; a.falling = true; a.bubble = { text: '哎呀！', t: 2 }; w.ev('eco.slip', [a, b], `${nm(a)}踩到${nm(b)}，摔了个屁股墩`, { from: b, emoji: '🍌' }); w.emit('sound', a.x, a.y, 0, 0, 1.2, a, undefined, { r: 0, hits: new Set() }) } },
  { id: 'eco.flowerbed', name: '踩花', hint: '大家伙 ＋ 花', cd: 80, a: (e) => isAnimal(e) && e.c.size >= 3, b: T('flower'),
    run: (a, b, w) => { b.s.stage = Math.max(0, b.s.stage - 0.5); w.ev('eco.trample', [a, b], `${nm(a)}一不小心踩歪了${nm(b)}，又低头闻了闻，算是道歉`, { emoji: '🌼' }) } },
  { id: 'eco.flower_crown', name: '戴花', hint: '人/动物 ＋ 花', cd: 100, a: (e) => has(e, 'human') || has(e, 'gentle'), b: (e) => has(e, 'flower') && !e.note,
    run: (a, b, w) => { a.s.tint = 0.4; a.s.mood = 1; w.ev('eco.crown', [a, b], `${nm(a)}摘下${nm(b)}，别在了耳朵边`, { emoji: '🌺' }) } },

  // ---------- 物件 ----------
  { id: 'obj.umbrella', name: '撑伞', hint: '湿的 ＋ 伞', cd: 20, a: (e) => isAnimal(e) && (e.s.wet > 0.3 || e.s.scared > 0.5) && !e.shelter, b: T('umbrella', 'shelter_small', 'shelter'),
    run: (a, b, w) => { if (has(b, 'shelter_small') && a.c.size > 1.3) return false; a.seek = { id: b.id, why: 'shelter', t: 5 }; w.arrive(a, b) } },
  { id: 'obj.boat', name: '坐船', hint: '不会游泳的 ＋ 船', cd: 60, a: (e) => ANIMAL(e) && e.c.move !== 'swim' && e.c.size <= 2, b: T('boat', 'carrier'),
    run: (a, b, w) => { if (has(b, 'animal')) return false; a.ride = b.id; a.rideT = 25; b.vx = 30; w.ev('obj.boat', [a, b], `${nm(a)}跳上了${nm(b)}`, { emoji: '⛵' }) } },
  { id: 'obj.candle_cake', name: '过生日', hint: '蜡烛 ＋ 蛋糕', cd: 120, a: T('candle'), b: T('cake'),
    run: (a, b, w) => { a.s.lit = true; for (const e of w.near(b.x, b.y, 300)) if (isAnimal(e)) { e.s.mood = 1; e.bubble = { text: '生日快乐！', t: 3 } }
      w.emit('sound', b.x, b.y - b.r, 0, 0, 2, b, `${nm(a)}插在了${nm(b)}上`, { r: 0, hits: new Set() }); for (let i = 0; i < 6; i++) w.emit('heart', b.x, b.y - b.r, (w.rnd() - 0.5) * 60, -30, 6, b)
      w.ev('obj.birthday', [a, b], `${nm(a)}插在${nm(b)}上亮了起来，大家围过来唱生日歌`, { emoji: '🎂' }) } },
  { id: 'soc.hope_wish', name: '把期待说给星星', hint: '期待的 ＋ 星星/流星/蒲公英', cd: 150,
    a: (e) => AWAKE(e) && has(e, 'hopeful'),
    b: (e) => any(e, 'wish'),
    run: (a, b, w) => { a.s.mood = Math.min(1, a.s.mood + 0.2); a.seek = null; a.bubble = { text: '…', t: 2 }
      for (let i = 0; i < 8; i++) w.emit('magic', b.x, b.y - b.r, (w.rnd() - 0.5) * 70, -20 - w.rnd() * 50, 3.2, b)
      b.s.glow = 1
      w.ev('soc.hope_wish', [a, b], `${nm(a)}仰头看着${nm(b)}，把心里那点小小的期待说了出来`, { from: b, emoji: '🌠' })
      w.ev('soc.hope_glow', [a, b], `${nm(b)}安安静静地亮了一下，像是答应了`, { from: b, emoji: '✨' }) } },
  { id: 'obj.wish', name: '许愿', hint: '星星/流星/蒲公英 ＋ 谁', cd: 120, a: T('wish'), b: (e) => isAnimal(e) && !e.s.asleep,
    run: (a, b, w) => { if (has(b, 'wish')) return false; for (let i = 0; i < 10; i++) w.emit('magic', a.x, a.y - a.r, (w.rnd() - 0.5) * 120, -w.rnd() * 60, 3, a)
      w.ev('obj.wish', [b, a], `${nm(b)}对着${nm(a)}许了个愿`, { from: a, emoji: '🌟' })
      if (w.rnd() < 0.35 && w.ents.filter(e => e.generated && has(e, 'gift')).length < 2) { const g = w.spawn(w.C('gift'), b.x + 40, 60, { generated: true, life: 200, falling: true }); w.ev('obj.wish_gift', [g], '天上掉下来一个礼物盒', { emoji: '🎁' }) } } },
  { id: 'obj.gift', name: '拆礼物', hint: '礼物 ＋ 谁', cd: 60, a: T('gift', 'chest', 'openable'), b: ANIMAL,
    run: (a, b, w) => { if (has(a, 'umbrella') || a.note || a.scenery || isGuarded(a, w)) return false; const pool = ['candy', 'balloon', 'star', 'firework', 'ball', 'gem', 'cake', 'musicbox', 'butterfly', 'kite']
      const k = pool[Math.floor(w.rnd() * pool.length)]; w.morph(a, k); a.falling = has(a, 'balloon') ? false : a.falling
      w.ev('obj.gift', [b, a], `${nm(b)}拆开了礼盒，里面是${LEX[k].name}`, { emoji: '🎁' }) } },
  { id: 'obj.kettle', name: '沏茶', hint: '水壶 ＋ 杯子/火', cd: 60, a: T('steam_maker'), b: T('drink', 'fire', 'stove'),
    run: (a, b, w) => { for (let i = 0; i < 3; i++) w.emit('steam', a.x, a.y - a.r, 0, -30, 6, a); w.ev('obj.kettle', [a, b], `${nm(a)}咕嘟咕嘟冒着热气`, { emoji: '🫖' }) } },
  { id: 'obj.tea', name: '喝口热的', hint: '冷的/湿的 ＋ 热饮', cd: 60, a: (e) => AWAKE(e) && (e.s.wet > 0.3 || e.s.snowy > 0.3 || e.s.frozen > 0.1 || e.s.mood < 0), b: T('drink', 'cozy', 'warm_place', 'stove'),
      run: (a, b, w) => { a.s.wet = 0; a.s.snowy = 0; a.s.frozen = 0; a.s.mood = 0.8; a.bubble = { text: '呼——', t: 2 }; w.ev('obj.warmup', [a, b], `${nm(a)}凑到${nm(b)}旁边，暖和过来了`, { emoji: '☕' }) } },
  { id: 'obj.warm_company', name: '靠着暖的东西', hint: '暖的/亮的 ＋ 不安的', cd: 100,
    a: (e) => !isAnimal(e) && !e.scenery && any(e, 'warm', 'cozy', 'light_at_night', 'warm_place'),
    b: (e) => AWAKE(e) && (has(e, 'anxious') || has(e, 'timid') && e.s.scared > 0.3),
    run: (a, b, w) => { b.s.scared = Math.max(0, b.s.scared - 0.6); b.s.mood = Math.min(1, b.s.mood + 0.4)
      b.tx = a.x + (b.x > a.x ? a.r + 8 : -a.r - 8); b.wanderT = 6
      w.emit('heart', a.x, a.y - a.r, 0, -24, 4, a)
      w.ev('obj.warm_company', [a, b], `${nm(b)}挪到${nm(a)}旁边，靠了一会儿`, { from: a, emoji: '🫖' })
      w.ev('obj.lean_calm', [a, b], `${nm(b)}贴着那点暖意，慢慢不那么紧了`, { from: b, emoji: '🍵' }) } },
  { id: 'obj.tired_rest', name: '累了就躺下', hint: '疲惫的 ＋ 枕头/被子', cd: 120,
    a: (e, w) => AWAKE(e) && (has(e, 'tired') || e.s.mood < -0.4) && (e.cd.rest ?? -99) < w.t - 40,
    b: T('sleep_aid'),
    run: (a, b, w) => { a.cd.rest = w.t; a.s.asleep = true; a.seek = null; a.bubble = { text: 'Zzz', t: 3 }; a.s.mood = Math.min(1, a.s.mood + 0.2)
      w.ev('obj.tired_rest', [a, b], has(b, 'book') ? `${nm(a)}翻了两页${nm(b)}，眼皮越来越沉` : `${nm(a)}把脸埋进${nm(b)}，整个人一下子软了下来`, { from: b, emoji: '🌙' })
      w.ev('obj.rest_well', [a, b], has(b, 'book') ? `${nm(a)}抱着书睡熟了，书页停在这一行` : `${nm(a)}睡得很沉，呼吸一下一下的`, { from: a, emoji: '💤' }) } },
  { id: 'obj.pillow', name: '睡觉', hint: '困的 ＋ 枕头/书', cd: 80, a: (e, w) => AWAKE(e) && (has(e, 'sleepy') || has(e, 'lazy') || has(e, 'baby') || has(e, 'tired') || e.s.full > 0.6 || e.s.mood < -0.2) && (e.cd.rest ?? -99) < w.t - 40, b: T('sleep_aid'),
    run: (a, b, w) => { a.cd.rest = w.t; a.s.asleep = true; a.bubble = { text: 'Zzz', t: 3 }; w.ev('obj.sleep', [a, b], has(b, 'book') ? `${nm(a)}翻了两页${nm(b)}，趴在上面睡着了` : `${nm(a)}枕着${nm(b)}睡着了`, { emoji: '💤' }) } },
  { id: 'obj.music', name: '奏乐', hint: '乐器 ＋ 谁', cd: 50, a: T('music'), b: (e) => AWAKE(e) && !has(e, 'music'),
    run: (a, b, w) => { if (has(a, 'abstract') && !a.note) return false; w.emit('sound', a.x, a.y - a.r, 0, 0, 1.6, a, `${nm(b)}碰响了${nm(a)}`, { r: 0, hits: new Set() }); a.bubble = { text: '♪', t: 2 }; w.ev('obj.music', [b, a], `${nm(b)}拨了一下${nm(a)}`, { emoji: '🎵' }) } },
  { id: 'obj.chime', name: '碰响风铃', hint: '谁 ＋ 风铃', cd: 30, a: (e) => isAnimal(e) && !e.s.asleep, b: T('ring_in_wind', 'bell'),
    run: (a, b, w) => { b.bubble = { text: '叮铃', t: 1.5 }; w.emit('sound', b.x, b.y - b.r, 0, 0, 1.4, b, undefined, { r: 0, hits: new Set([a.id]) }); w.ev('obj.chime', [a, b], `${nm(a)}碰响了${nm(b)}`, { emoji: '🎐' }) } },
  { id: 'obj.clock', name: '闹钟响', hint: '闹钟 ＋ 睡着的', cd: 60, a: T('clock'), b: (e) => isAnimal(e) && e.s.asleep,
    run: (a, b, w) => { a.bubble = { text: '叮铃铃——', t: 2 }; w.emit('sound', a.x, a.y - a.r, 0, 0, 2, a, `${nm(a)}响了`, { r: 0, hits: new Set() }); w.ev('obj.clock', [a, b], `${nm(a)}在${nm(b)}耳边响了`, { emoji: '⏰' }) } },
  { id: 'obj.coffee', name: '提神', hint: '睡着的 ＋ 咖啡', cd: 60, a: (e) => isAnimal(e) && (e.s.asleep || has(e, 'lazy')), b: T('wake', 'coffee'),
    run: (a, b, w) => { a.s.asleep = false; a.s.mood = 0.6; a.bubble = { text: '醒了！', t: 2 }; w.ev('obj.coffee', [a, b], `${nm(a)}闻到${nm(b)}的味道，一下子精神了`, { emoji: '☕' }) } },
  { id: 'obj.magnet', name: '吸住', hint: '磁铁 ＋ 金属', cd: 40, a: T('magnetic'), b: T('metal'),
    run: (a, b, w) => { b.vx = (a.x - b.x) * 2; w.ev('obj.magnet', [a, b], `${nm(a)}“啪”地吸住了${nm(b)}`, { emoji: '🧲' }) } },
  { id: 'obj.mirror', name: '照镜子', hint: '镜子 ＋ 谁', cd: 90, a: T('reflect'), b: (e) => AWAKE(e),
    run: (a, b, w) => { b.bubble = { text: '咦？', t: 2 }; if (w.sunOut) for (let i = 0; i < 5; i++) w.emit('magic', a.x, a.y - a.r, 60 + w.rnd() * 60, -w.rnd() * 40, 2, a); w.ev('obj.mirror', [b, a], `${nm(b)}在${nm(a)}里看见了另一个自己，歪着头看了半天`, { emoji: '🪞' }) } },
  { id: 'obj.letter', name: '送信', hint: '信鸽/纸飞机 ＋ 信', cd: 90, a: T('messenger'), b: T('letter', 'envelope'),
    run: (a, b, w) => { if (a === b || has(a, 'letter')) return false; b.ride = a.id; b.rideT = 30; a.flyT = 20; w.ev('obj.letter', [a, b], `${nm(a)}带上${nm(b)}，往远处飞去`, { emoji: '💌' }) } },
  { id: 'obj.lantern_moth', name: '扑火', hint: '飞蛾/萤火虫 ＋ 亮着的灯', cd: 60, a: T('light_lover'), b: (e) => isLamp(e) ? e.s.lit : (has(e, 'light_at_night') || e.s.lit || has(e, 'bright')),
    run: (a, b, w) => { if (!w.isNight) return false; a.tx = b.x; a.ty = b.y - b.r - 20; a.s.glow = 0.5; w.ev('obj.moth', [a, b], `${nm(a)}围着${nm(b)}一圈圈地转`, { emoji: '🦋' }) } },
  { id: 'obj.balloon_lift', name: '被气球拎起', hint: '气球 ＋ 小家伙', cd: 120, a: T('float_up'), b: (e) => isAnimal(e) && e.c.size <= 1.2 && e.c.move !== 'fly',
    run: (a, b, w) => { b.flyT = 12; b.s.fly = true; b.ride = null; w.ev('obj.balloon_lift', [a, b], `${nm(b)}抓住${nm(a)}的线，双脚离了地`, { emoji: '🎈' }) } },
  { id: 'obj.fan', name: '风扇吹', hint: '风扇 ＋ 轻的', cd: 40, a: T('wind_maker'), b: (e) => any(e, 'light_weight', 'wind_lift', 'paper', 'leaf', 'cloud', 'fragile_flame'),
    run: (a, b, w) => { w.applyWind(b, 1.5, a, `${nm(a)}呼呼地吹`); w.ev('obj.fan', [a, b], `${nm(a)}把${nm(b)}吹得直晃`, { emoji: '🌀' }) } },
  { id: 'obj.fridge', name: '放进冰箱', hint: '冰箱 ＋ 吃的', cd: 60, a: T('cold_maker'), b: T('food', 'drink'),
    run: (a, b, w) => { if (has(b, 'melt_heat')) { b.s.frozen = 0.6; w.ev('obj.fridge', [a, b], `${nm(b)}在${nm(a)}旁边冻得硬邦邦的`, { emoji: '🧊' }); return } w.applyCold(b, 1, a) } },
  { id: 'obj.stove', name: '烤一烤', hint: '炉子 ＋ 吃的/湿的', cd: 60, a: T('warm_place', 'stove'), b: (e) => has(e, 'food') || e.s.wet > 0.3,
    run: (a, b, w) => { if (has(a, 'house')) return false; w.applyHeat(b, 1.2, a); if (has(b, 'bread') || has(b, 'food')) { b.c.look = { ...b.c.look, l: Math.max(30, b.c.look.l - 10) }; w.emit('scent', b.x, b.y - 10, 0, -15, 7, b); w.ev('obj.toast', [a, b], `${nm(b)}被${nm(a)}烤得焦香`, { emoji: '🔥' }) } } },
  { id: 'obj.car', name: '搭车', hint: '小家伙 ＋ 车', cd: 90, a: (e) => ANIMAL(e) && e.c.size <= 2 && e.c.move !== 'fly', b: (e) => has(e, 'vehicle') && !has(e, 'boat') && !has(e, 'rocket'),
    run: (a, b, w) => { a.ride = b.id; a.rideT = 20; b.tx = b.x + (w.rnd() < 0.5 ? 400 : -400); w.emit('sound', b.x, b.y - b.r, 0, 0, 1.2, b, `${nm(b)}按了声喇叭`, { r: 0, hits: new Set() }); w.ev('obj.car', [a, b], `${nm(a)}搭上了${nm(b)}，嘀嘀地开走了`, { emoji: '🚗' }) } },
  { id: 'obj.rocket', name: '坐火箭', hint: '谁 ＋ 火箭', cd: 200, a: ANIMAL, b: T('rocket'),
    run: (a, b, w) => { a.ride = b.id; a.rideT = 12; b.flyT = 12; b.vy = -260; b.ty = 40; w.ev('obj.rocket', [a, b], `${nm(a)}钻进${nm(b)}，倒数三二一，飞了！`, { emoji: '🚀' }) } },
  { id: 'obj.camera', name: '拍照', hint: '相机 ＋ 谁', cd: 120, a: T('camera', 'flash'), b: (e) => AWAKE(e),
    run: (a, b, w) => { b.s.glow = 1; b.bubble = { text: '耶✌', t: 2 }; if (has(b, 'timid')) { b.s.scared = 0.6 } w.ev('obj.photo', [a, b], `${nm(a)}“咔嚓”一声，给${nm(b)}拍了张照`, { emoji: '📷' }) } },
  { id: 'obj.bottle', name: '漂流瓶', hint: '漂流瓶 ＋ 水', cd: 100, a: T('bottle'), b: T('sea', 'fish', 'boat', 'water_life'),
    run: (a, b, w) => { a.vx = 40; w.ev('obj.bottle', [a, b], `${nm(a)}在${nm(b)}旁边漂呀漂，里面好像卷着一张纸条`, { emoji: '🍾' }) } },
  { id: 'obj.book', name: '读书', hint: '人/聪明的 ＋ 书', cd: 100, a: (e) => AWAKE(e) && any(e, 'human', 'wise', 'clever', 'smart'), b: T('knowledge'),
    run: (a, b, w) => { a.s.glow = 0.4; a.bubble = { text: '原来如此', t: 2 }; w.ev('obj.read', [a, b], `${nm(a)}捧着${nm(b)}读得入了迷`, { emoji: '📖' }) } },
  { id: 'obj.scarf', name: '围上围巾', hint: '冷的 ＋ 围巾', cd: 100, a: (e) => isAnimal(e) && (e.s.snowy > 0.2 || e.s.frozen > 0 || e.s.wet > 0.5), b: T('scarf', 'wool', 'warm'),
    run: (a, b, w) => { a.s.frozen = 0; a.s.snowy = 0; a.s.mood = 0.7; w.ev('obj.scarf', [a, b], `${nm(a)}裹上了${nm(b)}，不冷了`, { emoji: '🧣' }) } },

  // ---------- 天象 ----------
  { id: 'sky.wolf_moon', name: '对月嚎叫', hint: '狼 ＋ 月亮', cd: 200, a: T('howl'), b: T('moon'),
    run: (a, b, w) => { a.bubble = { text: '嗷呜——', t: 3 }; w.emit('sound', a.x, a.y - a.r, 0, 0, 2, a, `${nm(a)}对着${nm(b)}长嚎`, { r: 0, hits: new Set() }); w.ev('sky.wolf_moon', [a, b], `${nm(a)}对着${nm(b)}长长地嚎了一声`, { emoji: '🐺' }) } },
  { id: 'sky.sun_moon', name: '日月相逢', hint: '太阳 ＋ 月亮', cd: 300, a: T('sun'), b: T('moon'),
    run: (a, b, w) => { for (let i = 0; i < 16; i++) w.emit('magic', (a.x + b.x) / 2, (a.y + b.y) / 2, (w.rnd() - 0.5) * 200, (w.rnd() - 0.5) * 200, 3, a); w.ev('sky.eclipse', [a, b], `${nm(a)}和${nm(b)}碰了一下，天色暗了一瞬，又亮了`, { emoji: '🌗' }) } },
  { id: 'sky.sunflower', name: '向日葵', hint: '向日葵 ＋ 太阳', cd: 200, a: T('follow_sun'), b: T('sun', 'light'),
    run: (a, b, w) => { a.face = b.x > a.x ? 1 : -1; a.s.glow = 0.6; w.ev('sky.sunflower', [a, b], `${nm(a)}把脸转向了${nm(b)}`, { emoji: '🌻' }) } },
  { id: 'sky.star_fall', name: '星星落进水', hint: '星星 ＋ 水', cd: 120, a: T('star'), b: T('sea', 'puddle', 'water_life', 'lotus'),
    run: (a, b, w) => { b.s.glow = 1; w.ev('sky.star_water', [a, b], `${nm(a)}的倒影落进了${nm(b)}里，一闪一闪`, { emoji: '✨' }) } },
  { id: 'sky.rainbow_walk', name: '彩虹下走过', hint: '谁 ＋ 彩虹', cd: 100, a: (e) => isAnimal(e) && e.c.move !== 'static', b: T('rainbow'),
    run: (a, b, w) => { if (a === b) return false; a.s.tint = 1; a.s.mood = 1; w.ev('sky.rainbow_walk', [a, b], `${nm(a)}从${nm(b)}底下走过，染上了七种颜色`, { emoji: '🌈' }) } },
  { id: 'sky.fog', name: '雾里迷路', hint: '雾 ＋ 谁', cd: 100, a: T('fog'), b: (e) => AWAKE(e),
    run: (a, b, w) => { b.tx = b.x + (w.rnd() - 0.5) * 300; b.s.wet = Math.min(1, b.s.wet + 0.2); w.ev('sky.fog', [a, b], `${nm(b)}在${nm(a)}里绕了半天，找不着路`, { emoji: '🌫️' }) } },
  { id: 'sky.dew', name: '晨露', hint: '露珠 ＋ 花草', cd: 100, a: T('dew'), b: T('flower', 'grass', 'leaf'),
    run: (a, b, w) => { b.s.glow = 0.6; w.ev('sky.dew', [a, b], `${nm(a)}挂在${nm(b)}上，亮晶晶的`, { emoji: '💧' }) } },
  { id: 'sky.wind_kite', name: '放风筝', hint: '风 ＋ 风筝/纸飞机', cd: 40, a: T('wind_src'), b: T('wind_lift', 'light_weight', 'wind_carry'),
    run: (a, b, w) => { w.applyWind(b, 2, a, `${nm(a)}刮了过来`) } },
  { id: 'sky.wind_cloud', name: '风吹云', hint: '风 ＋ 云', cd: 40, a: T('wind_src', 'wind_maker'), b: T('cloud'),
    run: (a, b, w) => { b.vx += (b.x > a.x ? 1 : -1) * 60; if (!b.note && b.s.water > 0.3) { b.s.water -= 0.3; for (let i = 0; i < 10; i++) w.emit('rain', b.x + (w.rnd() - 0.5) * b.r * 2, b.y, (b.x > a.x ? 60 : -60), 160, 4, b) } w.ev('sky.wind_cloud', [a, b], `${nm(a)}把${nm(b)}推走了，洒下一阵雨`, { emoji: '🌬️' }) } },
  { id: 'sky.lightning_strike', name: '雷劈', hint: '闪电 ＋ 谁', cd: 60, a: T('electric'), b: (e) => !has(e, 'electric'),
    run: (a, b, w) => { if (has(b, 'metal')) { b.s.charge = 1; w.ev('sky.zap_metal', [a, b], `${nm(a)}碰到${nm(b)}，${nm(b)}带上了电`, { emoji: '⚡' }); return } for (let i = 0; i < 8; i++) w.emit('spark', a.x, a.y - a.r, (w.rnd() - 0.5) * 200, -w.rnd() * 150, 1.2, a); w.ev('sky.zap', [a, b], `${nm(a)}噼啪一下，溅出一串火星`, { emoji: '⚡' }) } },
  { id: 'sky.charge_touch', name: '触电', hint: '带电的 ＋ 谁', cd: 40, a: (e) => e.s.charge > 0.3, b: (e) => isAnimal(e),
    run: (a, b, w) => { a.s.charge = 0; b.s.scared = 0.8; b.vy = -100; b.falling = true; b.bubble = { text: '麻！', t: 1.5 }; w.ev('sky.shock', [a, b], `${nm(b)}碰到带电的${nm(a)}，麻得一蹦三尺高`, { from: a, emoji: '⚡' }) } },

  // ---------- 神话 ----------
  { id: 'myth.phoenix', name: '浴火重生', hint: '凤凰 ＋ 灰烬/火', cd: 200, a: T('rebirth'), b: T('ash', 'fire'),
    run: (a, b, w) => { a.s.glow = 1; a.s.scorch = 0; for (let i = 0; i < 16; i++) w.emit('spark', a.x, a.y - a.r, (w.rnd() - 0.5) * 200, -w.rnd() * 200, 1.6, a); if (has(b, 'ash') && !b.note) w.morph(b, 'flower'); w.ev('myth.phoenix', [a, b], `${nm(a)}落进${nm(b)}，翅膀一振，火光里开出一朵花`, { emoji: '🔥' }) } },
  { id: 'myth.dragon', name: '龙吐火', hint: '龙 ＋ 能点着的', cd: 60, a: T('fire_breath'), b: (e) => any(e, 'candle', 'lantern', 'firework', 'fire', 'ice', 'snowman', 'cold', 'cake'),
    run: (a, b, w) => { for (let i = 0; i < 10; i++) w.emit('spark', a.x + a.face * a.r, a.y - a.r, a.face * (100 + w.rnd() * 100), -w.rnd() * 60, 1, a); w.applyHeat(b, 2, a); w.ev('myth.dragon', [a, b], `${nm(a)}对着${nm(b)}“呼”地吐了口火`, { emoji: '🐉' }) } },
  { id: 'myth.unicorn', name: '独角兽', hint: '独角兽 ＋ 难过的', cd: 100, a: T('unicorn', 'qilin'), b: (e) => e.s.mood < 0 || e.sadCloud || e.s.wet > 0.4,
    run: (a, b, w) => { b.s.mood = 1; b.sadCloud = false; b.s.wet = 0; b.s.tint = 1; w.ev('myth.unicorn', [a, b], `${nm(a)}用角碰了碰${nm(b)}，${nm(b)}身上的水和不开心都不见了`, { emoji: '🦄' }) } },
  { id: 'myth.crane_pair', name: '比翼', hint: '纸鹤 ＋ 纸鹤', cd: 200, a: T('crane'), b: T('crane'),
    run: (a, b, w) => { a.friends[b.id] = 5; b.friends[a.id] = 5; for (let i = 0; i < 6; i++) w.emit('heart', (a.x + b.x) / 2, a.y - a.r, (w.rnd() - 0.5) * 50, -30, 6, a); w.ev('myth.crane_pair', [a, b], `${nm(a)}和${nm(b)}并排飞了一圈，像约好了一样`, { emoji: '🕊️' }) } },
  { id: 'myth.whale_song', name: '鲸歌', hint: '鲸 ＋ 水里的', cd: 150, a: T('whale'), b: T('water_life', 'boat'),
    run: (a, b, w) => { w.emit('sound', a.x, a.y - a.r, 0, 0, 2.4, a, `${nm(a)}低低地唱起了歌`, { r: 0, hits: new Set() }); w.ev('myth.whale', [a, b], `${nm(a)}唱起了歌，${nm(b)}在旁边静静听着`, { emoji: '🐋' }) } },

  // ---------- 关系（兜底，让任意两只都会发生点什么） ----------
  { id: 'soc.love', name: '心心相印', hint: '装着爱的 ＋ 谁', cd: 120, a: (e) => has(e, 'love') && !!e.note, b: (e) => !!e.note,
    run: (a, b, w) => { a.friends[b.id] = (a.friends[b.id] || 0) + 2; b.friends[a.id] = (b.friends[a.id] || 0) + 2; for (let i = 0; i < 4; i++) w.emit('heart', a.x, a.y - a.r, (w.rnd() - 0.5) * 30, -30, 5, a); w.ev('soc.love', [a, b], `${nm(a)}挨着${nm(b)}，冒出了好多小爱心`, { emoji: '💞' }) } },
  { id: 'soc.soothe', name: '温柔陪伴', hint: '温和的 ＋ 不安的', cd: 90,
    a: (e) => AWAKE(e) && any(e, 'calm', 'gentle', 'warm') && !has(e, 'anxious'),
    b: (e) => AWAKE(e) && (has(e, 'anxious') || e.s.scared > 0.35 || e.s.mood < -0.5),
    run: (a, b, w) => { b.s.scared = 0; b.s.mood = Math.min(1, b.s.mood + 0.55); b.bubble = { text: '…', t: 2 }
      if (!b.note) b.c = { ...b.c, tags: b.c.tags.filter(t => t !== 'anxious') }
      a.friends[b.id] = (a.friends[b.id] || 0) + 2
      w.emit('heart', a.x, a.y - a.r, 0, -30, 4, a)
      w.ev('soc.soothe', [a, b], `${nm(a)}挨着${nm(b)}坐下，什么都没说，只是陪着`, { from: a, emoji: '🫂' })
      w.ev('soc.relax', [a, b], `${nm(b)}的呼吸慢慢匀了，肩膀也松了下来`, { from: b, emoji: '🌿' })
      // 不是定时器：只是让它自己去找最近能歇一歇的地方，后面的“睡着/醒来”由真实接触决定
      if (has(b, 'tired') || has(b, 'sleepy')) {
        let pad: Ent | null = null, bd = 400
        for (const s of w.ents) { if (!has(s, 'sleep_aid') || s === b) continue; const d = Math.abs(s.x - b.x); if (d < bd) { bd = d; pad = s } }
        if (pad) b.seek = { id: pad.id, why: 'rest', t: 12 }
      } } },
  { id: 'soc.miss_found', name: '找到你了', hint: '想念的 ＋ 对方写的纸笺', cd: 160,
    a: (e) => AWAKE(e) && has(e, 'miss') && !!e.note,
    b: (e) => !!e.note && !e.inside,
    run: (a, b, w) => { if (!a.note || !b.note || a.note.mine === b.note.mine) return false
      a.seek = null; a.s.mood = 1; b.s.mood = Math.min(1, b.s.mood + 0.5)
      a.friends[b.id] = (a.friends[b.id] || 0) + 3; b.friends[a.id] = (b.friends[a.id] || 0) + 3
      a.bubble = { text: '找到你了', t: 2.5 }
      for (let i = 0; i < 7; i++) w.emit('heart', (a.x + b.x) / 2, a.y - a.r, (w.rnd() - 0.5) * 60, -26 - w.rnd() * 20, 6, a)
      w.ev('soc.miss_found', [a, b], `${nm(a)}绕了大半个纸庭，终于挨到了${nm(b)}身边`, { emoji: '💌' }) } },
  { id: 'soc.sorry', name: '递一朵花', hint: '道歉的 ＋ 生气/委屈的', cd: 200,
    a: (e) => AWAKE(e) && has(e, 'sorry'),
    b: (e) => !e.inside && (has(e, 'angry') || has(e, 'wronged') || e.sadCloud || e.s.mood < -0.3),
    run: (a, b, w) => { const f = w.spawn(w.C('flower'), (a.x + b.x) / 2, undefined, { generated: true, life: 600, fold: 0.2 })
      b.s.mood = Math.min(1, b.s.mood + 0.7); b.sadCloud = false; a.s.mood = Math.min(1, a.s.mood + 0.5)
      if (!b.note) b.c = { ...b.c, tags: b.c.tags.filter(t => t !== 'angry') }
      a.bubble = { text: '对不起', t: 2.5 }
      w.ev('soc.sorry', [a, b, f], `${nm(a)}低着头，把一朵小花递到${nm(b)}跟前`, { emoji: '🌼' })
      w.ev('soc.forgive', [b, a], `${nm(b)}收下了花，气消了一大半`, { from: b, emoji: '🤍' }) } },
  { id: 'soc.proud', name: '炫耀', hint: '骄傲的 ＋ 谁', cd: 220,
    a: (e) => AWAKE(e) && has(e, 'proud'),
    b: (e) => AWAKE(e) && !has(e, 'proud'),
    run: (a, b, w) => { a.s.glow = 1; a.vy = -120; a.falling = a.c.move !== 'fly' && a.c.move !== 'float'
      for (let i = 0; i < 10; i++) w.emit('confetti', a.x, a.y - a.r, (w.rnd() - 0.5) * 140, -w.rnd() * 120, 2.5, a)
      b.bubble = { text: '好厉害！', t: 2 }
      w.ev('soc.proud', [a, b], `${nm(a)}挺起胸跳了一下，${nm(b)}在旁边拍手`, { emoji: '🎉' }) } },
  { id: 'soc.shy', name: '躲到身后', hint: '害羞的 ＋ 熟悉的', cd: 160,
    a: (e) => AWAKE(e) && has(e, 'shy'),
    b: (e) => AWAKE(e) && !has(e, 'shy') && e.c.size >= 1,
    run: (a, b, w) => { a.tx = b.x - b.face * (b.r + 6); a.wanderT = 6; a.s.tint = Math.max(a.s.tint, 0.25)
      a.bubble = { text: '……', t: 2 }
      w.ev('soc.shy', [a, b], `${nm(a)}一下子躲到${nm(b)}身后，只露出一只耳朵`, { emoji: '🙈' }) } },
  { id: 'soc.comfort', name: '安慰', hint: '谁 ＋ 难过的', cd: 90, a: (e) => AWAKE(e) && e.s.mood >= 0 && !e.sadCloud, b: (e) => (e.sadCloud || e.s.mood < -0.4) && !e.s.asleep,
    run: (a, b, w) => { b.s.mood = Math.min(1, b.s.mood + 0.6); if (b.s.mood > 0) b.sadCloud = false; a.friends[b.id] = (a.friends[b.id] || 0) + 2; w.emit('heart', a.x, a.y - a.r, 0, -30, 4, a)
      w.ev('soc.comfort', [a, b], b.sadCloud ? `${nm(a)}陪${nm(b)}坐了一会儿` : `${nm(a)}陪${nm(b)}坐了一会儿，${nm(b)}头上的小乌云散了`, { emoji: '🫂' }) } },
  { id: 'soc.share_umbrella', name: '共伞', hint: '躲雨的 ＋ 淋雨的', cd: 60, a: (e) => !!e.shelter, b: (e) => isAnimal(e) && e.s.wet > 0.5 && !e.shelter,
    run: (a, b, w) => { const sh = w.get(a.shelter); if (!sh) return false; b.seek = { id: sh.id, why: 'shelter', t: 5 }; w.arrive(b, sh); a.friends[b.id] = (a.friends[b.id] || 0) + 2; w.ev('soc.share', [a, b], `${nm(a)}往边上挪了挪，给${nm(b)}让了块地方`, { emoji: '🤝' }) } },
  { id: 'soc.ride', name: '骑在背上', hint: '小的 ＋ 大的', cd: 120, a: (e) => ANIMAL(e) && e.c.size <= 1.3 && !e.ride && e.c.move !== 'swim' && !has(e, 'water_life'), b: (e) => ANIMAL(e) && e.c.size >= 2.5 && !has(e, 'hunter') && e.c.move !== 'swim' && e.c.move !== 'fly',
    run: (a, b, w) => { if (has(a, 'fly') && a.c.move === 'fly' && w.rnd() < 0.5) { a.ride = b.id; a.rideT = 30; w.ev('soc.perch', [a, b], `${nm(a)}落在了${nm(b)}的背上`, { emoji: '🪶' }); return } a.ride = b.id; a.rideT = 25; w.ev('soc.ride', [a, b], `${nm(a)}爬上了${nm(b)}的背`, { emoji: '🐾' }) } },
  { id: 'soc.play', name: '一起玩', hint: '活泼的 ＋ 动物', cd: 60, a: (e) => ANIMAL(e) && (has(e, 'playful') || has(e, 'baby')), b: ANIMAL,
    run: (a, b, w) => { a.friends[b.id] = (a.friends[b.id] || 0) + 1; b.friends[a.id] = (b.friends[a.id] || 0) + 1; a.s.mood = Math.min(1, a.s.mood + 0.3); b.s.mood = Math.min(1, b.s.mood + 0.3)
      const f = a.friends[b.id] >= 3; a.tx = b.x + 80; b.tx = a.x - 80
      w.ev(f ? 'soc.friends' : 'soc.play', [a, b], f ? `${nm(a)}和${nm(b)}成了好朋友，走到哪儿都一起` : `${nm(a)}和${nm(b)}追着玩了一会儿`, { emoji: f ? '🤞' : '🐾' }) } },
  { id: 'soc.same', name: '同类', hint: '同一种 ＋ 同一种', cd: 120, a: AWAKE, b: AWAKE,
    run: (a, b, w) => { if (a.c.body !== b.c.body || a.c.look.ear !== b.c.look.ear) return false; a.friends[b.id] = (a.friends[b.id] || 0) + 1; b.friends[a.id] = (b.friends[a.id] || 0) + 1; w.ev('soc.same', [a, b], `${nm(a)}遇见了${nm(b)}，互相碰了碰鼻子`, { emoji: '👃' }) } },
  { id: 'soc.timid', name: '躲开', hint: '胆小的 ＋ 大家伙', cd: 90, a: (e) => ANIMAL(e) && has(e, 'timid'), b: (e) => ANIMAL(e) && e.c.size > 2,
    run: (a, b, w) => { a.s.scared = 0.6; a.tx = a.x + (a.x > b.x ? 220 : -220); w.ev('soc.timid', [a, b], `${nm(a)}看见${nm(b)}，躲到一边去了`, { emoji: '🙈' }) } },
  { id: 'soc.sleep_together', name: '挨着睡', hint: '睡着的 ＋ 睡着的', cd: 300, a: (e) => isAnimal(e) && e.s.asleep, b: (e) => isAnimal(e) && e.s.asleep,
    run: (a, b, w) => { a.friends[b.id] = (a.friends[b.id] || 0) + 1; w.ev('soc.sleep', [a, b], `${nm(a)}和${nm(b)}挨在一起睡着了`, { emoji: '💤' }) } },

  // ---------- v5 有人味・有活热梗彩蛋 ----------
  { id: 'fun.coffee_grind', name: '美式续命', hint: '咖啡 ＋ 月亮/闹钟/工作/累了', cd: 120,
    a: T('coffee', 'awake'), b: (e) => any(e, 'moon', 'clock', 'keyboard', 'exam', 'tired') || e.s.asleep,
    run: (a, b, w) => {
      b.s.asleep = false; b.s.glow = 0.8; b.vx = (w.rnd() < 0.5 ? 1 : -1) * 140
      b.bubble = { text: ['美式续命中…', '早睡？明天一定', '精神状态美丽'][Math.floor(w.rnd() * 3)], t: 2.6 }
      w.emit('spark', a.x, a.y - a.r, 0, -90, 1.2, a)
      w.ev('fun.coffee_grind', [a, b], `${nm(b)}灌下一口${nm(a)}，眼睛瞬间瞪得像铜铃：早睡明天一定`, { from: a, emoji: '☕' })
    } },
  { id: 'fun.cat_box', name: '长在箱子上', hint: '猫 ＋ 纸箱/键盘/书', cd: 120,
    a: T('cat'), b: T('cat_trap', 'box', 'keyboard', 'book'),
    run: (a, b, w) => {
      a.tx = b.x; a.wanderT = 10; a.s.mood = 1
      const isKb = has(b, 'keyboard')
      a.bubble = { text: isKb ? 'asdfghjkl' : '长在箱子上了', t: 2.6 }
      if (isKb) w.emit('sound', b.x, b.y - b.r, 0, 0, 1.1, a, undefined, { r: 0, hits: new Set() })
      w.ev('fun.cat_box', [a, b], isKb ? `${nm(a)}一屁股踩上${nm(b)}，帮主人敲出一串 asdfghj` : `${nm(a)}精准钻进${nm(b)}，宣布今天哪儿也不去了`, { from: a, emoji: '📦' })
    } },
  { id: 'fun.dog_propeller', name: '显眼包起飞', hint: '狗 ＋ 球/骨头/玩具', cd: 130,
    a: T('dog'), b: T('ball', 'bone', 'dog_toy', 'toy'),
    run: (a, b, w) => {
      a.flyT = 3.5; a.ty = Math.max(120, a.y - 120); a.s.mood = 1
      a.bubble = { text: '显眼包起飞！', t: 2.4 }
      w.emit('wind', a.x, a.y, 0, 80, 1, a)
      w.ev('fun.dog_propeller', [a, b], `${nm(a)}看见${nm(b)}太激动，尾巴摇成螺旋桨原地起飞了两秒`, { from: a, emoji: '🐶' })
    } },
  { id: 'fun.milktea_heal', name: '奶茶散乌云', hint: '奶茶/甜点 ＋ 难过/委屈/焦虑', cd: 100,
    a: T('milktea', 'cake', 'icecream', 'sweet'), b: (e) => e.sadCloud || e.s.mood < -0.2 || any(e, 'sad', 'wronged', 'anxious'),
    run: (a, b, w) => {
      b.sadCloud = false; b.s.mood = 1; b.s.scared = 0
      b.bubble = { text: '热量归风快乐归我', t: 2.6 }
      for (let i = 0; i < 6; i++) w.emit('heart', b.x + (w.rnd() - 0.5) * 40, b.y - b.r, 0, -28, 3.5, a)
      w.ev('fun.milktea_heal', [a, b], `没有什么是一杯${nm(a)}解决不了的，${nm(b)}头顶的乌云一秒散光`, { from: a, emoji: '🧋' })
    } },
  { id: 'fun.koi_fortune', name: '接住好运', hint: '锦鲤/金币 ＋ 星星/谁', cd: 140,
    a: T('lucky', 'koi', 'coin'), b: (e) => AWAKE(e) || has(e, 'star') || has(e, 'wish'),
    run: (a, b, w) => {
      b.s.glow = 1; b.s.mood = 1
      b.bubble = { text: ['水逆退散！', '接好运！', '暴富起飞'][Math.floor(w.rnd() * 3)], t: 2.5 }
      for (let i = 0; i < 14; i++) w.emit(i % 2 ? 'confetti' : 'magic', b.x, b.y - b.r, (w.rnd() - 0.5) * 160, -80 - w.rnd() * 100, 3, a)
      w.ev('fun.koi_fortune', [a, b], `${nm(a)}绕着${nm(b)}转了一圈，撒下满屏金粉：接好运，水逆退散！`, { from: a, emoji: '🧧' })
    } },
  { id: 'fun.panda_chill', name: '松弛感拉满', hint: '熊猫/咸鱼 ＋ 沙发/被子/竹子', cd: 150,
    a: T('panda', 'saltedfish', 'lazy'), b: T('sofa', 'quilt', 'bamboo', 'pillow'),
    run: (a, b, w) => {
      a.s.mood = 1; a.tx = b.x; a.wanderT = 12
      a.bubble = { text: ['松弛感拉满', '躺平也是门手艺', '宜摸鱼忌内耗'][Math.floor(w.rnd() * 3)], t: 2.6 }
      w.ev('fun.panda_chill', [a, b], `${nm(a)}往${nm(b)}上一摊，松弛感拉满，把路过的都看羡慕了`, { from: a, emoji: '🛋️' })
    } },
  { id: 'fun.rain_moyu', name: '听雨摸鱼', hint: '被子/沙发/咖啡 ＋ 下雨天', cd: 160,
    a: T('quilt', 'sofa', 'coffee', 'saltedfish'), b: (e, w) => AWAKE(e) && w.raining,
    run: (a, b, w) => {
      b.s.mood = Math.min(1, b.s.mood + 0.5)
      b.bubble = { text: '天青色等烟雨我在摸鱼', t: 2.8 }
      w.ev('fun.rain_moyu', [a, b], `外面滴滴答答下着雨，${nm(b)}守着${nm(a)}理直气壮地摸起了鱼`, { from: a, emoji: '🌧️' })
    } },
  { id: 'fun.plane_elope', name: '说走就走', hint: '纸飞机 ＋ 小动物', cd: 160,
    a: T('plane'), b: (e) => ANIMAL(e) && e.c.size <= 1.6 && !e.ride,
    run: (a, b, w) => {
      b.ride = a.id; b.rideT = 14; a.flyT = 14; a.ty = 130; a.tx = Math.max(120, Math.min(2280, a.x + (w.rnd() < 0.5 ? 520 : -520)))
      b.bubble = { text: '说走就走！', t: 2.4 }
      w.ev('fun.plane_elope', [a, b], `${nm(a)}一把捞起${nm(b)}冲上天，来了一场说走就走的逃班旅行`, { from: a, emoji: '✈️' })
    } },
  { id: 'fun.feast_party', name: '夜宵干饭局', hint: '火锅/烧烤 ＋ 谁', cd: 130,
    a: T('feast', 'hotpot', 'bbq'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.mood = 1; b.s.frozen = 0; b.bubble = { text: '真香！', t: 2.2 }
      for (const nb of w.near(a.x, a.y, 260)) if (isAnimal(nb) && nb !== b && !nb.seek) nb.seek = { id: a.id, why: 'food', t: 10 }
      w.emit('steam', a.x, a.y - a.r, 0, -45, 4, a)
      w.ev('fun.feast_party', [a, b], `${nm(a)}咕嘟冒泡香气四溢，${nm(b)}招呼左右邻居全来组局干饭`, { from: a, emoji: '🍲' })
    } },
  { id: 'fun.bestie_tietie', name: '电子布洛芬', hint: '好朋友重逢', cd: 160,
    a: (e) => ANIMAL(e), b: (e) => ANIMAL(e),
    run: (a, b, w) => {
      if ((a.friends[b.id] || 0) < 3) return false
      a.s.mood = 1; b.s.mood = 1; a.sadCloud = false; b.sadCloud = false
      a.bubble = { text: '双向奔赴！', t: 2.2 }; b.bubble = { text: '贴贴～', t: 2.2 }
      for (let i = 0; i < 6; i++) w.emit('heart', (a.x + b.x) / 2 + (w.rnd() - 0.5) * 30, a.y - a.r, 0, -32, 3.5, a)
      w.ev('fun.bestie_tietie', [a, b], `好朋友${nm(a)}和${nm(b)}贴在一块儿，成了今日份电子布洛芬`, { emoji: '💞' })
    } },

  // ===== 新词库专属温柔互动规则（25 条）=====
  { id: 'new.capy_zen', name: '佛系顶果', hint: '卡皮巴拉 ＋ 水果', cd: 130,
    a: T('capybara'), b: T('fruit', 'fruit2', 'apple'),
    run: (a, b, w) => {
      a.s.mood = 1; a.s.scared = 0; a.bubble = { text: '情绪稳如老豚', t: 2.6 }
      w.emit('heart', a.x, a.y - a.r, 0, -28, 3, a)
      w.ev('new.capy_zen', [a, b], `${nm(a)}淡定地把${nm(b)}顶在脑袋上，情绪稳定得像尊佛`, { from: a, emoji: '🍊' })
    } },
  { id: 'new.capy_calm', name: '水豚镇定场', hint: '卡皮巴拉 ＋ 紧张/难过的小动物', cd: 140,
    a: T('capybara'), b: (e) => ANIMAL(e) && (e.s.mood < 0 || e.s.scared > 0),
    run: (a, b, w) => {
      b.s.mood = Math.min(1, b.s.mood + 0.7); b.s.scared = 0; b.sadCloud = false
      b.bubble = { text: '被豚豚治愈了', t: 2.4 }
      w.ev('new.capy_calm', [a, b], `${nm(b)}挨着${nm(a)}发了会儿呆，心里的褶皱慢慢抚平了`, { from: a, emoji: '🌿' })
    } },
  { id: 'new.otter_hold', name: '牵手防飘走', hint: '海獭 ＋ 动物/朋友', cd: 150,
    a: T('otter'), b: (e) => ANIMAL(e) && e.id !== 0,
    run: (a, b, w) => {
      a.friends[b.id] = (a.friends[b.id] || 0) + 2; a.s.mood = 1; b.s.mood = 1
      a.bubble = { text: '拉住手别飘散', t: 2.4 }
      w.emit('heart', (a.x + b.x) / 2, a.y - a.r, 0, -26, 3, a)
      w.ev('new.otter_hold', [a, b], `${nm(a)}轻轻牵住了${nm(b)}的小手，生怕睡着后各自飘走`, { from: a, emoji: '🦦' })
    } },
  { id: 'new.redpanda_handsup', name: '举手装凶', hint: '小熊猫 ＋ 谁', cd: 150,
    a: T('redpanda'), b: ANIMAL,
    run: (a, b, w) => {
      a.vy = -120; b.s.mood = 1; a.bubble = { text: '我很凶的！（并不）', t: 2.4 }
      w.ev('new.redpanda_handsup', [a, b], `${nm(a)}高高举起两只前爪吓唬${nm(b)}，结果把对方萌笑了`, { from: a, emoji: '🐾' })
    } },
  { id: 'new.sakura_tea', name: '樱花落盏', hint: '樱花 ＋ 抹茶/茶/咖啡', cd: 140,
    a: T('sakura'), b: T('matcha', 'tea', 'coffee', 'drink'),
    run: (a, b, w) => {
      w.emit('petal', b.x, b.y - b.r, 0, -24, 3.5, a)
      w.emit('scent', b.x, b.y - b.r, 0, -32, 3, b)
      w.ev('new.sakura_tea', [a, b], `一片${nm(a)}轻轻飘进了${nm(b)}里，整杯都染上了春天的香气`, { from: a, emoji: '🌸' })
    } },
  { id: 'new.osmanthus_boat', name: '桂落轻舟', hint: '桂花 ＋ 小船', cd: 140,
    a: T('osmanthus'), b: T('boat'),
    run: (a, b, w) => {
      w.emit('petal', b.x, b.y - b.r, 0, -20, 3, a)
      w.emit('scent', b.x, b.y - b.r, 0, -30, 3.5, a)
      w.ev('new.osmanthus_boat', [a, b], `${nm(a)}簌簌落满${nm(b)}的船篷，载了一船甜香`, { from: a, emoji: '🌼' })
    } },
  { id: 'new.ginkgo_walk', name: '踏秋银杏', hint: '银杏/红叶 ＋ 动物', cd: 140,
    a: T('ginkgo'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.mood = Math.min(1, b.s.mood + 0.5); w.emit('petal', b.x, b.y - b.r, 0, -24, 3, a)
      w.ev('new.ginkgo_walk', [a, b], `${nm(b)}踩过金黄的${nm(a)}，发出沙沙的秋日脆响`, { from: a, emoji: '🍂' })
    } },
  { id: 'new.vinyl_rain', name: '黑胶听雨', hint: '黑胶/乐器 ＋ 雨/云', cd: 150,
    a: T('vinyl', 'music'), b: T('rain', 'cloud', 'sunset'),
    run: (a, b, w) => {
      w.emit('sound', a.x, a.y - a.r, 0, -36, 3.5, a)
      w.ev('new.vinyl_rain', [a, b], `${nm(a)}缓缓转出温暖的沙沙声，和${nm(b)}合奏成一曲深夜白噪`, { from: a, emoji: '🎵' })
    } },
  { id: 'new.vinyl_dance', name: '随乐起舞', hint: '黑胶/乐器 ＋ 动物', cd: 130,
    a: T('vinyl'), b: ANIMAL,
    run: (a, b, w) => {
      b.vy = -130; b.s.mood = 1; b.bubble = { text: '♪ 摇摆～', t: 2.2 }
      w.emit('sound', a.x, a.y - a.r, 0, -34, 3, a)
      w.ev('new.vinyl_dance', [a, b], `${nm(a)}唱起轻快老歌，${nm(b)}忍不住跟着节拍蹦跶起来`, { from: a, emoji: '🎶' })
    } },
  { id: 'new.hourglass_slow', name: '慢下时光', hint: '沙漏/许愿瓶 ＋ 谁', cd: 160,
    a: T('hourglass'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.mood = Math.min(1, b.s.mood + 0.45); b.s.scared = 0
      w.emit('magic', a.x, a.y - a.r, 0, -30, 3, a)
      w.ev('new.hourglass_slow', [a, b], `${nm(b)}盯着${nm(a)}发了会儿呆，时间好像温柔地慢了半拍`, { from: a, emoji: '⏳' })
    } },
  { id: 'new.tent_fire', name: '露营围炉', hint: '帐篷/露营 ＋ 火焰/灯笼/蜡烛', cd: 140,
    a: T('tent'), b: T('flame', 'lantern', 'candle', 'sparkler'),
    run: (a, b, w) => {
      b.s.lit = true; w.emit('heat', a.x, a.y - a.r, 0, -30, 3, b)
      w.emit('spark', b.x, b.y - b.r, 0, -40, 3, b)
      w.ev('new.tent_fire', [a, b], `${nm(a)}旁燃起了${nm(b)}，纸庭瞬间有了山野露营的暖意`, { from: b, emoji: '⛺' })
    } },
  { id: 'new.tent_rest', name: '钻进帐篷', hint: '帐篷/凉亭 ＋ 累了或淋湿的小动物', cd: 130,
    a: T('tent', 'pavilion'), b: (e) => ANIMAL(e) && (e.s.wet > 0.2 || e.s.mood < 0.2),
    run: (a, b, w) => {
      b.s.wet = Math.max(0, b.s.wet - 0.5); b.s.mood = Math.min(1, b.s.mood + 0.5); b.bubble = { text: '好安心', t: 2.2 }
      w.ev('new.tent_rest', [a, b], `${nm(b)}钻进${nm(a)}里歇脚避雨，一下子暖和过来`, { from: a, emoji: '🏕️' })
    } },
  { id: 'new.sparkler_night', name: '夏夜仙女棒', hint: '仙女棒 ＋ 动物/星星', cd: 130,
    a: T('sparkler'), b: (e) => ANIMAL(e) || has(e, 'star'),
    run: (a, b, w) => {
      a.s.glow = 1; b.s.mood = 1
      for (let i = 0; i < 5; i++) w.emit('spark', a.x + (w.rnd() - 0.5) * 24, a.y - a.r, (w.rnd() - 0.5) * 30, -50, 3, a)
      w.ev('new.sparkler_night', [a, b], `${nm(a)}噗嗤绽开金色星火，把${nm(b)}的眼睛照得亮晶晶`, { from: a, emoji: '✨' })
    } },
  { id: 'new.dessert_share', name: '下午茶甜点', hint: '甜品/草莓 ＋ 动物', cd: 120,
    a: T('dessert', 'fruit2'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.mood = 1; b.s.full = 1; b.bubble = { text: '甜到心里了！', t: 2.2 }
      w.emit('heart', b.x, b.y - b.r, 0, -28, 3, b)
      w.ev('new.dessert_share', [a, b], `${nm(b)}尝了一口${nm(a)}，幸福得原地转了半圈`, { from: a, emoji: '🍰' })
    } },
  { id: 'new.snack_warm', name: '街头热气', hint: '热食小吃 ＋ 冬天或怕冷的小动物', cd: 130,
    a: T('snack'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.frozen = 0; b.s.mood = Math.min(1, b.s.mood + 0.6); b.bubble = { text: '热乎乎的真好', t: 2.2 }
      w.emit('steam', a.x, a.y - a.r, 0, -40, 3, a)
      w.ev('new.snack_warm', [a, b], `${nm(b)}捧着冒热气的${nm(a)}，寒气一下子全散了`, { from: a, emoji: '🍠' })
    } },
  { id: 'new.matcha_cozy', name: '茶香慢饮', hint: '抹茶/热饮 ＋ 书/手账/动物', cd: 140,
    a: T('matcha'), b: (e) => has(e, 'book') || has(e, 'poststamp') || ANIMAL(e),
    run: (a, b, w) => {
      b.s.mood = Math.min(1, b.s.mood + 0.45); w.emit('steam', a.x, a.y - a.r, 0, -34, 3, a)
      w.ev('new.matcha_cozy', [a, b], `${nm(a)}氤氲着暖雾，陪着${nm(b)}度过一段不慌不忙的午后`, { from: a, emoji: '🍵' })
    } },
  { id: 'new.poststamp_send', name: '贴票寄意', hint: '邮票/火漆/手账 ＋ 信封/纸鹤', cd: 150,
    a: T('poststamp'), b: T('envelope', 'crane', 'plane'),
    run: (a, b, w) => {
      w.emit('heart', b.x, b.y - b.r, 0, -32, 3, a)
      w.ev('new.poststamp_send', [a, b], `${nm(a)}端正落在了${nm(b)}角上，添了一份郑重的书信仪式感`, { from: a, emoji: '📮' })
    } },
  { id: 'new.unicorn_bless', name: '瑞兽赐福', hint: '独角兽/麒麟 ＋ 任何生灵', cd: 160,
    a: T('unicorn'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.tint = 1; b.s.mood = 1; b.s.glow = 0.8
      w.emit('magic', b.x, b.y - b.r, 0, -40, 3.5, a)
      w.ev('new.unicorn_bless', [a, b], `${nm(a)}轻点额角，给${nm(b)}披上了一层彩虹星辉`, { from: a, emoji: '🦄' })
    } },
  { id: 'new.totoro_umbrella', name: '精灵撑伞', hint: '森林精灵/龙猫伞 ＋ 雨天或小动物', cd: 150,
    a: T('totoro'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.wet = 0; b.s.scared = 0; b.s.mood = 1; b.bubble = { text: '一起等公交吧', t: 2.4 }
      w.ev('new.totoro_umbrella', [a, b], `${nm(a)}替${nm(b)}遮住了头顶的风雨，像电影里的温柔一幕`, { from: a, emoji: '☂️' })
    } },
  { id: 'new.sunset_glow', name: '晚霞染纸', hint: '晚霞/朝霞 ＋ 纸庭折物', cd: 160,
    a: T('sunset'), b: (e) => !e.scenery && !has(e, 'sunset'),
    run: (a, b, w) => {
      b.s.glow = Math.max(b.s.glow, 0.55); b.s.mood = Math.min(1, b.s.mood + 0.35)
      w.emit('light', b.x, b.y - b.r, 0, -24, 3, a)
      w.ev('new.sunset_glow', [a, b], `${nm(a)}洒下橘粉色余晖，把${nm(b)}的纸边镶了一层金`, { from: a, emoji: '🌅' })
    } },
  { id: 'new.milkyway_wish', name: '星河许愿', hint: '银河/流星 ＋ 动物/纸鹤', cd: 150,
    a: T('milkyway'), b: (e) => ANIMAL(e) || has(e, 'crane'),
    run: (a, b, w) => {
      b.s.mood = 1; b.s.glow = 0.7; b.bubble = { text: '许个愿！', t: 2.2 }
      w.emit('magic', a.x, a.y - a.r, 0, -35, 3.5, a)
      w.ev('new.milkyway_wish', [a, b], `${nm(b)}抬头望见璀璨的${nm(a)}，悄悄许下一个关于重逢的愿望`, { from: a, emoji: '🌌' })
    } },
  { id: 'new.wishword_bloom', name: '良言生花', hint: '温柔祝福词 ＋ 动物/花', cd: 130,
    a: T('wishword'), b: (e) => ANIMAL(e) || has(e, 'flower'),
    run: (a, b, w) => {
      b.s.mood = 1; b.sadCloud = false
      for (let i = 0; i < 4; i++) w.emit('heart', b.x + (w.rnd() - 0.5) * 20, b.y - b.r, 0, -32, 3, a)
      w.ev('new.wishword_bloom', [a, b], `一句「${nm(a)}」落在${nm(b)}心上，开出了一簇暖融融的小花`, { from: a, emoji: '💌' })
    } },
  { id: 'new.swan_pair', name: '比翼浮水', hint: '天鹅/火烈鸟 ＋ 荷花/水生', cd: 150,
    a: T('swan', 'flamingo'), b: T('lotus', 'fish', 'goldfish', 'boat'),
    run: (a, b, w) => {
      a.s.mood = 1; w.emit('heart', a.x, a.y - a.r, 0, -26, 3, a)
      w.ev('new.swan_pair', [a, b], `${nm(a)}优雅地掠过${nm(b)}，在水面划开一圈温柔涟漪`, { from: a, emoji: '🦢' })
    } },
  { id: 'new.hedgehog_ball', name: '害羞团球', hint: '刺猬/仓鼠 ＋ 动物', cd: 140,
    a: T('hedgehog', 'hamster'), b: ANIMAL,
    run: (a, b, w) => {
      a.bubble = { text: '先团成一团再说', t: 2.2 }; b.s.mood = Math.min(1, b.s.mood + 0.4)
      w.ev('new.hedgehog_ball', [a, b], `${nm(a)}不好意思地团成一个小毛球，${nm(b)}轻轻拍了拍它`, { from: a, emoji: '🦔' })
    } },
  { id: 'new.scarf_wrap', name: '添衣保暖', hint: '毛衣/大衣/手套 ＋ 动物', cd: 140,
    a: T('scarf2'), b: ANIMAL,
    run: (a, b, w) => {
      b.s.frozen = 0; b.s.mood = Math.min(1, b.s.mood + 0.5); b.bubble = { text: '暖和多了！', t: 2.2 }
      w.ev('new.scarf_wrap', [a, b], `${nm(b)}裹上了软绵绵的${nm(a)}，风再大也不怕冷了`, { from: a, emoji: '🧣' })
    } },

  ...ECO_RULES,
  ...EXTRA_RULES,

  { id: 'soc.curious', name: '打量', hint: '动物 ＋ 任何东西', cd: 200, a: ANIMAL, b: (e) => !isAnimal(e) && !e.scenery && !has(e, 'cloud'),
    run: (a, b, w) => { a.bubble = { text: '？', t: 1.5 }; w.ev('greet', [a, b], `${nm(a)}围着${nm(b)}嗅了嗅`, {}) } },
  { id: 'soc.greet', name: '打招呼', hint: '谁 ＋ 谁', cd: 300, a: ANIMAL, b: ANIMAL,
    run: (a, b, w) => { a.friends[b.id] = (a.friends[b.id] || 0) + 1; w.ev('greet', [a, b], `${nm(a)}和${nm(b)}打了个招呼`, {}) } },
]

/** 元素类反应（粒子/光环），给图鉴用 */
export const ELEMENT_RULES: Record<string, { name: string; hint: string }> = {
  'nudge.miss': { name: '想你了', hint: '轻语 · 想你了' }, 'nudge.morning': { name: '早安', hint: '轻语 · 早安' }, 'nudge.night': { name: '晚安', hint: '轻语 · 晚安' },
  'nudge.hug': { name: '抱抱', hint: '轻语 · 抱抱' }, 'nudge.pat': { name: '摸摸头', hint: '轻语 · 摸摸头' }, 'nudge.cheer': { name: '加油', hint: '轻语 · 加油' },
  'weather.peer': { name: 'TA 的天气', hint: '对方设了今天的心情天气' }, 'fest.day': { name: '纪念日的烟火', hint: '见面日 / 纪念日' },
  'soc.forgive': { name: '原谅', hint: '收下道歉的花' }, 'nudge.star': { name: '落进纸庭的星星', hint: '叠一颗星星' },
  'rain.wet': { name: '淋湿', hint: '雨 ＋ 纸生灵' }, 'rain.douse': { name: '浇灭', hint: '雨 ＋ 火' }, 'rain.douse_note': { name: '雨中小火', hint: '雨 ＋ 火做的纸笺' },
  'rain.candle': { name: '雨灭烛', hint: '雨 ＋ 蜡烛' }, 'rain.umbrella': { name: '撑开伞', hint: '雨 ＋ 伞' }, 'rain.bloom': { name: '喝饱雨', hint: '雨 ＋ 花草树' },
  'rain.ash': { name: '灰里发芽', hint: '雨 ＋ 灰烬' }, 'rain.melt': { name: '淋化了', hint: '雨 ＋ 糖' }, 'rain.soggy': { name: '泡软', hint: '雨 ＋ 面包/蛋糕' },
  'rain.short': { name: '短路', hint: '雨 ＋ 带电的' }, 'rain.happy': { name: '雨中欢唱', hint: '雨 ＋ 青蛙/蜗牛' }, 'rain.cat': { name: '炸毛', hint: '雨 ＋ 猫' },
  'rain.stop': { name: '雨停', hint: '云下完了雨' }, 'rain.puddle': { name: '积水', hint: '雨下久了' }, 'shelter': { name: '躲雨', hint: '淋湿的 → 伞/树/房子' },
  'shelter.leave': { name: '雨后出门', hint: '雨停了' }, 'grow.sprout': { name: '发芽', hint: '种子 ＋ 水' }, 'grow.flower': { name: '开花', hint: '嫩芽 ＋ 水' },
  'snow.cover': { name: '落满雪', hint: '雪 ＋ 谁' }, 'snow.pile': { name: '积雪', hint: '雪下久了' }, 'snow.happy': { name: '雪中打滚', hint: '雪 ＋ 企鹅' }, 'snow.fire': { name: '雪灭火', hint: '雪 ＋ 火' },
  'sound.wake': { name: '吵醒', hint: '声音 ＋ 睡着的' }, 'sound.grumpy': { name: '起床气', hint: '声音 ＋ 熊' }, 'sound.cry': { name: '哭鼻子', hint: '声音 ＋ 宝宝' },
  'sound.thunder': { name: '怕打雷', hint: '雷 ＋ 小狗' }, 'sound.scare': { name: '吓跑', hint: '声音 ＋ 胆小的' }, 'sound.birds': { name: '惊鸟', hint: '声音 ＋ 鸟' },
  'sound.dance': { name: '跟着唱', hint: '音乐 ＋ 爱玩的' }, 'sound.bark': { name: '回应', hint: '声音 ＋ 狗' }, 'sound.echo': { name: '回声', hint: '声音 ＋ 贝壳' },
  'scent.lure': { name: '循香而来', hint: '香味 ＋ 馋的' }, 'heart.comfort': { name: '乌云散了', hint: '爱心 ＋ 难过的' }, 'heart.rainbow': { name: '心里的彩虹', hint: '爱心 ＋ 难过的（运气好）' },
  'heart.warm': { name: '被爱心碰到', hint: '爱心 ＋ 谁' }, 'spark.firework': { name: '烟花', hint: '火星 ＋ 烟花' }, 'spark.light': { name: '点灯', hint: '火星 ＋ 灯/蜡烛' },
  'spark.charge': { name: '带电', hint: '火星 ＋ 金属' }, 'spark.rocket': { name: '点火升空', hint: '火星 ＋ 火箭' }, 'spark.ignite': { name: '点着了', hint: '火星 ＋ 草（温和模式关闭）' },
  'spark.jump': { name: '吓一跳', hint: '火星 ＋ 动物' }, 'pop': { name: '破了', hint: '火星/刺 ＋ 气球' }, 'magic.fly': { name: '飘起来', hint: '魔法 ＋ 谁' },
  'magic.rainbow': { name: '彩虹色', hint: '魔法 ＋ 谁' }, 'magic.glow': { name: '发光', hint: '魔法 ＋ 谁' }, 'magic.grow': { name: '一夜长大', hint: '魔法 ＋ 种子/花' },
  'magic.morph': { name: '变身', hint: '魔法 ＋ 物件' }, 'magic.happy': { name: '星星粉', hint: '魔法 ＋ 谁' }, 'heat.dry': { name: '烘干', hint: '热 ＋ 湿的' },
  'heat.thaw': { name: '解冻', hint: '热 ＋ 冻住的' }, 'heat.melt_ice': { name: '冰化了', hint: '热 ＋ 冰' }, 'heat.snowman': { name: '雪人化了', hint: '热 ＋ 雪人' },
  'heat.melt_snow': { name: '雪化成水', hint: '热 ＋ 雪堆' }, 'heat.melt_sweet': { name: '化掉', hint: '热 ＋ 冰淇淋/巧克力' }, 'heat.hatch': { name: '孵化', hint: '热 ＋ 蛋' },
  'heat.light': { name: '点亮', hint: '热 ＋ 灯' }, 'heat.penguin': { name: '热坏了', hint: '热 ＋ 企鹅' }, 'fire.spread': { name: '火势蔓延', hint: '火 ＋ 木头（温和模式关闭）' },
  'fire.flee': { name: '被烤跑', hint: '火 ＋ 动物' }, 'fire.ash': { name: '烧成灰', hint: '着火的东西烧完了' }, 'cold.freeze_puddle': { name: '结冰', hint: '冷 ＋ 水洼' },
  'cold.freeze': { name: '冻住', hint: '冷 ＋ 湿透的' }, 'cold.frost_flower': { name: '霜花', hint: '冷 ＋ 花' }, 'cold.happy': { name: '好凉快', hint: '冷 ＋ 企鹅' },
  'cold.fire': { name: '寒气灭火', hint: '冷 ＋ 火' }, 'light.attract': { name: '趋光', hint: '光 ＋ 飞蛾/萤火虫' }, 'light.calm': { name: '不怕黑', hint: '光 ＋ 胆小的' },
  'wind.lift': { name: '乘风而起', hint: '风 ＋ 风筝/纸飞机' }, 'wind.candle': { name: '风灭烛', hint: '风 ＋ 蜡烛' }, 'wind.chime': { name: '风铃响', hint: '风 ＋ 风铃' },
  'wind.windmill': { name: '风车转', hint: '风 ＋ 风车' }, 'wind.dance': { name: '柳枝摇', hint: '风 ＋ 柳树' }, 'wind.sail': { name: '扬帆', hint: '风 ＋ 船' },
  'wind.dandelion': { name: '吹散蒲公英', hint: '风 ＋ 蒲公英' }, 'seed.land': { name: '落地生根', hint: '飘落的种子' }, 'vapor.cloud': { name: '水汽成云', hint: '太阳 ＋ 池塘' },
  'steam.cloud': { name: '云越来越沉', hint: '水汽 ＋ 云' }, 'sun.dry': { name: '晒干', hint: '太阳 ＋ 湿的' }, 'sun.rainbow': { name: '雨后彩虹', hint: '雨 ＋ 太阳' },
  'tree.drop': { name: '掉果子', hint: '果树' }, 'bonk': { name: '砸脑袋', hint: '掉下来的东西 ＋ 谁' }, 'splash': { name: '落水', hint: '谁 ＋ 池塘' },
  'splash.sink': { name: '沉底', hint: '东西 ＋ 池塘' }, 'fish.flop': { name: '离水之鱼', hint: '鱼 ＋ 岸上' }, 'ice.slide': { name: '滑冰', hint: '谁 ＋ 结冰的池塘' },
  'spit': { name: '吐出来', hint: '被吞下的过一阵会出来' }, 'spray': { name: '喷水', hint: '大象/鲸鱼' }, 'ride.off': { name: '跳下来', hint: '骑乘结束' },
  'bolt.light': { name: '雷电点灯', hint: '雷 ＋ 灯' }, 'bolt.charge': { name: '雷击带电', hint: '雷 ＋ 金属' }, 'bolt.fire': { name: '雷火', hint: '雷 ＋ 树（温和模式关闭）' },
  'bolt.tree': { name: '雷落树梢', hint: '雷 ＋ 高处' }, 'bolt.near': { name: '炸毛', hint: '雷 ＋ 动物' }, 'bolt.ground': { name: '落雷', hint: '雷' },
  'scene.change': { name: '换境', hint: '切换纸庭场景' }, 'poke.fun': { name: '戳一戳', hint: '连戳三下小生灵' },
  'lantern.relay': { name: '一灯传百', hint: '秋灯夜市 · 暖灯接力点亮' }, 'cloud.meteor': { name: '云台流星', hint: '山巅云台 · 夜空流星' },
  'onsen.soak': { name: '泡温泉', hint: '霜雪温泉 · 入汤暖身' }, 'sea.tide_gift': { name: '退潮拾贝', hint: '潮汐纸海 · 退潮赠礼' },
  'arc.light': { name: '电流跳传', hint: '电流沿湿物跳传点灯' }, 'sound.shake': { name: '共振摇树', hint: '声波共振震落果子' },
  'sky.pierce_cloud': { name: '天灯破云', hint: '孔明灯升空破云降雨' },
  'slow.land': { name: '飞鸽落庭', hint: '慢递邮戳到点准时解封' },
}

export const ruleName = (id: string) => RULES.find(r => r.id === id)?.name ?? ELEMENT_RULES[id]?.name ?? ({ greet: '相遇', 'soc.friends': '成为朋友', 'eco.taste': '舔一口', 'eco.chase': '追逐', 'eco.swallow': '吞下', 'eco.honey': '酿蜜', 'eco.fruit': '结果', 'eco.food_coma': '吃饱就睡', 'eco.fetch': '顶球', 'eco.ball_play': '玩球', 'eco.ball_bump': '弹开', 'eco.squirrel_tree': '忘了埋哪', 'mix.cloud_meet': '云云相依', 'eco.prick': '差点扎破', 'eco.shiny_look': '看亮东西', 'eco.magpie': '叼走', 'obj.birthday': '生日歌', 'obj.wish_gift': '天降礼物', 'obj.warmup': '暖和', 'obj.sleep': '睡着', 'obj.read': '读书', 'obj.toast': '烤香', 'obj.photo': '拍照', 'sky.eclipse': '日食', 'sky.star_water': '星落水', 'sky.zap_metal': '导电', 'sky.zap': '闪电', 'sky.shock': '触电', 'myth.whale': '鲸歌', 'soc.perch': '落背', 'soc.share': '共伞', 'soc.sleep': '挨着睡', 'eco.trample': '踩歪了', 'eco.crown': '戴花', 'eco.banana': '扔香蕉皮', 'eco.slip': '滑倒', 'eco.frog_fly': '捕虫', 'eco.tadpole': '变青蛙', 'eco.shell': '缩壳', 'eco.hedgehog': '背果子', 'eco.panda': '啃竹子', 'eco.web': '织网', 'eco.perch': '落脚', 'eco.scarecrow': '吓鸟', 'eco.cat_fish': '盯鱼', 'eco.bone': '叼骨头', 'eco.ant_line': '蚂蚁搬家', 'mix.lotus': '荷叶接雨', 'mud.pig': '泥坑打滚', 'mix.mud': '和泥', 'obj.moth': '扑火', 'obj.letter': '送信', 'obj.balloon_lift': '被拎起', 'obj.fan': '风扇吹', 'obj.fridge': '冻硬', 'obj.car': '搭车', 'obj.rocket': '坐火箭', 'obj.bottle': '漂流瓶', 'obj.scarf': '围围巾', 'obj.mirror': '照镜子', 'obj.magnet': '吸住', 'obj.coffee': '提神', 'obj.clock': '闹钟', 'obj.chime': '碰响', 'obj.music': '奏乐', 'obj.kettle': '冒热气', 'obj.gift': '拆礼物', 'obj.wish': '许愿', 'obj.boat': '坐船', 'sky.wolf_moon': '对月嚎', 'sky.sunflower': '追太阳', 'sky.rainbow_walk': '染彩虹', 'sky.fog': '迷雾', 'sky.dew': '晨露', 'sky.wind_cloud': '风吹云', 'myth.phoenix': '浴火', 'myth.dragon': '吐火', 'myth.unicorn': '独角兽', 'myth.crane_pair': '比翼', 'soc.love': '心心相印', 'soc.comfort': '安慰', 'soc.ride': '骑背', 'soc.play': '玩耍', 'soc.same': '同类', 'soc.timid': '躲开', 'soc.rested': '睡饱醒来', 'mix.steam': '水火相遇', 'mix.cloud_merge': '云合', 'mix.rainbow_star': '彩虹落星', 'mix.snowman': '堆雪人', 'mix.snowball': '滚雪球', 'mix.ice_slide': '冰面打滑', 'mix.ash_seed': '灰里发芽', 'heat.melt_sweet': '化掉' } as Record<string, string>)[id] ?? id
