import { compose, suggestFromNote, describe } from '../src/engine/compose'
import { World, Ent } from '../src/engine/world'
import { RULES, ELEMENT_RULES } from '../src/engine/rules'
import { LEX } from '../src/engine/lexicon'

const words = ['小狗', '被雨淋湿的小狗', '会飞的生气小鲸鱼', '月亮船', '彩虹糖', '雪狐', '火龙果', '冰淇淋', '火凤凰', '大象', '小小的乌云', '会唱歌的石头', '金色的蜗牛', '鑫', '咕噜咕噜', '透明的猫', '梨花', '蘑菇屋', '机械蝴蝶', '晚安']
for (const w of words) { const c = compose(w); console.log(w.padEnd(10), '→', c.body.padEnd(9), c.move.padEnd(6), describe(c).join('、'), '|', c.origin) }
console.log('\n--- 纸笺推荐')
for (const t of ['今天下大雨没带伞，想你', '路上看见一只被雨淋湿的小狗，好可怜', '我好难过', '晚安，做个好梦', '明天一起去看樱花吧！给你带蛋糕']) console.log(t, '=>', suggestFromNote(t).map(s => s.phrase + '(' + s.reason + ')').join(' / '))

const w = World.fresh(42)
w.gentle = false
const add = (p: string, x: number, mine = true) => { const e = w.spawn(compose(p), x); e.note = { id: p, author: mine ? '我' : 'TA', mine }; return e }
add('难过的小狗', 700); add('乌云', 650); add('雨伞', 820, false); add('种子', 900); add('蜜蜂', 1000, false); add('熊', 1600); add('鸡蛋', 1650)
add('风筝', 300); add('闹钟', 1620, false); add('蛋糕', 1800); add('蜡烛', 1830); add('小猫', 1300); add('金鱼', 1200); add('雷雨云', 1700); add('青蛙', 1050); add('烟花', 2000, false); add('爱心', 760, false)
let err = 0
const t0 = Date.now()
for (let i = 0; i < 20 * 60 * 20; i++) { try { w.tick(0.05) } catch (e) { err++; if (err < 3) console.error(e) } }
console.log('\nsim 20min in', Date.now() - t0, 'ms, errors', err, 'ents', w.ents.length, 'parts', w.parts.length)
const rules = new Set(w.events.map(e => e.rule))
console.log('events', w.events.length, 'distinct rules', rules.size, 'codex', Object.keys(w.codex).length)
const longest = [...w.diary].sort((a, b) => b.len - a.len).slice(0, 5)
for (const d of longest) console.log(`[连锁×${d.len}]`, d.text)
// 静态组合覆盖
const keys = Object.keys(LEX)
let pairs = 0, special = 0
const ents = keys.map(k => new Ent(compose(LEX[k].name), 0, 0))
const fw = new World(1)
for (let i = 0; i < ents.length; i++) for (let j = i + 1; j < ents.length; j++) {
  pairs++
  const a = ents[i], b = ents[j]
  if (RULES.some(r => r.id !== 'soc.greet' && r.id !== 'soc.curious' && (r.a(a, fw) && r.b(b, fw) || r.a(b, fw) && r.b(a, fw)))) special++
}
console.log('物象', keys.length, '两两组合', pairs, '有专属接触反应', special, '接触规则', RULES.length, '元素反应', Object.keys(ELEMENT_RULES).length)

// ===================== v5 机械不变量回归断言 =====================
import { SCENE_LIST, buildSceneGeometry } from '../src/engine/scenes'
import { isLitHeat, isLitLight, has } from '../src/engine/world'

const assert = (cond: boolean, msg: string) => {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg)
}

// 1. 五境地形-水面数学对齐不变量（根治河面左岸悬空垂直切面）
for (const sc of SCENE_LIST) {
  const g = buildSceneGeometry(sc.id)
  if (sc.water) {
    assert(g.waterY !== null && g.shoreL !== null && g.shoreR !== null, `${sc.id}: water geom missing`)
    assert(g.shoreL! < g.shoreR!, `${sc.id}: shoreL >= shoreR`)
    assert(g.groundY(g.shoreL! - 2) <= g.waterY!, `${sc.id}: left bank lower than waterY (悬空水墙)`)
    assert(Math.abs(g.groundY(g.shoreL!) - g.waterY!) < 0.05, `${sc.id}: shoreL mismatch > 0.05px`)
    if (!sc.water.openRight) {
      assert(g.groundY(g.shoreR! + 2) <= g.waterY!, `${sc.id}: right bank lower than waterY`)
      assert(Math.abs(g.groundY(g.shoreR!) - g.waterY!) < 0.05, `${sc.id}: shoreR mismatch > 0.05px`)
    }
    const rMax = Math.min(2360, g.shoreR! - 4)
    for (let x = g.shoreL! + 4; x <= rMax; x += 20) {
      assert(g.groundY(x) > g.waterY!, `${sc.id}: riverbed above water at x=${x}`)
    }
  } else {
    assert(g.waterY === null && !g.inWater(1200), `${sc.id}: non-water scene reported water`)
  }
}

// 2. 无水域场景（山巅云台 / 秋灯夜市）放水生动物不报错、无 NaN
for (const sid of ['cloud', 'lantern'] as const) {
  const nw = World.fresh(42, sid)
  nw.spawn(compose('金鱼'), 800)
  nw.spawn(compose('鲸鱼'), 1000)
  nw.spawn(compose('小船'), 1200)
  for (let i = 0; i < 200; i++) nw.tick(0.05)
  for (const e of nw.ents) assert(Number.isFinite(e.x) && Number.isFinite(e.y), `${sid}: NaN coord on ${e.c.name}`)
}

// 3. 存档 v2 friends 重映射不失联
{
  const sw = World.fresh(9, 'onsen')
  const a = sw.spawn(compose('小猫'), 500)
  const b = sw.spawn(compose('小狗'), 560)
  a.friends[b.id] = 4
  b.friends[a.id] = 5
  const data = sw.serialize()
  assert(data.v === 2 && data.sceneId === 'onsen', 'serialize v2/sceneId failed')
  // 推进 NEXT_ID
  for (let i = 0; i < 25; i++) sw.spawn(compose('星星'), 400 + i * 10)
  const rw = World.restore(data)
  const a2 = rw.ents.find(e => e.c.name === '小猫')!
  const b2 = rw.ents.find(e => e.c.name === '小狗')!
  assert(a2.friends[b2.id] === 4 && b2.friends[a2.id] === 5, 'restore friends remap failed')
  assert(Object.keys(a2.friends).length === 1, 'restore left stale friend id')
}

// 4. 未点亮蜡烛/灯笼零漏光、零发热、不吸引飞蛾（模拟入夜后被吹灭的灯）
{
  const lw = new World(11, 'creek')
  lw.t = 600 * 0.92 // 夜晚
  lw.tick(0.05) // 同步入夜状态
  const lamp = lw.spawn(compose('灯笼'), 600)
  const candle = lw.spawn(compose('蜡烛'), 660)
  lamp.s.lit = false; candle.s.lit = false
  assert(!isLitLight(lamp) && !isLitHeat(lamp), 'unlit lantern leaked light/heat')
  assert(!isLitLight(candle) && !isLitHeat(candle), 'unlit candle leaked light/heat')
  const moth = lw.spawn(compose('飞蛾'), 610, 420)
  for (let i = 0; i < 80; i++) lw.tick(0.05)
  assert(lamp.s.glow === 0 && candle.s.glow === 0, 'unlit lamp glow raised > 0')
  assert(!lw.events.some(ev => ev.rule === 'light.attract' || ev.rule === 'obj.moth'), 'unlit lamp attracted moth')
  void moth
}

// 5. 火箭点火真正升空
{
  const rw = new World(13, 'creek')
  const r = rw.spawn(compose('火箭'), 700)
  const y0 = r.y
  rw.hit({ k: 'spark', x: r.x, y: r.y - 10, vx: 0, vy: 0, life: 1, max: 1, src: 0, chain: null }, r)
  for (let i = 0; i < 80; i++) rw.tick(0.05)
  assert(y0 - r.y > 100, `rocket did not ascend: y0=${y0}, y=${r.y}`)
}

// 6. nudge('star') 显式落星 & 未知 k 静默忽略
{
  const nw = World.fresh(15, 'creek')
  nw.nudge('unknown_xyz', 'TA')
  assert(!nw.events.some(ev => ev.rule === 'nudge.star'), 'unknown nudge spawned star')
  nw.nudge('star', 'TA')
  assert(nw.events.some(ev => ev.rule === 'nudge.star'), 'star nudge did not trigger nudge.star')
}

// 7. 戳一戳 poke() 连续三次触发有活彩蛋
{
  const pw = World.fresh(17, 'creek')
  const cat = pw.spawn(compose('小猫'), 620)
  pw.poke(cat); pw.poke(cat); pw.poke(cat)
  assert(!!cat.bubble && pw.events.some(ev => ev.rule === 'poke.fun'), 'poke x3 did not trigger poke.fun')
}

// 8. 二阶合成反自繁殖与入夜门禁不变量（根治极光/河灯/糖葫芦/花旋风无限正反馈刷屏）
{
  // 8a. 白天彩虹+星星不触发极光
  const dw = new World(19, 'lantern')
  dw.t = 600 * 0.40 // 上午
  dw.tick(0.05)
  const rbDay = dw.spawn(compose('彩虹'), 900)
  const stDay = dw.spawn(compose('星星'), 905, rbDay.y - 30, { falling: true })
  for (let i = 0; i < 60; i++) dw.tick(0.05)
  assert(dw.ents.filter(e => has(e, 'aurora')).length === 0, 'daytime rainbow+star falsely spawned aurora')
  void stDay

  // 8b. 夜晚彩虹+星星只生成 1 条极光，绝不自繁殖刷屏（造型为 aurora 非 rainbow）
  const nw = new World(21, 'lantern')
  nw.t = 600 * 0.92 // 深夜
  nw.tick(0.05)
  const rbNight = nw.spawn(compose('彩虹'), 900)
  nw.spawn(compose('星星'), 905, rbNight.y - 30, { falling: true })
  for (let i = 0; i < 160; i++) nw.tick(0.05)
  const auroras = nw.ents.filter(e => has(e, 'aurora'))
  assert(auroras.length === 1, `night rainbow+star expected 1 aurora, got ${auroras.length}`)
  assert(auroras[0].c.body === 'aurora' && !auroras[0].c.tags.includes('rainbow'), 'aurora still carries rainbow body/tag')

  // 8c. 河灯、冰糖葫芦、花旋风均不发生正反馈自繁殖
  const cw = new World(23, 'creek')
  cw.spawn(compose('纸船'), 1200)
  cw.spawn(compose('蜡烛'), 1204)
  cw.spawn(compose('雪球'), 700)
  cw.spawn(compose('苹果'), 704)
  cw.spawn(compose('风车'), 500)
  cw.spawn(compose('樱花'), 504)
  for (let i = 0; i < 160; i++) cw.tick(0.05)
  assert(cw.ents.filter(e => has(e, 'riverlantern')).length <= 1, 'riverlantern self-replicated')
  assert(cw.ents.filter(e => has(e, 'tanghulu')).length <= 1, 'tanghulu self-replicated')
  assert(cw.ents.filter(e => has(e, 'whirlpetal')).length <= 1, 'whirlpetal self-replicated')
}

// 9. 回折一封·两相羁绊（bond.reunion 双向重逢 + 主动寻路靠近）
{
  const bw = new World(25, 'creek')
  const a = bw.spawn(compose('小狗'), 600)
  a.note = { id: 'note-a', author: '阿狸', mine: false, text: '想你' }
  const b = bw.spawn(compose('小猫'), 612)
  b.note = { id: 'note-b', author: '小凡', mine: true, text: '回折给你', replyToId: 'note-a', replyToPhrase: '小狗', melody: [0, 2, 3, 4] }
  for (let i = 0; i < 30; i++) bw.tick(0.05)
  assert(bw.events.some(ev => ev.rule === 'bond.reunion'), 'bonded reply pair did not trigger bond.reunion')
  assert((a.friends[b.id] || 0) >= 4 && (b.friends[a.id] || 0) >= 4, 'bonded pair did not become close friends')
}

// 10. 双人同庭合折信物（duet.* 精确合折一次、跨存档持久化防重、零自繁殖）
{
  const kw = new World(27, 'creek')
  const m = kw.spawn(compose('千纸鹤'), 760, 160)
  m.note = { id: 'm-crane', author: '小凡', mine: true }
  const p = kw.spawn(compose('星星'), 766, 160)
  p.note = { id: 'p-star', author: '阿狸', mine: false }
  for (let i = 0; i < 120; i++) kw.tick(0.05)
  const keepsakes = kw.ents.filter(e => has(e, 'duet_keepsake'))
  assert(keepsakes.length === 1, `expected exactly 1 duet keepsake, got ${keepsakes.length}`)
  assert(kw.pendingDuets.length === 1 && kw.pendingDuets[0].kind === 'biyi', 'expected 1 pendingDuets biyi entry')
  // 序列化恢复后同一对纸笺不得重复合折
  const restored = World.restore(kw.serialize())
  for (let i = 0; i < 120; i++) restored.tick(0.05)
  assert(restored.ents.filter(e => has(e, 'duet_keepsake')).length === 1, 'duet keepsake duplicated after restore')
}

// 11. 场景归一化拒绝原型链继承属性（防止 toString/constructor 注入崩溃）
{
  const wProto1 = World.fresh(29, 'toString' as any)
  const wProto2 = World.fresh(31, 'constructor' as any)
  assert(wProto1.sceneId === 'creek' && wProto2.sceneId === 'creek', 'normalizeSceneId accepted inherited Object.prototype key')
}

console.log('v5 机械不变量断言：11/11 全通过 ✓')
