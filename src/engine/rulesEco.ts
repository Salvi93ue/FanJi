// 凡几 · 纸庭生态瓶现实规则库（真实食物链追逃、防御反击、领地行为与自然养分循环）
// 严格遵循纸笺保护原则：用户的真实纸笺永远不会被吃掉或删除；野性模式下非纸笺小生灵才可能触发真实捕食并记入「生态去向录」。
import type { Ent, World } from './world'
import type { Rule } from './rules'
import { isA } from './lexicon'

const has = (e: Ent, t: string) => isA(e.c, t)
const any = (e: Ent, ...ts: string[]) => ts.some(t => has(e, t))
const T = (...ts: string[]) => (e: Ent) => any(e, ...ts)
const isAnimal = (e: Ent) => has(e, 'animal') || has(e, 'human')
const AWAKE = (e: Ent) => isAnimal(e) && !e.s.asleep && !e.inside
const ANIMAL = (e: Ent) => AWAKE(e) && e.c.move !== 'static'
const nm = (e: Ent) => e.c.name

/** 执行真实追逃或野性捕食：温和模式或受保护纸笺只做惊险追逐；野性模式下非纸笺猎物可能被吃掉并写入去向录 */
function chaseOrHunt(
  pred: Ent,
  prey: Ent,
  w: World,
  ruleId: string,
  chaseText: string,
  eatText: string,
  emoji: string,
  predBubble: string,
  preyBubble: string,
) {
  const dir = prey.x >= pred.x ? 1 : -1
  const canEat = !w.gentle && !prey.note && !prey.scenery && !has(prey, 'protected') && pred.s.full < 0.7 && w.rnd() < 0.32
  if (canEat) {
    prey.age = prey.life + 1
    pred.s.full = 1
    pred.s.mood = Math.min(1, pred.s.mood + 0.35)
    pred.bubble = { text: '饱餐一顿', t: 2.2 }
    w.recordGone(prey, 'eaten', eatText, emoji, nm(pred))
    w.ev(ruleId, [pred, prey], eatText, { from: pred, emoji })
    return
  }
  prey.s.scared = 1
  prey.tx = Math.max(80, Math.min(2320, prey.x + dir * (260 + w.rnd() * 140)))
  prey.vx = dir * 130
  if (prey.c.move !== 'fly' && prey.c.move !== 'swim') { prey.vy = -85; prey.falling = true }
  pred.tx = prey.tx
  pred.face = dir
  pred.bubble = { text: predBubble, t: 2.1 }
  prey.bubble = { text: preyBubble, t: 2.3 }
  w.ev(ruleId, [pred, prey], chaseText, { from: pred, emoji })
}

export const ECO_RULES: Rule[] = [
  // ==================== 1. 食物链你追我赶与逃跑 ====================
  {
    id: 'eco.wolf_chase', name: '狼群追捕', hint: '狼/老虎/狮子 ＋ 羊/鹿/兔', cd: 75,
    a: (e) => AWAKE(e) && any(e, 'wolf', 'tiger', 'lion'),
    b: (e) => ANIMAL(e) && any(e, 'sheep', 'deer', 'rabbit'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.wolf_chase',
      `${nm(a)}压低身子猛扑过去，${nm(b)}吓得拔腿狂奔，在纸庭里你追我赶`,
      `${nm(b)}终究没跑过${nm(a)}，按自然法则成了${nm(a)}的一顿美餐`,
      '🐺', '别跑！', '救命快溜！',
    ),
  },
  {
    id: 'eco.fox_chicken', name: '狐狸偷鸡', hint: '狐狸 ＋ 鸡/兔/鼠', cd: 75,
    a: (e) => AWAKE(e) && has(e, 'fox'),
    b: (e) => ANIMAL(e) && any(e, 'chicken', 'chick', 'rabbit', 'mouse', 'shushu'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.fox_chicken',
      `${nm(a)}踮起脚尖悄悄摸近，${nm(b)}察觉不对炸毛狂奔，绕着草丛逃远了`,
      `${nm(a)}眼疾手快逮住了落单的${nm(b)}，叼进林子里享用了`,
      '🦊', '嘿嘿抓住你', '有狐狸快跑！',
    ),
  },
  {
    id: 'eco.eagle_dive', name: '苍鹰俯冲', hint: '老鹰 ＋ 兔/鼠/蛇/小鱼', cd: 85,
    a: (e) => AWAKE(e) && has(e, 'eagle'),
    b: (e) => ANIMAL(e) && any(e, 'rabbit', 'mouse', 'shushu', 'fish', 'chick'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.eagle_dive',
      `${nm(a)}从高空收翅俯冲下来，${nm(b)}一个急转弯钻进草缝里惊险逃生`,
      `${nm(a)}从天而降精准抓起${nm(b)}，展翅带上了高空`,
      '🦅', '锁定目标！', '天上有鹰！',
    ),
  },
  {
    id: 'eco.cat_mouse', name: '猫捉老鼠', hint: '猫 ＋ 老鼠/仓鼠/小鸟/蝴蝶', cd: 70,
    a: (e) => AWAKE(e) && any(e, 'cat', 'hakimi'),
    b: (e) => ANIMAL(e) && any(e, 'mouse', 'shushu', 'sparrow', 'butterfly'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.cat_mouse',
      `${nm(a)}撅起屁股摇了两下突然猛扑，${nm(b)}嗖一下窜出去老远，上演猫鼠大战`,
      `${nm(a)}一爪按住没来得及溜走的${nm(b)}，得意地叼着巡游了一圈`,
      '🐱', '看招！', '溜了溜了！',
    ),
  },
  {
    id: 'eco.shark_fish', name: '大鱼吃小鱼', hint: '鲨鱼/鲸 ＋ 小鱼/虾/金鱼', cd: 80,
    a: (e) => AWAKE(e) && any(e, 'shark', 'whale'),
    b: (e) => ANIMAL(e) && any(e, 'fish', 'goldfish', 'tadpole'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.shark_fish',
      `${nm(a)}摆尾在水里紧追不舍，${nm(b)}连吐一串泡泡急转弯逃之夭夭`,
      `水下食物链启动：${nm(a)}张口把游得慢的${nm(b)}吞进了肚子`,
      '🦈', '别游那么快', '吐泡加速！',
    ),
  },
  {
    id: 'eco.owl_night', name: '夜枭巡猎', hint: '猫头鹰 ＋ 老鼠（夜间更猛）', cd: 85,
    a: (e) => AWAKE(e) && has(e, 'owl'),
    b: (e) => ANIMAL(e) && any(e, 'mouse', 'shushu'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.owl_night',
      `${nm(a)}无声掠过夜色扑向${nm(b)}，${nm(b)}汗毛倒竖抱头鼠窜`,
      `夜幕下的静默猎手${nm(a)}稳稳抓住了${nm(b)}`,
      '🦉', '咕——锁定', '夜里怎么也有鹰！',
    ),
  },
  {
    id: 'eco.frog_bug', name: '青蛙捕虫', hint: '青蛙/奶蛙 ＋ 蜜蜂/蚊虫/蝉/蚂蚁', cd: 75,
    a: (e) => AWAKE(e) && any(e, 'frog', 'naiwa'),
    b: (e) => ANIMAL(e) && any(e, 'bee', 'cicada', 'ant', 'dragonfly', 'moth'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.frog_bug',
      `${nm(a)}鼓起腮帮“啪”地弹射长舌，${nm(b)}险之又险振翅躲开`,
      `${nm(a)}长舌一卷，“吧唧”一声把${nm(b)}吃进了肚子里`,
      '🐸', '呱！好点心', '差点被粘住！',
    ),
  },
  {
    id: 'eco.spider_bug', name: '蛛网伏击', hint: '蜘蛛 ＋ 飞虫/蝴蝶/蜜蜂', cd: 90,
    a: (e) => AWAKE(e) && has(e, 'spider'),
    b: (e) => ANIMAL(e) && any(e, 'bee', 'butterfly', 'moth', 'dragonfly'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.spider_bug',
      `${nm(a)}悄悄拉起一张丝网，${nm(b)}擦着网边惊险扑棱脱身`,
      `${nm(b)}一头撞进${nm(a)}织好的丝网，成了蜘蛛的晚餐`,
      '🕸️', '进网吧你', '好险没粘上！',
    ),
  },

  // ==================== 2. 现实防御、反击与互助 ====================
  {
    id: 'eco.hedgehog_defend', name: '刺猬蜷球扎嘴', hint: '刺猬 ＋ 狼/狐狸/猫/老虎', cd: 85,
    a: (e) => AWAKE(e) && has(e, 'hedgehog'),
    b: (e) => AWAKE(e) && any(e, 'wolf', 'fox', 'cat', 'tiger', 'lion', 'dog'),
    run: (a, b, w) => {
      const dir = b.x >= a.x ? 1 : -1
      b.vx = dir * 140; b.vy = -120; b.falling = true; b.s.scared = 0.7
      a.bubble = { text: '扎不死你！', t: 2.2 }; b.bubble = { text: '嗷！扎嘴了！', t: 2.3 }
      w.ev('eco.hedgehog_defend', [a, b], `${nm(b)}想凑近咬${nm(a)}，${nm(a)}秒变刺球把${nm(b)}扎得一蹦三尺高`, { from: a, emoji: '🦔' })
    },
  },
  {
    id: 'eco.turtle_shell', name: '缩壳防啃', hint: '乌龟 ＋ 猛兽/狐狸/老鹰', cd: 90,
    a: (e) => AWAKE(e) && has(e, 'turtle'),
    b: (e) => AWAKE(e) && any(e, 'wolf', 'fox', 'tiger', 'lion', 'eagle', 'shark'),
    run: (a, b, w) => {
      b.tx = b.x + (b.x > a.x ? 160 : -160)
      a.bubble = { text: '缩壳，你慢慢啃', t: 2.3 }; b.bubble = { text: '咯牙！算了', t: 2.2 }
      w.ev('eco.turtle_shell', [a, b], `${nm(b)}对着${nm(a)}的硬壳啃了两下差点崩牙，无奈摇头走开`, { from: a, emoji: '🐢' })
    },
  },
  {
    id: 'eco.bee_sting_bear', name: '蜜蜂反蜇偷蜜熊', hint: '蜜蜂 ＋ 熊', cd: 95,
    a: (e) => AWAKE(e) && has(e, 'bee'),
    b: (e) => AWAKE(e) && has(e, 'bear'),
    run: (a, b, w) => {
      const dir = b.x >= a.x ? 1 : -1
      b.tx = b.x + dir * 260; b.vy = -90; b.falling = true; b.s.scared = 0.8
      a.bubble = { text: '敢偷蜂蜜！嗡嗡！', t: 2.3 }; b.bubble = { text: '鼻子肿啦快跑！', t: 2.4 }
      w.ev('eco.bee_sting_bear', [a, b], `${nm(b)}想偷吃花蜜，被护巢的${nm(a)}追着屁股一路狂撵`, { from: a, emoji: '🐝' })
    },
  },
  {
    id: 'eco.elephant_stomp', name: '大象重踏退猛兽', hint: '大象 ＋ 狼/老虎/狮子/狐狸', cd: 100,
    a: (e) => AWAKE(e) && has(e, 'elephant'),
    b: (e) => AWAKE(e) && any(e, 'wolf', 'tiger', 'lion', 'fox'),
    run: (a, b, w) => {
      const dir = b.x >= a.x ? 1 : -1
      b.tx = b.x + dir * 280; b.s.scared = 0.9
      a.bubble = { text: '咚！别欺负小的！', t: 2.4 }; b.bubble = { text: '惹不起撤了！', t: 2.2 }
      w.ev('eco.elephant_stomp', [a, b], `${nm(a)}甩起长鼻重重一踏，地面一震，把${nm(b)}吓得夹尾退散`, { from: a, emoji: '🐘' })
    },
  },
  {
    id: 'eco.hen_protect', name: '护雏啄跑狐狸', hint: '鸡 ＋ 狐狸/黄鼠狼/乌鸦', cd: 95,
    a: (e) => AWAKE(e) && has(e, 'chicken'),
    b: (e) => AWAKE(e) && any(e, 'fox', 'crow'),
    run: (a, b, w) => {
      const dir = b.x >= a.x ? 1 : -1
      b.tx = b.x + dir * 220; b.vy = -80; b.falling = true
      a.bubble = { text: '咯咯！休想碰小鸡！', t: 2.3 }; b.bubble = { text: '好凶！溜了！', t: 2.1 }
      w.ev('eco.hen_protect', [a, b], `${nm(a)}炸开羽毛张翅猛啄，硬生生把想偷袭的${nm(b)}赶出了鸡窝`, { from: a, emoji: '🐓' })
    },
  },
  {
    id: 'eco.squirrel_escape', name: '松鼠上树避险', hint: '松鼠 ＋ 大树（附近有捕食者或惊吓）', cd: 95,
    a: (e) => AWAKE(e) && has(e, 'squirrel'),
    b: T('tree', 'pine', 'willow'),
    run: (a, b, w) => {
      a.vy = -140; a.falling = true; a.s.scared = 0
      a.bubble = { text: '上树安全啦！', t: 2.2 }
      w.ev('eco.squirrel_escape', [a, b], `${nm(a)}抱着坚果蹭蹭两下窜上${nm(b)}枝头，居高临下安心磕起果子`, { from: a, emoji: '🐿️' })
    },
  },
  {
    id: 'eco.cat_standoff', name: '双猫弓背哈气', hint: '猫 ＋ 猫（领地对峙）', cd: 120,
    a: (e) => AWAKE(e) && has(e, 'cat'),
    b: (e) => AWAKE(e) && has(e, 'cat'),
    run: (a, b, w) => {
      a.vy = -60; a.falling = true; b.vy = -60; b.falling = true
      a.bubble = { text: '哈——这是我的地盘', t: 2.3 }; b.bubble = { text: '喵呜？切，懒得理你', t: 2.3 }
      w.ev('eco.cat_standoff', [a, b], `${nm(a)}和${nm(b)}狭路相逢，各自弓背炸毛对峙了三秒，又假装无事发生扭头走开`, { from: a, emoji: '🐈' })
    },
  },

  // ==================== 3. 真实食草、采食与自然生态循环 ====================
  {
    id: 'eco.bear_fish', name: '溪边大熊拍鱼', hint: '熊 ＋ 鱼/三文鱼', cd: 90,
    a: (e) => AWAKE(e) && has(e, 'bear'),
    b: (e) => ANIMAL(e) && any(e, 'fish', 'goldfish'),
    run: (a, b, w) => chaseOrHunt(
      a, b, w, 'eco.bear_fish',
      `${nm(a)}蹲在溪边一巴掌拍起水花，${nm(b)}滑溜溜从熊掌底下钻走了`,
      `${nm(a)}一掌拍起肥美的${nm(b)}，坐在岸边大快朵颐`,
      '🐻', '肥鱼归我啦', '太滑抓不住！',
    ),
  },
  {
    id: 'eco.herbivore_graze', name: '草食啃草', hint: '牛/羊/马/鹿/兔 ＋ 青草/胡萝卜', cd: 110,
    a: (e) => AWAKE(e) && any(e, 'cow', 'sheep', 'horse', 'deer', 'rabbit', 'niulai'),
    b: T('grass', 'clover', 'carrot'),
    run: (a, b, w) => {
      a.s.full = 1; a.s.mood = Math.min(1, a.s.mood + 0.4)
      a.bubble = { text: '嘎吱嘎吱真鲜嫩', t: 2.2 }
      if (!w.gentle && !b.note && !b.scenery && w.rnd() < 0.3) {
        b.age = b.life + 1
        w.recordGone(b, 'eaten', `被${nm(a)}嘎吱嘎吱啃光了`, '🌿', nm(a))
      }
      w.ev('eco.herbivore_graze', [a, b], `${nm(a)}低头慢悠悠啃着沾满露水的${nm(b)}，吃饱了满足地甩甩尾巴`, { from: a, emoji: '🌿' })
    },
  },
  {
    id: 'eco.pollinate_fruit', name: '蜂蝶授粉结果', hint: '蜜蜂/蝴蝶 ＋ 花/果树', cd: 130,
    a: (e) => AWAKE(e) && any(e, 'bee', 'butterfly'),
    b: T('flower', 'botany_bloom', 'appletree', 'peachtree'),
    run: (a, b, w) => {
      for (let i = 0; i < 4; i++) w.emit('pollen', b.x, b.y - b.r, (w.rnd() - 0.5) * 40, -24, 3, a)
      if (w.ents.filter(x => x.generated && has(x, 'fruit')).length < 6 && w.rnd() < 0.35) {
        w.spawn(w.C('apple'), b.x + (w.rnd() - 0.5) * 36, b.y - 20, { generated: true, life: 240, falling: true })
      }
      w.ev('eco.pollinate_fruit', [a, b], `${nm(a)}抖落金色花粉替${nm(b)}完成授粉，枝头悄悄孕育出饱满新果`, { from: a, emoji: '🌼' })
    },
  },
  {
    id: 'eco.worm_soil', name: '蚯蚓松土催花', hint: '蚯蚓 ＋ 花/种子/嫩芽/草', cd: 130,
    a: T('worm'),
    b: T('seed', 'sprout', 'flower', 'grass'),
    run: (a, b, w) => {
      b.s.glow = 0.5
      if (has(b, 'seed') || has(b, 'sprout')) w.grow(b, { from: a })
      w.ev('eco.worm_soil', [a, b], `${nm(a)}在${nm(b)}根部勤劳钻土透气，草木喝饱养分长得越发精神`, { from: a, emoji: '🌱' })
    },
  },
  {
    id: 'eco.leaf_compost', name: '落叶化春泥', hint: '落叶/枫叶/灰烬 ＋ 雨/水洼', cd: 140,
    a: T('leaf', 'maple', 'ash'),
    b: T('rain', 'puddle'),
    run: (a, b, w) => {
      if (!a.note && !a.scenery && w.rnd() < 0.45) {
        w.morph(a, 'sprout')
        w.ev('eco.leaf_compost', [a, b], `落红不是无情物，${nm(a)}浸润${nm(b)}化作春泥，原地钻出一棵嫩芽`, { from: b, emoji: '🌱' })
        return
      }
      w.ev('eco.leaf_compost', [a, b], `${nm(a)}在${nm(b)}里静静润软，悄悄滋养着脚下的纸庭泥土`, { from: b, emoji: '🍂' })
    },
  },
  {
    id: 'eco.rain_mushroom', name: '雨后冒出小蘑菇', hint: '雨/水洼 ＋ 大树/草地', cd: 160,
    a: T('rain', 'puddle'),
    b: T('tree', 'pine', 'grass'),
    run: (a, b, w) => {
      if (w.ents.filter(x => has(x, 'mushroom') && x.generated).length < 4) {
        w.spawn(w.C('mushroom'), b.x + (w.rnd() - 0.5) * 48, undefined, { generated: true, life: 360, fold: 0 })
        w.ev('eco.rain_mushroom', [a, b], `一场湿润的${nm(a)}过后，${nm(b)}脚下噗噜冒出一朵圆润小蘑菇`, { from: b, emoji: '🍄' })
      }
    },
  },
  {
    id: 'eco.bird_flock', name: '候鸟比翼结伴', hint: '飞鸟 ＋ 飞鸟', cd: 140,
    a: (e) => AWAKE(e) && has(e, 'bird') && e.c.move === 'fly',
    b: (e) => AWAKE(e) && has(e, 'bird') && e.c.move === 'fly',
    run: (a, b, w) => {
      const tx = Math.max(120, Math.min(2280, a.x + (w.rnd() < 0.5 ? 360 : -360)))
      a.tx = tx; b.tx = tx + 34
      a.bubble = { text: '一起飞吧！', t: 2.1 }
      w.ev('eco.bird_flock', [a, b], `${nm(a)}和${nm(b)}在半空相遇，默契排成一字并肩掠过纸庭天际`, { from: a, emoji: '🕊️' })
    },
  },
  {
    id: 'eco.winter_huddle', name: '雪天抱团取暖', hint: '落雪/怕冷动物 ＋ 动物', cd: 130,
    a: (e) => ANIMAL(e) && (e.s.snowy > 0.25 || e.s.frozen > 0.2),
    b: (e) => ANIMAL(e) && !has(e, 'hunter'),
    run: (a, b, w) => {
      a.s.frozen = 0; b.s.frozen = 0; a.s.mood = Math.min(1, a.s.mood + 0.45); b.s.mood = Math.min(1, b.s.mood + 0.45)
      a.bubble = { text: '贴紧点就不冷啦', t: 2.3 }; b.bubble = { text: '好暖和～', t: 2.2 }
      w.emit('heart', (a.x + b.x) / 2, a.y - a.r, 0, -24, 3, a)
      w.ev('eco.winter_huddle', [a, b], `天寒地冻，${nm(a)}和${nm(b)}毛茸茸地挤成一团互相取暖`, { from: a, emoji: '🫂' })
    },
  },
]
