// 凡几 · 情绪与温柔连锁正式测试
// 运行：npx tsx scripts/emotion-test.ts
import {
  compose, detectEmotion, suggestFromNote, applyMood, describe,
  PAPER, EMO_FALLBACK, EMO_KEYS, isEmotion, hash,
} from '../src/engine/compose'
import { World, Ent, DAY_LEN, isGuarded, has } from '../src/engine/world'
import { LEX } from '../src/engine/lexicon'

let pass = 0
let fail = 0
const ok = (name: string, cond: boolean, extra = '') => {
  if (cond) { pass++; console.log('  ✓', name) }
  else { fail++; console.log('  ✗', name, extra) }
}
const eq = (name: string, got: unknown, want: unknown) => ok(name, got === want, `got=${String(got)} want=${String(want)}`)
const hasTag = (name: string, phrase: string, tag: string) => {
  const c = compose(phrase)
  ok(name, c.tags.includes(tag), `tags=${c.tags.join(',')}`)
  return c
}
const tick = (w: World, n = 40) => { for (let i = 0; i < n; i++) w.tick(0.05) }
const evSeen = (w: World, rule: string) => w.events.some(e => e.rule === rule)

console.log('\n[1] 情绪识别：否定、子串、新情绪')
{
  eq('不开心 → sad', detectEmotion('不开心'), 'sad')
  eq('我不太开心 → sad', detectEmotion('我不太开心'), 'sad')
  eq('一点也不开心 → sad', detectEmotion('一点也不开心'), 'sad')
  eq('不想你 → 不误判 love', detectEmotion('不想你'), 'plain')
  eq('我不想你 → 不误判 love', detectEmotion('我不想你'), 'plain')
  eq('我好累 → tired', detectEmotion('我好累'), 'tired')
  eq('累 → tired', detectEmotion('累'), 'tired')
  eq('累了 → tired', detectEmotion('累了'), 'tired')
  eq('积累了很多回忆 → plain', detectEmotion('积累了很多回忆'), 'plain')
  eq('困难的时候 → plain', detectEmotion('困难的时候'), 'plain')
  eq('我很开心 → happy', detectEmotion('我很开心'), 'happy')
  eq('可爱的小猫 → 不误判 love', detectEmotion('可爱的小猫'), 'plain')
  eq('开玩笑 → 不误判 happy', detectEmotion('开玩笑'), 'plain')
  eq('谢谢你 → grateful', detectEmotion('谢谢你'), 'grateful')
  eq('期待明天 → hopeful', detectEmotion('期待明天'), 'hopeful')
  eq('有点紧张 → anxious', detectEmotion('有点紧张'), 'anxious')
  eq('晚安 → calm', detectEmotion('晚安'), 'calm')
  eq('我爱你 → love', detectEmotion('我爱你'), 'love')
  eq('气死我了 → angry', detectEmotion('气死我了'), 'angry')
  eq('不难过 → plain', detectEmotion('不难过'), 'plain')
}

console.log('\n[2] 手动更正（不做医疗判断，用户优先）')
{
  eq('manual sad 覆盖 happy', detectEmotion('我很开心', 'sad'), 'sad')
  eq('manual anxious 覆盖累', detectEmotion('好累', 'anxious'), 'anxious')
  eq('manual plain 生效', detectEmotion('我很难过', 'plain'), 'plain')
  eq('非法 manual 被忽略', detectEmotion('我很开心', 'depressed'), 'happy')
  eq('空 manual 不影响', detectEmotion('晚安', ''), 'calm')
  ok('isEmotion 合法值', isEmotion('grateful') && !isEmotion('depressed'))
}

console.log('\n[3] PAPER 配色同步')
{
  for (const k of ['plain', 'sad', 'happy', 'love', 'angry', 'calm', 'anxious', 'tired', 'grateful', 'hopeful']) {
    const pp = PAPER[k]
    ok(`PAPER.${k} 存在且色值合法`, !!pp && pp.h >= 0 && pp.h < 360 && pp.s >= 0 && pp.s <= 100 && pp.l >= 0 && pp.l <= 100 && !!pp.name, JSON.stringify(pp))
  }
  const names = new Set(Object.values(PAPER).map(p => p.name))
  ok('新增配色名称互不重复', names.size === Object.keys(PAPER).length)
}

console.log('\n[4] compose 修饰词：安心/紧张/感谢/期待/疲惫')
{
  const stoneBefore = JSON.stringify(LEX.stone.tags)
  const stone = compose('紧张的石头')
  ok('紧张的石头 → anxious', stone.tags.includes('anxious'))
  eq('紧张的石头 仍是 static（非动物不走动）', stone.move, 'static')
  ok('紧张 初始 mood<0', (stone.init?.mood ?? 0) < 0)
  eq('compose 不改词典模板', JSON.stringify(LEX.stone.tags), stoneBefore)

  hasTag('安心的小鹿 → calm', '安心的小鹿', 'calm')
  hasTag('疲惫的小熊 → tired', '疲惫的小熊', 'tired')
  hasTag('疲惫的小熊 → sleepy', '疲惫的小熊', 'sleepy')
  hasTag('感谢的纸鹤 → grateful', '感谢的纸鹤', 'grateful')
  hasTag('期待的星星 → hopeful', '期待的星星', 'hopeful')
  const sadDog = hasTag('不开心的小狗 → sad', '不开心的小狗', 'sad')
  ok('不开心的小狗 初始难过', (sadDog.init?.mood ?? 0) < -0.5)
  eq('期待不改变身体', compose('期待的星星').body, 'star5')
  ok('describe 能说明新情绪', describe(compose('紧张的小猫')).includes('有点不安'))
}

console.log('\n[5] applyMood：clone、防突变、实际属性')
{
  const base = LEX.dog
  const beforeTags = JSON.stringify(base.tags)
  const beforeInit = JSON.stringify(base.init ?? null)
  const anxious = applyMood(base, 'anxious')
  ok('applyMood 返回新对象', anxious !== base)
  ok('anxious 标签写入', anxious.tags.includes('anxious'))
  ok('anxious 初始不安', (anxious.init?.mood ?? 0) < 0 && (anxious.init?.scared ?? 0) > 0)
  ok('anxious 会叹气', anxious.emits.includes('gloom'))
  ok('原模板标签未被突变', JSON.stringify(base.tags) === beforeTags)
  ok('原模板 init 未被突变', JSON.stringify(base.init ?? null) === beforeInit)
  ok('气质色同步 PAPER', anxious.look.ah === PAPER.anxious.h && anxious.look.as === PAPER.anxious.s)

  const tired = applyMood(compose('小猫'), 'tired')
  ok('tired 可被枕头规则识别', tired.tags.includes('tired') && tired.tags.includes('sleepy'))
  const hopeful = applyMood(compose('小鹿'), 'hopeful')
  ok('hopeful 会撒魔法', hopeful.tags.includes('hopeful') && hopeful.emits.includes('magic'))
  const plain = applyMood(base, 'plain')
  ok('plain 原样复制', plain !== base && !plain.tags.includes('anxious'))
  ok('未知 mood 按 plain', applyMood(base, 'whatever').tags.includes('anxious') === false)

  const ent = new Ent(applyMood(compose('小猫'), 'sad'), 0, 0)
  ok('sad 进屋即带小乌云', ent.sadCloud && ent.s.mood < -0.5)
  const calmEnt = new Ent(applyMood(compose('纸飞机'), 'calm'), 0, 0)
  ok('calm 不改变身体/移动', calmEnt.c.body === 'plane' && calmEnt.c.move === 'static')
}

console.log('\n[6] suggestFromNote fallback 与新情绪一致')
{
  ok('EMO_FALLBACK 覆盖所有枚举', EMO_KEYS.every(k => !!EMO_FALLBACK[k]))
  const pick = (t: string) => suggestFromNote(t).map(s => s.phrase)
  ok('紧张 → 紧张的小猫', pick('有点紧张').includes('紧张的小猫'))
  ok('累 → 疲惫的小熊', pick('真的好累').includes('疲惫的小熊'))
  ok('感谢 → 感谢的纸鹤', pick('谢谢你').includes('感谢的纸鹤'))
  ok('期待 → 期待的星星', pick('期待明天').includes('期待的星星'))
  ok('fallback 折物带对应标签', compose(EMO_FALLBACK.anxious).tags.includes('anxious') && compose(EMO_FALLBACK.hopeful).tags.includes('hopeful'))
  for (const k of EMO_KEYS) ok(`fallback ${k} 可折`, compose(k === 'plain' ? '纸飞机' : EMO_FALLBACK[k]).body.length > 0)
}

console.log('\n[7] 温柔连锁：陪伴→缓解紧张')
{
  const w = new World(21)
  const carer = w.spawn(compose('小羊'), 700)
  const cat = w.spawn(compose('紧张的小猫'), 725)
  tick(w, 30)
  ok('触发 soc.soothe', evSeen(w, 'soc.soothe'))
  ok('同一连锁里有“放松下来”', w.events.some(e => e.rule === 'soc.relax' && e.chain === w.events.find(x => x.rule === 'soc.soothe')?.chain))
  ok('紧张被缓解（scared 清零）', cat.s.scared === 0)
  ok('心情变好', cat.s.mood > 0)
  ok('非纸笺解除 anxious 标签', !cat.c.tags.includes('anxious'))
  ok('陪伴者记住了这次相处', (carer.friends[cat.id] || 0) >= 1)
  const chain = w.chains.find(c => c.events.some(e => e.rule === 'soc.soothe'))
  ok('两个事件接在同一条连锁上', !!chain && chain.events.filter(e => ['soc.soothe', 'soc.relax'].includes(e.rule)).length === 2)
}

console.log('\n[8] 温柔连锁：暖东西→靠一靠')
{
  const w = new World(22)
  const lamp = w.spawn(compose('灯笼'), 700)
  const cat = w.spawn(compose('紧张的小猫'), 720)
  tick(w, 30)
  ok('触发 obj.warm_company', evSeen(w, 'obj.warm_company'))
  ok('跟进“慢慢不那么紧了”', evSeen(w, 'obj.lean_calm'))
  ok('灯笼没有被写成会走动', lamp.c.move === 'static')
  ok('小猫仍在地上（被挪到灯旁）', Math.abs(cat.tx! - lamp.x) < 120)
}

console.log('\n[9] 温柔连锁：疲惫→枕头→睡着→醒来')
{
  const w = new World(23)
  const bear = w.spawn(applyMood(compose('小熊'), 'tired'), 700)
  const pillow = w.spawn(compose('枕头'), 725)
  tick(w, 30)
  ok('触发 obj.tired_rest', evSeen(w, 'obj.tired_rest'))
  ok('跟进 obj.rest_well', evSeen(w, 'obj.rest_well'))
  ok('熊睡着了', bear.s.asleep)
  ok('不是瞬间删除纸笺/实体', w.ents.includes(bear) && w.ents.includes(pillow))

  // 夜里保持睡着，天亮自然醒来（不是定时词，而是日出这个真实事件）
  w.t = DAY_LEN * 0.20
  tick(w, 400)
  ok('天亮后触发 soc.rested', evSeen(w, 'soc.rested'))
  ok('熊醒来了', !bear.s.asleep)
  ok('休息后疲惫标签解除', !bear.c.tags.includes('tired'))
}

console.log('\n[10] 温柔连锁：期待→说给星星→被回应')
{
  const w = new World(24)
  const deer = w.spawn(compose('期待的小鹿'), 700)
  const star = w.spawn(compose('星星'), 720)
  star.y = deer.y - 6
  const glow0 = star.s.glow
  tick(w, 30)
  ok('触发 soc.hope_wish', evSeen(w, 'soc.hope_wish'))
  ok('跟进 soc.hope_glow', evSeen(w, 'soc.hope_glow'))
  ok('星星亮起来', star.s.glow >= glow0)
  ok('期待让心情更好', deer.s.mood > 0.55)
  ok('期待不是定时词：由真实相遇触发', w.events.some(e => e.rule === 'soc.hope_wish'))
}

console.log('\n[11] 模拟 bug 回归')
{
  // isSky 优先级：日月在黄昏相遇应该能触发“日月相逢”，而不是被 isSky 一刀切掉
  const w = new World(25)
  w.spawn(compose('太阳'), 300, 100, { scenery: true })
  w.spawn(compose('月亮'), 300, 100, { scenery: true })
  w.t = DAY_LEN * 0.785
  tick(w, 2)
  ok('日月相逢可触发（isSky 不再屏蔽相遇）', w.events.some(e => e.rule === 'sky.eclipse'), `events=${w.events.map(e => e.rule).join(',')}`)

  // 夜行动物：白天睡着，入夜必须醒
  const nw = new World(26)
  const owl = nw.spawn(compose('猫头鹰'), 830)
  nw.t = DAY_LEN * 0.4
  owl.s.asleep = true // 白天睡着了（行为逻辑本身有随机性，这里直接构造确定状态）
  tick(nw, 2)
  ok('白天保持睡着', owl.s.asleep)
  nw.t = DAY_LEN * 0.85
  tick(nw, 5)
  ok('入夜会醒', !owl.s.asleep)

  // 水汽不无限增长
  const vw = new World(27)
  vw.t = DAY_LEN * 0.5
  for (let i = 0; i < 4; i++) vw.spawn(compose('云'), 200 + i * 200, 90, { generated: true, life: 9999 })
  vw.vapor = 1.95
  tick(vw, 400)
  ok('vapor 被上限钳住（不永远增长）', vw.vapor <= 2 + 1e-9, `vapor=${vw.vapor}`)

  // 普通造物数量有上限，纸笺永远保留
  const cw = new World(28)
  for (let i = 0; i < 260; i++) cw.spawn(compose('小石头'), 60 + (i % 40) * 55, undefined, { generated: true, life: Infinity })
  tick(cw, 1)
  ok('普通造物数量受控', cw.ents.length <= 200, `ents=${cw.ents.length}`)

  // hash 无符号、稳定
  ok('hash 为正整数', Number.isInteger(hash('鑫')) && hash('鑫') > 0)
  const hc = compose('鑫')
  ok('hash 参与外观仍在合法范围', hc.look.h >= 0 && hc.look.h < 360 && hc.look.l >= 18 && hc.look.l <= 97)
}

console.log('\n[12] 纸笺保护：protected / adventurous / 纸笺不丢')
{
  const g = new World(29)
  const wild = new World(30); wild.gentle = false
  const paper = compose('兔子')
  const note: Ent = new Ent(paper, 0, 0)
  note.note = { id: 'p', author: '我', mine: true, text: '晚安' }
  ok('温和模式下纸笺受保护', isGuarded(note, g))
  ok('野性模式下普通纸笺也受保护', isGuarded(note, wild))
  note.note.adventurous = true
  ok('野性模式下冒险纸笺可参与', !isGuarded(note, wild))
  note.note.protected = true
  ok('protected 永远优先', isGuarded(note, wild))
  const stone = compose('石头'); stone.tags.push('protected')
  ok('概念标签 protected 也生效', isGuarded(new Ent(stone, 0, 0), wild))

  // 实际行为：保护纸笺不会被吞
  const hw = new World(31); hw.gentle = false
  const owl = hw.spawn(compose('猫头鹰'), 500, 500)
  const mouse = hw.spawn(compose('小老鼠'), 520, 500)
  mouse.note = { id: 'note-prey', author: '我', mine: true, protected: true }
  tick(hw, 80)
  ok('受保护的纸笺没有被吞', !hw.events.some(e => e.rule === 'eco.swallow' && e.ids.includes(mouse.id)))
  ok('受保护的纸笺仍在世界里', hw.ents.includes(mouse))
  ok('捕食者只追了一圈', hw.events.some(e => e.rule === 'eco.chase'))
  ok('猫头鹰的 owl 标签仍可识别', has(owl, 'owl'))

  // 一段时间模拟后所有纸笺都还在
  const sw = new World(32)
  const notes: Ent[] = []
  const addNote = (p: string, x: number) => { const e = sw.spawn(compose(p), x); e.note = { id: `n${notes.length}`, author: '我', mine: true, text: p }; notes.push(e); return e }
  addNote('紧张的小猫', 600); addNote('疲惫的小熊', 700); addNote('难过的小狗', 800)
  addNote('期待的小鹿', 900); addNote('感谢的纸鹤', 1000); addNote('星星', 1100)
  for (let i = 0; i < 60 * 20 * 5; i++) sw.tick(0.05)
  ok('5 分钟模拟后纸笺全部还在', notes.every(n => sw.ents.includes(n)), `remaining=${notes.filter(n => sw.ents.includes(n)).length}/${notes.length}`)
  ok('纸笺身份没有被改写', notes.every(n => !!n.note && !!n.note.text))
}

console.log('\n[13] 静物不被写成走路/讲话')
{
  ok('紧张的石头静止', compose('紧张的石头').move === 'static')
  ok('安心的石头静止', compose('安心的石头').move === 'static')
  ok('疲惫的石头静止', compose('疲惫的石头').move === 'static')
  ok('期待的石头静止', compose('期待的石头').move === 'static')

  // 只让石头遇到暖灯笼，不应出现以石头为主角的“靠着暖的东西/陪伴”事件
  const w = new World(33)
  const stone = w.spawn(applyMood(compose('石头'), 'anxious'), 700)
  w.spawn(compose('灯笼'), 720)
  tick(w, 30)
  ok('静态石头不会被写成会靠过去', !w.events.some(e => (e.rule === 'obj.warm_company' || e.rule === 'soc.soothe') && e.ids.includes(stone.id)))
}

console.log(`\n结果：${pass} 通过，${fail} 失败`)
if (fail > 0) process.exitCode = 1
