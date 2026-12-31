// 凡几 · 扩展接触反应规则库（高浓度鲜活热梗、萌宠、美食、国风与生活方式，拒绝千篇一律模板）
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

interface SimpleRuleSpec {
  id: string
  name: string
  hint: string
  cd?: number
  a: (e: Ent) => boolean
  b: (e: Ent) => boolean
  emoji: string
  bubbleA?: string
  bubbleB?: string
  particle?: 'heart' | 'magic' | 'spark' | 'light' | 'scent' | 'petal' | 'bubble'
  hopA?: boolean
  hopB?: boolean
  fleeA?: boolean
  fleeB?: boolean
  calmB?: boolean
  msg: (a: Ent, b: Ent) => string
}

const mk = (s: SimpleRuleSpec): Rule => ({
  id: s.id,
  name: s.name,
  hint: s.hint,
  cd: s.cd ?? 135,
  a: s.a,
  b: s.b,
  run: (a: Ent, b: Ent, w: World) => {
    a.s.mood = Math.min(1, a.s.mood + 0.45)
    b.s.mood = Math.min(1, b.s.mood + 0.45)
    if (s.calmB) { b.sadCloud = false; b.s.scared = 0 }
    if (s.bubbleA) a.bubble = { text: s.bubbleA, t: 2.6 }
    if (s.bubbleB) b.bubble = { text: s.bubbleB, t: 2.6 }
    if (s.hopA && a.c.move !== 'static') { a.vy = -96; a.falling = true }
    if (s.hopB && b.c.move !== 'static') { b.vy = -96; b.falling = true }
    if (s.fleeA && a.c.move !== 'static') { a.tx = a.x + (a.x < b.x ? -220 : 220); a.vy = -70; a.falling = true }
    if (s.fleeB && b.c.move !== 'static') { b.tx = b.x + (b.x < a.x ? -220 : 220); b.vy = -70; b.falling = true }
    if (s.particle) {
      for (let i = 0; i < 3; i++) {
        w.emit(s.particle, (a.x + b.x) / 2 + (w.rnd() - 0.5) * 24, Math.min(a.y, b.y) - 24, (w.rnd() - 0.5) * 40, -32 - w.rnd() * 20, 3, a)
      }
    }
    w.ev(s.id, [a, b], s.msg(a, b), { from: a, emoji: s.emoji })
  },
})

export const EXTRA_RULES: Rule[] = [
  // ==================== 1. 奶龙 & 奶蛙 & 牛来 & 胆子肥嘟嘟 & 蒜鸟 & 丝瓜汤 ====================
  mk({ id: 'meme.nailong_naiwa', name: '我是奶龙你别过来', hint: '奶龙 ＋ 奶蛙', a: T('nailong'), b: T('naiwa'), emoji: '🐸', bubbleA: '别过来AI缝合怪！', bubbleB: '呱！我才是正统！', particle: 'spark', fleeA: true, hopB: true, msg: (a, b) => `${nm(a)}看见凸眼梨形身材的${nm(b)}吓得倒退三步，${nm(b)}在原地癫狂大笑` }),
  mk({ id: 'meme.nailong_frog', name: '奶蛙诞生现场', hint: '奶龙 ＋ 青蛙', a: T('nailong'), b: T('frog'), emoji: '🧪', bubbleA: '怎么提示词跑偏了', bubbleB: '呱，我也黄了！', particle: 'magic', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}和${nm(b)}不小心撞到一块儿，现场复刻全网爆火的「奶蛙诞生」事故` }),
  mk({ id: 'meme.nailong_self', name: '我才是奶龙', hint: '奶龙 ＋ 奶龙/脆皮/人', a: T('nailong'), b: T('nailong', 'cuipi', 'human'), emoji: '🦖', bubbleA: '我是奶龙！', bubbleB: '我才是奶龙！', particle: 'spark', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}指着${nm(b)}大喊「我是奶龙！」，${nm(b)}不甘示弱回吼「我才是奶龙！」` }),
  mk({ id: 'meme.nailong_food', name: '奶龙暴风吸入', hint: '奶龙 ＋ 甜品/奶茶/火锅', a: T('nailong'), b: T('cake', 'candy', 'milktea_cup', 'hotpot_pot', 'tanghulu_skewer', 'western_food'), emoji: '🍰', bubbleA: '大肚皮还能炫！', particle: 'scent', hopA: true, msg: (a, b) => `${nm(a)}两眼放光扑向${nm(b)}，duangduang的圆肚子立刻又膨大一圈` }),
  mk({ id: 'meme.nailong_fire', name: '奶龙假装喷火', hint: '奶龙 ＋ 火/灯/烟花', a: T('nailong'), b: T('fire', 'candle', 'lantern', 'firework'), emoji: '🔥', bubbleA: '咳咳，喷个小火星', particle: 'spark', msg: (a, b) => `${nm(a)}鼓起腮帮子对着${nm(b)}学霸王龙喷火，结果只噗出一串奶黄色小火星` }),
  mk({ id: 'meme.naiwa_music', name: '校园立牌蹦迪', hint: '奶蛙 ＋ 音乐/黑胶', a: T('naiwa'), b: T('music', 'vinyl_player', 'chinese_lute'), emoji: '🎵', bubbleA: '奶蛙学期末满分！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}听见${nm(b)}的BGM，举起细胳膊跳起抽象校园立牌舞` }),
  mk({ id: 'meme.naiwa_muyu', name: '笑一下功德减一', hint: '奶蛙 ＋ 电子木鱼', a: T('naiwa'), b: T('muyu'), emoji: '🪵', bubbleA: '哈哈哈哈哈呱！', bubbleB: '功德-1，快补敲！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}长相过于抽象把路人逗笑，${nm(b)}疯狂自敲三下：功德-1，快补回来！` }),
  mk({ id: 'meme.niulai_luck', name: '牛来满屏飘红', hint: '牛来 ＋ 招财猫/锦鲤/财神', a: T('niulai'), b: T('maneki', 'big_koi', 'koi', 'folk_lucky', 'coin'), emoji: '🐂', bubbleA: '牛来！满屏飘红！', bubbleB: '好彩头接住了！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}顶着红围巾冲向${nm(b)}，喜气洋洋高喊「牛来！今年一定牛气冲天！」` }),
  mk({ id: 'meme.niulai_cuipi', name: '牛来给打工人打气', hint: '牛来 ＋ 脆皮/吗喽/鼠鼠', a: T('niulai'), b: T('cuipi', 'malou', 'shushu'), emoji: '🔥', bubbleA: '牛来罩着你！', bubbleB: '谢谢牛哥！', particle: 'light', calmB: true, msg: (a, b) => `${nm(a)}迈着六亲不认的步伐撞进${nm(b)}怀里，强行塞给对方一波顶级好彩头` }),
  mk({ id: 'meme.feidudu_brave', name: '胆子真是肥嘟嘟的', hint: '胆子肥嘟嘟 ＋ 雷/火/老虎/狮子/狼', a: T('feidudu'), b: T('electric', 'fire', 'tiger', 'lion', 'wolf', 'dino'), emoji: '🦘', bubbleA: '你胆子真是肥嘟嘟的！', bubbleB: '这胖袋鼠怎么不怕我？', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}直面凶猛的${nm(b)}非但不跑，还挺起胖肚兜叉腰：你胆子真是肥嘟嘟的！` }),
  mk({ id: 'meme.feidudu_msg', name: '已读不回胆子肥', hint: '胆子肥嘟嘟 ＋ 信/手机/人', a: T('feidudu'), b: T('envelope', 'phone', 'cuipi', 'human'), emoji: '📱', bubbleA: '敢已读不回？胆子肥嘟嘟！', bubbleB: '这就回这就回！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}跳到${nm(b)}面前疯狂拍肚兜质问：「敢已读不回？你的胆子真是肥嘟嘟的！」` }),
  mk({ id: 'meme.feidudu_cheer', name: '胖袋鼠给你壮胆', hint: '胆子肥嘟嘟 ＋ 鼠鼠/兔子/胆小', a: T('feidudu'), b: T('shushu', 'rabbit', 'timid'), emoji: '💪', bubbleA: '跟我一起鼓气！', bubbleB: '我胆子也变肥了！', particle: 'heart', calmB: true, msg: (a, b) => `${nm(a)}把胆小的${nm(b)}塞进暖烘烘的肚兜里，带它绕场巡游一圈瞬间不怂了` }),
  mk({ id: 'meme.garlicbird_peace', name: '蒜鸟蒜鸟都不容易', hint: '蒜鸟 ＋ 生气/雷/火/猛兽', a: T('garlicbird'), b: (e) => has(e, 'angry') || has(e, 'fire') || has(e, 'electric') || has(e, 'tiger') || has(e, 'wolf') || (ANIMAL(e) && e.s.mood < 0), emoji: '🕊️', bubbleA: '蒜鸟蒜鸟，都不容易～', bubbleB: '行吧，算了算了', particle: 'petal', calmB: true, msg: (a, b) => `${nm(a)}迈着外八字摇到${nm(b)}跟前软绵绵一嗓子：「蒜鸟蒜鸟，都不容易」，瞬间把火气劝没了` }),
  mk({ id: 'meme.garlicbird_chat', name: '武汉蒜鸟茶话会', hint: '蒜鸟 ＋ 鸟/热干面/茶', a: T('garlicbird'), b: T('bird', 'noodle_bowl', 'tea_house'), emoji: '🐦', bubbleA: '莫急，先过个早～', particle: 'scent', msg: (a, b) => `${nm(a)}蹲在${nm(b)}边上晃着头顶小绿芽，慢悠悠劝全庭放下内耗` }),
  mk({ id: 'meme.loofah_cool', name: '你肝火太旺喝碗丝瓜汤', hint: '丝瓜汤 ＋ 脆皮/火/火锅/生气', a: T('loofah_soup'), b: (e) => any(e, 'cuipi', 'fire', 'hotpot_pot', 'angry', 'malou') || (ANIMAL(e) && e.s.mood < 0), emoji: '🥣', bubbleA: '肝火太旺！喝碗丝瓜汤！', bubbleB: '妈我真没生气…好喝！', particle: 'scent', calmB: true, msg: (a, b) => `${nm(a)}热腾腾递到${nm(b)}嘴边：「我看你肝火太旺了，赶紧喝碗丝瓜汤降降火！」` }),

  // ==================== 2. 电子木鱼 & 高雅人士 & 手搓 & 疯狂星期四 & 脆皮/淡人 ====================
  mk({ id: 'meme.muyu_merit', name: '赛博敲木鱼功德加一', hint: '电子木鱼 ＋ 任意生灵', a: T('muyu'), b: ANIMAL, emoji: '🪵', bubbleA: '笃！功德 +1', bubbleB: '原谅全世界3秒', particle: 'magic', calmB: true, msg: (a, b) => `${nm(b)}面无表情猛戳${nm(a)}，「笃笃笃」飘起三朵金字：功德 +1 +1 +1` }),
  mk({ id: 'meme.muyu_cuipi', name: '期末考前狂敲木鱼', hint: '电子木鱼 ＋ 脆皮/校园/书', a: T('muyu'), b: T('cuipi', 'campus_life', 'book', 'exam'), emoji: '📿', bubbleA: '功德 +999 稳过！', bubbleB: '临时抱佛脚真香', particle: 'light', calmB: true, msg: (a, b) => `${nm(b)}对着${nm(a)}双手合十疯狂连点，赛博功德直接拉满祈求高分飘过` }),
  mk({ id: 'meme.penguin_dance', name: '高雅人士企鹅舞', hint: '高雅人士企鹅 ＋ 音乐/黑胶/咖啡', a: T('highbrow_penguin'), b: T('music', 'vinyl_player', 'chinese_lute', 'coffee_roast', 'tea_house'), emoji: '🐧', bubbleA: '如何呢，又能怎？', particle: 'light', hopA: true, msg: (a, b) => `${nm(a)}闻着${nm(b)}背起双手优雅摇摆：从从容容游刃有余，优雅永不过时` }),
  mk({ id: 'meme.penguin_capy', name: '淡人峰会', hint: '高雅人士企鹅 ＋ 水豚/蒜鸟', a: T('highbrow_penguin'), b: T('capybara', 'garlicbird', 'penguin'), emoji: '🎩', bubbleA: '淡淡的就很体面', bubbleB: '天塌了先泡澡', particle: 'petal', msg: (a, b) => `${nm(a)}与${nm(b)}隔着两步远礼貌点头，完美演绎「淡人社交」最高礼仪` }),
  mk({ id: 'meme.handcraft_magic', name: '纯古法手搓活人感', hint: '手搓 ＋ 火箭/木鱼/礼物/瓷器', a: T('handcraft'), b: T('rocket', 'muyu', 'gift', 'porcelain_vase', 'jade_pendant', 'oil_parasol'), emoji: '🎨', bubbleA: '纯古法手搓！零添加！', particle: 'magic', msg: (a, b) => `一双巧手把${nm(b)}拆了又叠，主打一个「纯古法手搓」的满满活人感` }),
  mk({ id: 'meme.crazy_thu', name: '疯狂星期四V我50', hint: '西餐炸鸡 ＋ 脆皮/打工人/吗喽', a: T('western_food'), b: T('cuipi', 'malou', 'shushu', 'human'), emoji: '🍗', bubbleA: '疯狂星期四！V我50！', bubbleB: '今天到底星期几？', particle: 'scent', hopB: true, msg: (a, b) => `${nm(a)}突然弹出一段深情文学，最后图穷匕见对${nm(b)}喊出：「今天疯狂星期四，V我50！」` }),
  mk({ id: 'meme.cuipi_grass', name: '世界是个草台班子', hint: '脆皮大学生 ＋ 书/电脑/闹钟', a: T('cuipi'), b: T('book', 'game_pad', 'clock', 'keyboard'), emoji: '💻', bubbleA: '世界就是个草台班子', particle: 'spark', msg: (a, b) => `${nm(a)}盯着${nm(b)}大彻大悟：「想开点，世界本来就是个巨大的草台班子！」` }),
  mk({ id: 'meme.cuipi_park', name: '公园二十分钟去班味', hint: '脆皮/打工人 ＋ 树/草/花', a: T('cuipi', 'malou'), b: T('tree', 'grass', 'botany_bloom', 'green_potted'), emoji: '🌳', bubbleA: '抱树去班味！', particle: 'petal', calmB: true, msg: (a, b) => `${nm(a)}抱住${nm(b)}深呼吸二十分钟，一身浓郁班味立刻散得干干净净` }),
  mk({ id: 'meme.cuipi_coffee', name: '早C晚A脆皮续命', hint: '脆皮/打工人 ＋ 咖啡/奶茶', a: T('cuipi', 'malou'), b: T('coffee', 'coffee_roast', 'milktea_cup', 'milktea'), emoji: '☕', bubbleA: '全糖去冰强行开机！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}一口闷下${nm(b)}，干涸的眼睛瞬间恢复神采：脆皮大学生又活过来了！` }),
  mk({ id: 'meme.cyber_med_heal', name: '电子布洛芬起效', hint: '电子布洛芬 ＋ 脆皮/鼠鼠/难过', a: T('cyber_med'), b: (e) => any(e, 'cuipi', 'malou', 'shushu') || (ANIMAL(e) && e.s.mood < 0.2), emoji: '💊', bubbleA: '电子止痛药生效中', bubbleB: '瞬间不烧心了！', particle: 'heart', calmB: true, msg: (a, b) => `${nm(a)}温柔贴近${nm(b)}，像睡了个自然醒的午觉，烦躁情绪一键清零` }),

  // ==================== 3. 哈基米 / 吗喽 / 鼠鼠 / 乌萨奇 / 露比 / 线条小狗 / 一二布布 / 猪猪侠 ====================
  mk({ id: 'meme.hakimi_mambo', name: '曼波哈基米南北绿豆', hint: '哈基米/猫meme ＋ 音乐/黑胶/蜂蜜', a: T('hakimi'), b: T('music', 'vinyl_player', 'honey', 'chinese_lute', 'nailong'), emoji: '🎶', bubbleA: '曼波！哈基米南北绿豆！', bubbleB: '脑子里循环停不下来！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}摇着圆脑袋对着${nm(b)}唱起「曼波～哈基米南北绿豆」，魔性旋律席卷全场` }),
  mk({ id: 'meme.hakimi_cat', name: '新鲜哥嚼嚼猫剧场', hint: '哈基米 ＋ 猫/小鱼干/奶', a: T('hakimi'), b: T('cat', 'kitten', 'fish', 'fishfood', 'rare_pets'), emoji: '🐱', bubbleA: '嚼嚼嚼…新鲜！', bubbleB: '喵呜（礼貌点头）', particle: 'heart', msg: (a, b) => `${nm(a)}和${nm(b)}面对面疯狂嚼空气，演起零台词高能猫meme小剧场` }),
  mk({ id: 'meme.malou_morning', name: '吗喽的命也是命', hint: '吗喽 ＋ 闹钟/早八/咖啡', a: T('malou'), b: T('clock', 'cuipi', 'coffee', 'campus_life'), emoji: '🐒', bubbleA: '吗喽的命也是命！', bubbleB: '再睡五分钟嘛', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}听见${nm(b)}瞬间弹射起飞，挠着头哀嚎：「一睁眼就是早八，吗喽的命也是命啊！」` }),
  mk({ id: 'meme.malou_banana', name: '广西吗喽狂炫香蕉', hint: '吗喽 ＋ 香蕉/水果', a: T('malou'), b: T('banana', 'fruit_basket', 'apple'), emoji: '🍌', bubbleA: '炫口香蕉满血！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}一把抢过${nm(b)}原地连翻三个后空翻，下班快乐值直接顶格` }),
  mk({ id: 'meme.shushu_hide', name: '鼠鼠我呀真要躲了', hint: '鼠鼠 ＋ 猛兽/大动物/雷', a: T('shushu'), b: T('tiger', 'lion', 'wolf', 'cat', 'owl', 'electric'), emoji: '🐹', bubbleA: '鼠鼠我呀真要钻回去了', particle: 'bubble', fleeA: true, msg: (a, b) => `${nm(a)}远远瞅见威风凛凛的${nm(b)}，缩着脖子嗖一下窜去角落假装自己是块石头` }),
  mk({ id: 'meme.shushu_hoard', name: '鼠鼠腮帮子塞满粮', hint: '鼠鼠 ＋ 坚果/芝士/零食', a: T('shushu'), b: T('nut', 'cheese', 'candy', 'cookie', 'bread', 'cake'), emoji: '🧀', bubbleA: '先囤进腮帮子再说', particle: 'heart', msg: (a, b) => `${nm(a)}以每秒八下的手速把${nm(b)}全塞进腮帮子，圆得像颗毛茸茸的饭团` }),
  mk({ id: 'meme.usagi_yaha', name: '乌萨奇呀哈弹射', hint: '乌萨奇/吉伊 ＋ 美食/拉面/甜品', a: T('usagi'), b: T('cake', 'candy', 'milktea_cup', 'noodle_bowl', 'western_food', 'fruit_basket'), emoji: '🐰', bubbleA: '呀哈！乌拉！普鲁鲁！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}闻到${nm(b)}立刻发出震耳欲聋的「呀哈——！」，像弹簧一样蹦了半个屏幕高` }),
  mk({ id: 'meme.usagi_star', name: '五级除草证讨伐', hint: '乌萨奇/吉伊 ＋ 星星/草/虫', a: T('usagi'), b: T('star', 'grass', 'meteor_wish', 'moon'), emoji: '⭐', bubbleA: '乌拉拉讨伐成功！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}高举小短手绕着${nm(b)}疯狂打转，光速拔完一圈草顺手捡了满兜星粉` }),
  mk({ id: 'meme.loopy_smile', name: '露比微笑面对生活', hint: '露比 ＋ 早八/脆皮/闹钟/相机', a: T('loopy'), b: T('cuipi', 'clock', 'camera', 'campus_life'), emoji: '🦫', bubbleA: '好的收到，微笑面对：）', particle: 'light', msg: (a, b) => `${nm(a)}对着${nm(b)}扬起女明星同款三分礼貌七分无语的经典微笑` }),
  mk({ id: 'meme.linedog_pair', name: '线条小狗疯狂贴贴', hint: '线条小狗 ＋ 线条小狗/小狗', a: T('linedog'), b: T('linedog', 'dog', 'puppy'), emoji: '🐶', bubbleA: '贴贴贴贴贴贴！', bubbleB: '尾巴摇成电风扇啦！', particle: 'heart', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}和${nm(b)}脑门顶脑门原地转圈，两根小尾巴甩成了爱的螺旋桨` }),
  mk({ id: 'meme.linedog_gift', name: '小狗叼花奔向你', hint: '线条小狗 ＋ 花/信/礼物', a: T('linedog'), b: T('flower', 'rose', 'botany_bloom', 'gift', 'envelope'), emoji: '💐', bubbleA: '汪！快收下！', particle: 'petal', hopA: true, msg: (a, b) => `${nm(a)}屁颠屁颠叼着${nm(b)}满庭乱跑，非要塞进你手里才肯停下来` }),
  mk({ id: 'meme.yierbubu_hug', name: '一二布布揉脸抱抱', hint: '一二布布 ＋ 蜂蜜/蛋糕/一二布布', a: T('yierbubu'), b: T('yierbubu', 'honey', 'cake', 'milktea_cup', 'linedog'), emoji: '🧸', bubbleA: '揉揉圆圆小脸！', bubbleB: '第一口甜的给你！', particle: 'heart', msg: (a, b) => `${nm(a)}一把把${nm(b)}抱进怀里揉圆搓扁，空气里甜度瞬间爆表` }),
  mk({ id: 'meme.sanrio_tea', name: '三丽鸥午后茶会', hint: '三丽鸥系 ＋ 蛋糕/彩虹/花', a: T('sanrio'), b: T('rainbow', 'star', 'cake', 'western_food', 'botany_bloom'), emoji: '🎀', bubbleA: '蝴蝶结歪了帮我整整～', particle: 'petal', msg: (a, b) => `${nm(a)}在${nm(b)}旁摆开蕾丝茶具，把下午茶仪式感拉到了童话级别` }),
  mk({ id: 'meme.ggbond_mirror', name: '男神GG爆帅就完事', hint: '猪猪侠/童年系 ＋ 镜子/相机/灯', a: T('ggbond'), b: T('mirror', 'camera', 'lantern', 'sun'), emoji: '🕶️', bubbleA: '我男神GG爆就是帅！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}对着${nm(b)}甩头摆出经典男神姿势，墨镜一戴谁也不爱` }),
  mk({ id: 'meme.ggbond_hero', name: '童年男神挺身而出', hint: '猪猪侠/童年系 ＋ 猛兽/雷/火', a: T('ggbond'), b: T('tiger', 'wolf', 'electric', 'fire'), emoji: '🦸', bubbleA: '放着我来！降龙十巴掌！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}迎着${nm(b)}大步跨出，童年BGM瞬间响彻纸庭` }),

  // ==================== 4. 招财猫 / 锦鲤 / 财神 / 流星 / 美食 / 潮玩 / 国风 ====================
  mk({ id: 'lucky.maneki_koi', name: '欧皇附体双倍暴击', hint: '招财猫 ＋ 锦鲤', a: T('maneki'), b: T('big_koi', 'koi'), emoji: '🧧', bubbleA: '十连双金！', bubbleB: '水逆全退散！', particle: 'magic', msg: (a, b) => `${nm(a)}摇出残影，${nm(b)}凌空跃水，满纸庭撒下金灿灿的欧气雨` }),
  mk({ id: 'lucky.maneki_human', name: '招财猫发红包', hint: '招财猫 ＋ 脆皮/打工人/人', a: T('maneki'), b: T('cuipi', 'human', 'malou', 'shushu'), emoji: '🪙', bubbleA: '恭喜发财！', bubbleB: '谢谢猫老板！', particle: 'spark', msg: (a, b) => `${nm(a)}冲着${nm(b)}连招三下小爪子，叮当落下一枚闪闪发光的招财金币` }),
  mk({ id: 'lucky.koi_exam', name: '转发锦鲤逢考必过', hint: '大锦鲤 ＋ 校园/书/信', a: T('big_koi'), b: T('campus_life', 'book', 'envelope', 'cuipi'), emoji: '🎏', bubbleA: '逢考必过！稳上岸！', particle: 'magic', msg: (a, b) => `${nm(a)}绕着${nm(b)}游了整整三圈，盖上一枚「水逆退散·高分飘过」朱砂印` }),
  mk({ id: 'lucky.folk_feast', name: '五路财神驾到', hint: '财神/红包 ＋ 灯笼/汉服/人', a: T('folk_lucky'), b: T('lantern', 'hanfu_culture', 'cuipi', 'maneki'), emoji: '🧧', bubbleA: '手气最佳归你！', particle: 'spark', msg: (a, b) => `${nm(a)}踩着喜庆金光落在${nm(b)}身旁，噼里啪啦炸开一蓬红金彩纸` }),
  mk({ id: 'lucky.meteor_all', name: '流星划过快许愿', hint: '流星雨 ＋ 动物/帐篷/摩天轮', a: T('meteor_wish'), b: (e) => any(e, 'camping_tent', 'ferris_wheel', 'cuipi') || ANIMAL(e), emoji: '🌠', bubbleB: '闭眼许愿！', particle: 'light', calmB: true, msg: (a, b) => `${nm(a)}拖着银亮长尾划破天际，${nm(b)}赶忙合掌许下一个滚烫心愿` }),
  mk({ id: 'food.hotpot_winter', name: '雪夜围炉涮毛肚', hint: '鸳鸯火锅 ＋ 雪/冰/围巾', a: T('hotpot_pot'), b: T('snow', 'ice', 'scarf', 'scarf2', 'camping_tent'), emoji: '🍲', bubbleA: '毛肚七上八下！', particle: 'scent', msg: (a, b) => `外面飘着${nm(b)}，屋里${nm(a)}红白鸳鸯翻滚冒泡，热气把纸窗都熏暖了` }),
  mk({ id: 'food.hotpot_party', name: '深夜放毒夜宵局', hint: '鸳鸯火锅 ＋ 小龙虾/烤串/奶茶', a: T('hotpot_pot'), b: T('seafood_feast', 'tanghulu_skewer', 'milktea_cup', 'noodle_bowl'), emoji: '🌶️', bubbleA: '减肥明天再说！', particle: 'scent', msg: (a, b) => `${nm(a)}撞上${nm(b)}，十级深夜放毒香气瞬间攻陷整座纸庭` }),
  mk({ id: 'food.tanghulu_winter', name: '咔嚓脆甜糖葫芦', hint: '冰糖葫芦 ＋ 雪/夜市/人', a: T('tanghulu_skewer'), b: (e) => any(e, 'snow', 'night_market', 'cuipi') || ANIMAL(e), emoji: '🍡', bubbleB: '酸甜脆响太爽了', particle: 'heart', msg: (a, b) => `${nm(b)}咬开晶莹糖衣，${nm(a)}酸甜咔嚓的脆响一下子把人拉回童年冬天` }),
  mk({ id: 'food.noodle_warm', name: '快乐嗦粉续命', hint: '螺蛳粉/拉面 ＋ 人/茶/动物', a: T('noodle_bowl'), b: (e) => any(e, 'cuipi', 'tea_house', 'milktea_cup') || ANIMAL(e), emoji: '🍜', bubbleB: '加个炸蛋更绝！', particle: 'scent', msg: (a, b) => `${nm(b)}对着热腾腾的${nm(a)}呼噜呼噜嗦了一大口，嘴角扬得压不住` }),
  mk({ id: 'food.seafood_night', name: '夏夜大排档剥虾', hint: '小龙虾/海鲜 ＋ 夜市/猫/人', a: T('seafood_feast'), b: (e) => any(e, 'night_market', 'cuipi', 'cat', 'hakimi') || ANIMAL(e), emoji: '🦞', bubbleB: '十三香蒜蓉全都要！', particle: 'scent', msg: (a, b) => `晚风吹过，${nm(b)}围着${nm(a)}埋头猛剥，满纸庭都是热热闹闹的夏夜烟火气` }),
  mk({ id: 'food.teahouse_calm', name: '围炉煮茶慢半拍', hint: '围炉煮茶 ＋ 桂花/银杏/书/猫', a: T('tea_house'), b: T('osmanthus', 'ginkgo', 'book', 'cat', 'porcelain_vase', 'chinese_lute'), emoji: '🍵', bubbleA: '烤橘子配热茶～', particle: 'scent', calmB: true, msg: (a, b) => `${nm(a)}炭火微红，烤橘子焦香四溢，${nm(b)}静静趴在案边偷得浮生半日闲` }),
  mk({ id: 'fun.mahjong_luck', name: '清一色杠上开花', hint: '麻将 ＋ 招财猫/锦鲤/人', a: T('mahjong_tile'), b: T('maneki', 'big_koi', 'folk_lucky', 'niulai', 'cuipi'), emoji: '🀄', bubbleA: '杠上开花自摸！', bubbleB: '今天谁也别下桌！', particle: 'spark', msg: (a, b) => `${nm(b)}往${nm(a)}上吹了口仙气，反手摸起红中杠上开花，满堂喝彩` }),
  mk({ id: 'fun.vinyl_rain', name: '雨夜黑胶白噪音', hint: '黑胶唱片 ＋ 雨/云/茶/咖啡', a: T('vinyl_player'), b: T('rain', 'raincloud', 'tea_house', 'coffee_roast', 'cozy_home'), emoji: '💿', bubbleA: '唱针沙沙作响…', particle: 'light', calmB: true, msg: (a, b) => `黑胶唱针轻轻落下，${nm(a)}混着窗外${nm(b)}流淌出温柔的复古暖意` }),
  mk({ id: 'fun.hourglass_book', name: '慢时光流沙书笺', hint: '沙漏 ＋ 书/信/校园', a: T('hourglass_time'), b: T('book', 'envelope', 'campus_life', 'tea_house'), emoji: '⏳', bubbleA: '慢慢来，比较快', particle: 'light', msg: (a, b) => `${nm(a)}里金色细沙无声垂落，替${nm(b)}把这段安静时光妥帖收好` }),
  mk({ id: 'fun.hotair_wind', name: '热气球乘风看云', hint: '热气球 ＋ 风/云/太阳/彩虹', a: T('hotair_balloon'), b: T('wind_src', 'cloud', 'sun', 'rainbow'), emoji: '🎈', bubbleA: '飘到云海上面啦！', particle: 'light', msg: (a, b) => `${nm(a)}借着${nm(b)}缓缓升空，把远山和水面都收进脚下风景里` }),
  mk({ id: 'fun.ferris_night', name: '摩天轮最高点心动', hint: '摩天轮 ＋ 星星/月亮/烟花/心', a: T('ferris_wheel'), b: T('star', 'moon', 'firework', 'heart', 'linedog', 'yierbubu'), emoji: '🎡', bubbleA: '到达最高点啦', particle: 'heart', msg: (a, b) => `${nm(a)}载着${nm(b)}缓缓升到星光最高点，整片夜空都安静地亮着` }),
  mk({ id: 'fun.lighthouse_sea', name: '孤岛灯塔守望归舟', hint: '灯塔 ＋ 海浪/船/鲸鱼/乌云', a: T('sea_lighthouse'), b: T('wave', 'boat', 'whale', 'star', 'raincloud'), emoji: '🗼', bubbleA: '灯永远为你亮着', particle: 'light', calmB: true, msg: (a, b) => `${nm(a)}顶层灯室穿破风雾，稳稳照亮${nm(b)}前行的方向` }),
  mk({ id: 'fun.tent_star', name: '山野枕星露营', hint: '露营帐篷 ＋ 星星/月亮/流星/极光', a: T('camping_tent'), b: T('star', 'moon', 'milkyway', 'meteor_wish', 'cosmos_deep'), emoji: '⛺', bubbleA: '山风与星河皆入梦', particle: 'light', msg: (a, b) => `${nm(a)}在${nm(b)}下亮起暖黄营地串灯，松针和青草的味道随夜风飘进来` }),
  mk({ id: 'fun.skate_fast', name: '滑板贴地追风', hint: '滑板 ＋ 动物/人/风', a: T('sport_skate'), b: (e) => any(e, 'wind_src', 'cuipi') || ANIMAL(e), emoji: '🛹', bubbleB: '风声在耳边呼呼吹！', particle: 'spark', hopB: true, msg: (a, b) => `${nm(b)}一脚蹬上${nm(a)}刷街掠过纸庭，带起一阵畅快清风` }),
  mk({ id: 'fun.gamepad_play', name: '手柄开黑五杀局', hint: '游戏手柄 ＋ 脆皮/吗喽/鼠鼠', a: T('game_pad'), b: T('cuipi', 'malou', 'shushu', 'nailong'), emoji: '🎮', bubbleB: '再来亿把就睡！', particle: 'spark', msg: (a, b) => `${nm(b)}握紧${nm(a)}全神贯注搓起连招，一举拿下全场MVP` }),
  mk({ id: 'guofeng.parasol_rain', name: '江南烟雨油纸伞', hint: '油纸伞 ＋ 雨/荷花/船', a: T('oil_parasol'), b: T('rain', 'raincloud', 'lotus', 'boat'), emoji: '☂️', bubbleA: '烟雨入江南～', particle: 'petal', calmB: true, msg: (a, b) => `${nm(a)}在${nm(b)}中稳稳撑开，伞沿滚落的水珠敲出江南雨巷的节奏` }),
  mk({ id: 'guofeng.lute_moon', name: '月下抚琴高山流水', hint: '琵琶/古筝 ＋ 月亮/竹/风/茶', a: T('chinese_lute'), b: T('moon', 'bamboo', 'wind_src', 'tea_house', 'porcelain_vase'), emoji: '🪕', bubbleA: '高山流水遇知音', particle: 'magic', calmB: true, msg: (a, b) => `${nm(a)}在${nm(b)}下轻拨一弦，清越古音绕梁不绝，整座纸庭都静了下来` }),
  mk({ id: 'guofeng.vase_flower', name: '青花瓷瓶清供插花', hint: '青花瓷 ＋ 花/梅/竹/桃', a: T('porcelain_vase'), b: T('flower', 'sakura', 'botany_bloom', 'rose', 'lotus', 'bamboo'), emoji: '🏺', bubbleA: '一枝清供雅意足', particle: 'petal', msg: (a, b) => `斜插进${nm(a)}的${nm(b)}暗香浮动，把案头点缀得如宋画一般清雅` }),
  mk({ id: 'guofeng.jade_glow', name: '翡翠佩玉温润护安', hint: '玉佩/翡翠 ＋ 日/月/人/汉服', a: T('jade_pendant'), b: T('sun', 'moon', 'cuipi', 'hanfu_culture', 'oil_parasol'), emoji: '🟢', bubbleA: '岁岁常欢愉', particle: 'magic', calmB: true, msg: (a, b) => `${nm(a)}泛起温润翠光，如古人赠玉般默默护佑身旁的${nm(b)}平安顺遂` }),
  mk({ id: 'guofeng.landmark_cloud', name: '千里江山云霞图', hint: '中华名胜 ＋ 云/日/月/鹤/船', a: T('china_landmarks'), b: T('cloud', 'sun', 'moon', 'crane', 'boat', 'hotair_balloon'), emoji: '🏔️', bubbleA: '山河远阔人间值得', particle: 'light', msg: (a, b) => `${nm(b)}缓缓掠过壮美的${nm(a)}，仿佛一幅活过来的青绿山水长卷` }),
  mk({ id: 'guofeng.hanfu_night', name: '东风夜放鱼龙灯', hint: '汉服/鱼灯/打铁花 ＋ 灯笼/夜市/烟花', a: T('hanfu_culture'), b: T('lantern', 'night_market', 'firework', 'moon', 'star'), emoji: '🏮', bubbleA: '一夜鱼龙舞！', particle: 'spark', msg: (a, b) => `${nm(a)}映着${nm(b)}流光溢彩，漫天火树银花照亮纸庭长夜` }),
  mk({ id: 'life.cozyhome_rest', name: '回家躺平极速充能', hint: '居家好物 ＋ 脆皮/打工人/猫', a: T('cozy_home'), b: T('cuipi', 'malou', 'shushu', 'cat', 'rare_pets'), emoji: '🛋️', bubbleB: '回家躺着就是天堂', particle: 'heart', calmB: true, msg: (a, b) => `${nm(b)}一头栽进软乎乎的${nm(a)}里卸下防备，电格肉眼可见地往回涨` }),
  mk({ id: 'life.solar_poetic', name: '四时流转节气诗', hint: '二十四节气 ＋ 花/雪/雨/月/茶', a: T('solar_terms'), b: T('flower', 'botany_bloom', 'snow', 'rain', 'moon', 'tea_house'), emoji: '🎋', bubbleA: '顺应四时好风景', particle: 'petal', msg: (a, b) => `${nm(a)}的气息拂过${nm(b)}，节气更迭藏着中国人最细腻的时间浪漫` }),
  mk({ id: 'life.cosmos_voyage', name: '跨越光年星际奇观', hint: '极光/星云/空间站 ＋ 火箭/星星/鲸鱼', a: T('cosmos_deep'), b: T('rocket', 'star', 'whale', 'meteor_wish', 'moon'), emoji: '🌌', bubbleA: '向星辰大海出发', particle: 'magic', msg: (a, b) => `${nm(b)}跃入璀璨的${nm(a)}，把整片宣纸夜空染成流动的星海` }),
]
