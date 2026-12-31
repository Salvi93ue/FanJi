// 凡几 · 扩展接触反应规则库（100+ 条全网热梗、萌宠、美食、民俗国风与生活方式趣味反应）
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
  calmB?: boolean
  msg: (a: Ent, b: Ent) => string
}

const mk = (s: SimpleRuleSpec): Rule => ({
  id: s.id,
  name: s.name,
  hint: s.hint,
  cd: s.cd ?? 140,
  a: s.a,
  b: s.b,
  run: (a: Ent, b: Ent, w: World) => {
    a.s.mood = Math.min(1, a.s.mood + 0.45)
    b.s.mood = Math.min(1, b.s.mood + 0.45)
    if (s.calmB) { b.sadCloud = false; b.s.scared = 0 }
    if (s.bubbleA) a.bubble = { text: s.bubbleA, t: 2.3 }
    if (s.bubbleB) b.bubble = { text: s.bubbleB, t: 2.3 }
    if (s.hopA && a.c.move !== 'static') { a.vy = -88; a.falling = true }
    if (s.hopB && b.c.move !== 'static') { b.vy = -88; b.falling = true }
    if (s.particle) {
      for (let i = 0; i < 3; i++) {
        w.emit(s.particle, (a.x + b.x) / 2 + (w.rnd() - 0.5) * 24, Math.min(a.y, b.y) - 24, (w.rnd() - 0.5) * 40, -32 - w.rnd() * 20, 3, a)
      }
    }
    w.ev(s.id, [a, b], s.msg(a, b), { from: a, emoji: s.emoji })
  },
})

export const EXTRA_RULES: Rule[] = [
  // ==================== 1. 奶龙 & 奶蛙 & 牛来 & 胆子肥嘟嘟 & 蒜鸟 ====================
  mk({ id: 'meme.nailong_frog', name: '奶蛙进化', hint: '奶龙 ＋ 青蛙', a: T('nailong'), b: T('frog', 'naiwa'), emoji: '🐸', bubbleA: '怎么变成奶蛙了！', bubbleB: '呱！抽象顶流', particle: 'magic', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}和${nm(b)}撞了个满怀，现场触发赛博二创「奶蛙进化」` }),
  mk({ id: 'meme.nailong_food', name: '奶龙干饭', hint: '奶龙 ＋ 甜品/奶茶/美食', a: T('nailong'), b: T('cake', 'candy', 'milktea_cup', 'hotpot_pot', 'tanghulu_skewer', 'western_food'), emoji: '🍰', bubbleA: '真香！炫一口', particle: 'heart', hopA: true, msg: (a, b) => `${nm(a)}抱着${nm(b)}两眼放光，圆滚滚的小肚子又鼓了一圈` }),
  mk({ id: 'meme.nailong_fire', name: '奶龙喷火', hint: '奶龙 ＋ 火/灯/烟花', a: T('nailong'), b: T('fire', 'candle', 'lantern', 'firework'), emoji: '🔥', bubbleA: '嗷呜喷个小火苗', particle: 'spark', msg: (a, b) => `${nm(a)}学着大龙对着${nm(b)}鼓腮吹气，蹦出一串暖黄小火花` }),
  mk({ id: 'meme.nailong_pet', name: '奶式家族贴贴', hint: '奶龙 ＋ 猫/狗/兔/鼠', a: T('nailong'), b: T('cat', 'dog', 'rabbit', 'shushu', 'linedog'), emoji: '💛', bubbleA: '都归奶式家族！', particle: 'heart', msg: (a, b) => `${nm(a)}热情地蹭了蹭${nm(b)}，纸庭瞬间暖呼呼一片` }),
  mk({ id: 'meme.naiwa_music', name: '奶蛙蹦迪', hint: '奶蛙 ＋ 音乐/黑胶', a: T('naiwa'), b: T('music', 'vinyl_player', 'chinese_lute'), emoji: '🎵', bubbleA: '立牌出动！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}听见${nm(b)}的节拍，凸着大眼睛原地跳起抽象校园舞` }),
  mk({ id: 'meme.naiwa_rain', name: '奶蛙听雨', hint: '奶蛙 ＋ 雨/云/荷花', a: T('naiwa'), b: T('rain', 'raincloud', 'lotus'), emoji: '🌧️', bubbleA: '呱呱太爽啦', particle: 'bubble', hopA: true, msg: (a, b) => `${nm(a)}蹲在${nm(b)}旁呱呱欢唱，把阴沉天色都唱笑了` }),
  mk({ id: 'meme.niulai_luck', name: '牛来好彩头', hint: '牛来 ＋ 招财猫/锦鲤/财神', a: T('niulai'), b: T('maneki', 'big_koi', 'koi', 'folk_lucky', 'clover'), emoji: '🐂', bubbleA: '牛来！好彩头！', bubbleB: '双倍欧气！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}与${nm(b)}喜气相逢，满纸庭都在喊「牛来！好运来！」` }),
  mk({ id: 'meme.niulai_cuipi', name: '牛气续命', hint: '牛来 ＋ 打工人/动物', a: T('niulai'), b: T('cuipi', 'malou', 'shushu'), emoji: '🔥', bubbleA: '牛来罩你！', bubbleB: '瞬间满血！', particle: 'light', calmB: true, msg: (a, b) => `${nm(a)}甩着红围巾冲到${nm(b)}身边，送上一波满满的牛气好彩头` }),
  mk({ id: 'meme.niulai_grass', name: '牛来吃草', hint: '牛来 ＋ 青草/水果', a: T('niulai'), b: T('grass', 'apple', 'fruit_basket'), emoji: '🌿', bubbleA: '干饭牛来！', particle: 'scent', msg: (a, b) => `${nm(a)}大口嚼着${nm(b)}，牛角都亮得发金光` }),
  mk({ id: 'meme.feidudu_brave', name: '胆子肥嘟嘟', hint: '胆子肥嘟嘟 ＋ 雷/火/老虎/狮子', a: T('feidudu'), b: T('electric', 'fire', 'tiger', 'lion', 'wolf', 'dino'), emoji: '🦘', bubbleA: '胆子肥嘟嘟怕啥！', bubbleB: '这袋鼠真敢！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}面对${nm(b)}丝毫不怂，圆滚滚地挺起肚兜：你的胆子真是肥嘟嘟的！` }),
  mk({ id: 'meme.feidudu_cheer', name: '肥嘟嘟撑腰', hint: '胆子肥嘟嘟 ＋ 胆小/鼠鼠/脆皮', a: T('feidudu'), b: T('shushu', 'rabbit', 'cuipi', 'timid'), emoji: '💪', bubbleA: '别怕我罩你！', bubbleB: '胆子变肥了！', particle: 'heart', calmB: true, msg: (a, b) => `${nm(a)}拍着胖肚兜给${nm(b)}壮胆，${nm(b)}瞬间觉得自己也敢上台了` }),
  mk({ id: 'meme.feidudu_sweet', name: '肥嘟嘟加餐', hint: '胆子肥嘟嘟 ＋ 甜品/奶茶', a: T('feidudu'), b: T('cake', 'milktea_cup', 'tanghulu_skewer', 'candy'), emoji: '🧋', bubbleA: '再胖一圈！', particle: 'heart', msg: (a, b) => `${nm(a)}把${nm(b)}揣进小肚兜，笑得圆润又得意` }),
  mk({ id: 'meme.garlicbird_peace', name: '蒜鸟劝和', hint: '蒜鸟 ＋ 生气/雷/火/动物', a: T('garlicbird'), b: (e) => has(e, 'angry') || has(e, 'fire') || has(e, 'electric') || (ANIMAL(e) && e.s.mood < 0), emoji: '🕊️', bubbleA: '蒜鸟蒜鸟都不容易', bubbleB: '好吧不气了', particle: 'petal', calmB: true, msg: (a, b) => `${nm(a)}摇摇晃晃凑到${nm(b)}跟前软声劝道：「蒜鸟蒜鸟，都不容易」，火气立刻消了` }),
  mk({ id: 'meme.garlicbird_bird', name: '蒜鸟聊闲天', hint: '蒜鸟 ＋ 鸟类', a: T('garlicbird'), b: T('bird', 'sparrow', 'pigeon', 'duck', 'penguin'), emoji: '🐦', bubbleA: '今天也蒜鸟～', particle: 'heart', msg: (a, b) => `${nm(a)}和${nm(b)}并排蹲在纸庭聊天，头顶小绿芽跟着一晃一晃` }),

  // ==================== 2. 电子木鱼 & 丝瓜汤 & 高雅人士 & 手搓 & 电子布洛芬 ====================
  mk({ id: 'meme.muyu_merit', name: '功德加一', hint: '电子木鱼 ＋ 任意生灵', a: T('muyu'), b: ANIMAL, emoji: '🪵', bubbleA: '笃！功德 +1', bubbleB: '心静了！', particle: 'magic', calmB: true, msg: (a, b) => `${nm(b)}轻轻敲了一下${nm(a)}，「笃」一声飘出一朵金光：功德 +1` }),
  mk({ id: 'meme.muyu_cuipi', name: '赛博禅修', hint: '电子木鱼 ＋ 脆皮/吗喽/鼠鼠', a: T('muyu'), b: T('cuipi', 'malou', 'shushu'), emoji: '✨', bubbleA: '功德 +99', bubbleB: '不内耗了！', particle: 'light', calmB: true, msg: (a, b) => `${nm(b)}对着${nm(a)}连敲三下，烦恼清零，赛博功德暴涨` }),
  mk({ id: 'meme.muyu_luck', name: '功德招福', hint: '电子木鱼 ＋ 锦鲤/招财猫/财神', a: T('muyu'), b: T('big_koi', 'maneki', 'folk_lucky'), emoji: '🪷', bubbleA: '福慧双增', particle: 'magic', msg: (a, b) => `${nm(a)}清脆作响，${nm(b)}绕着金光转了一圈，福气拉满` }),
  mk({ id: 'meme.loofah_cool', name: '喝碗丝瓜汤', hint: '丝瓜汤 ＋ 脆皮/火/生气/热', a: T('loofah_soup'), b: (e) => any(e, 'cuipi', 'fire', 'hotpot_pot', 'angry') || ANIMAL(e), emoji: '🥣', bubbleA: '降降火～', bubbleB: '真清甜！', particle: 'scent', calmB: true, msg: (a, b) => `${nm(b)}端起热乎清甜的${nm(a)}抿了一口，肝火全消，整个人都舒坦了` }),
  mk({ id: 'meme.penguin_dance', name: '高雅企鹅舞', hint: '高雅人士企鹅 ＋ 音乐/黑胶/茶', a: T('highbrow_penguin'), b: T('music', 'vinyl_player', 'chinese_lute', 'tea_house', 'coffee_roast'), emoji: '🐧', bubbleA: '优雅，太优雅了', particle: 'light', hopA: true, msg: (a, b) => `${nm(a)}伴着${nm(b)}背起小手跳起高雅企鹅舞，从从容容游刃有余` }),
  mk({ id: 'meme.penguin_friend', name: '淡人社交', hint: '高雅人士企鹅 ＋ 企鹅/水豚/蒜鸟', a: T('highbrow_penguin'), b: T('penguin', 'capybara', 'garlicbird'), emoji: '🎩', bubbleA: '淡淡的就很美', particle: 'petal', msg: (a, b) => `${nm(a)}和${nm(b)}礼貌颔首，默契维持着最舒服的松弛感社交距离` }),
  mk({ id: 'meme.handcraft_magic', name: '古法手搓', hint: '手搓 ＋ 礼物/花/折鹤/瓷器', a: T('handcraft'), b: T('gift', 'flower', 'crane', 'porcelain_vase', 'jade_pendant', 'oil_parasol'), emoji: '🎨', bubbleA: '纯古法手搓！', particle: 'magic', msg: (a, b) => `一双巧手将${nm(a)}与${nm(b)}细致拼接，古法手作散出温润光泽` }),
  mk({ id: 'meme.handcraft_pet', name: '手搓小玩偶', hint: '手搓 ＋ 动物', a: T('handcraft'), b: ANIMAL, emoji: '🧶', bubbleB: '给我织的小围巾？', particle: 'heart', msg: (a, b) => `${nm(a)}飞针走线，转眼给${nm(b)}手搓出一件软绵绵的迷你小配饰` }),
  mk({ id: 'meme.cyber_med_heal', name: '电子布洛芬起效', hint: '电子布洛芬 ＋ 脆皮/打工人/难过', a: T('cyber_med'), b: (e) => any(e, 'cuipi', 'malou', 'shushu') || (ANIMAL(e) && e.s.mood < 0.2), emoji: '💊', bubbleA: '情绪回血 +100%', bubbleB: '活过来了！', particle: 'heart', calmB: true, msg: (a, b) => `${nm(a)}化作温柔暖光裹住${nm(b)}，像睡了个好觉一样原地满血复活` }),
  mk({ id: 'meme.cyber_med_any', name: '松弛感传染', hint: '电子布洛芬/松弛感 ＋ 任意生灵', a: T('cyber_med'), b: ANIMAL, emoji: '🌿', bubbleA: '不烧心～慢慢来', particle: 'petal', calmB: true, msg: (a, b) => `${nm(b)}沾上了${nm(a)}的松弛感，走路都变得轻快自在` }),

  // ==================== 3. 线条小狗 & 乌萨奇 & 露比 & 吗喽 & 鼠鼠 & 哈基米 & 一二布布 ====================
  mk({ id: 'meme.linedog_pair', name: '线条小狗贴贴', hint: '线条小狗 ＋ 线条小狗/小狗', a: T('linedog'), b: T('linedog', 'dog', 'puppy'), emoji: '🐶', bubbleA: '贴贴！', bubbleB: '最喜欢你啦！', particle: 'heart', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}和${nm(b)}脑袋碰脑袋疯狂摇尾巴，头顶冒出一串粉红小爱心` }),
  mk({ id: 'meme.linedog_bubu', name: '情侣表情包联动', hint: '线条小狗 ＋ 一二布布', a: T('linedog'), b: T('yierbubu'), emoji: '💞', bubbleA: '梦幻联动！', bubbleB: '一起贴贴！', particle: 'heart', msg: (a, b) => `${nm(a)}拉着${nm(b)}手牵手转圈圈，情侣表情包天团在纸庭梦幻联动` }),
  mk({ id: 'meme.linedog_gift', name: '叼花送你', hint: '线条小狗 ＋ 花/礼物/心', a: T('linedog'), b: T('flower', 'rose', 'botany_bloom', 'gift', 'heart'), emoji: '💐', bubbleA: '送给你！', particle: 'petal', msg: (a, b) => `${nm(a)}兴冲冲叼起${nm(b)}奔向纸庭中央，尾巴摇成了小螺旋桨` }),
  mk({ id: 'meme.usagi_yaha', name: '呀哈蹦高', hint: '乌萨奇/吉伊 ＋ 美食/甜品/奶茶', a: T('usagi'), b: T('cake', 'candy', 'milktea_cup', 'noodle_bowl', 'western_food', 'fruit_basket'), emoji: '🐰', bubbleA: '呀哈——！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}看见${nm(b)}立刻高喊一声「呀哈！」，耳朵一竖蹦得老高` }),
  mk({ id: 'meme.usagi_star', name: '讨伐星光', hint: '乌萨奇/吉伊 ＋ 星星/月亮/流星', a: T('usagi'), b: T('star', 'moon', 'meteor_wish'), emoji: '⭐', bubbleA: '乌拉拉呀哈！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}举起小短手追着${nm(b)}一路小跑，身后撒下一串亮晶晶的星粉` }),
  mk({ id: 'meme.usagi_friend', name: '三小只贴贴', hint: '乌萨奇/吉伊 ＋ 兔子/小猫/三丽鸥', a: T('usagi'), b: T('rabbit', 'cat', 'sanrio', 'loopy'), emoji: '🍡', bubbleA: '软乎乎！', particle: 'heart', msg: (a, b) => `${nm(a)}和${nm(b)}像两颗糯米团子一样挤在一起，软萌得让人心化` }),
  mk({ id: 'meme.loopy_camera', name: '女明星营业', hint: '露比 ＋ 相机/花/星星', a: T('loopy'), b: T('camera', 'flower', 'star', 'botany_bloom'), emoji: '📸', bubbleA: '女明星微笑😊', particle: 'light', msg: (a, b) => `${nm(a)}对着${nm(b)}摆出标准女明星营业微笑，镜头感瞬间拉满` }),
  mk({ id: 'meme.loopy_cuipi', name: '早八露比上线', hint: '露比 ＋ 早八/咖啡/奶茶', a: T('loopy'), b: T('cuipi', 'coffee', 'coffee_roast', 'milktea_cup'), emoji: '☕', bubbleA: '微笑面对早八', particle: 'scent', msg: (a, b) => `${nm(a)}捧着${nm(b)}露出礼貌又不失坚强的微笑，陪你撑过漫长早八` }),
  mk({ id: 'meme.malou_banana', name: '吗喽炫蕉', hint: '吗喽 ＋ 香蕉/水果', a: T('malou'), b: T('banana', 'fruit_basket', 'apple'), emoji: '🍌', bubbleA: '吗喽满血啦！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}一把抱住${nm(b)}连翻三个跟头，打工人疲惫瞬间清零` }),
  mk({ id: 'meme.malou_offwork', name: '下班吗喽狂喜', hint: '吗喽 ＋ 脆皮/下班/奶茶/火锅', a: T('malou'), b: T('cuipi', 'milktea_cup', 'hotpot_pot', 'night_market'), emoji: '🎉', bubbleA: '下班啦冲呀！', bubbleB: '走起走起！', particle: 'spark', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}和${nm(b)}一拍即合，欢呼着冲向快乐下班夜生活` }),
  mk({ id: 'meme.shushu_hoard', name: '鼠鼠疯狂囤粮', hint: '鼠鼠 ＋ 坚果/芝士/零食/甜品', a: T('shushu'), b: T('nut', 'cheese', 'candy', 'cookie', 'bread', 'cake'), emoji: '🐹', bubbleA: '腮帮子塞满啦', particle: 'heart', msg: (a, b) => `${nm(a)}把${nm(b)}一点点塞进鼓鼓的腮帮子，躲在角落幸福地啃起来` }),
  mk({ id: 'meme.shushu_warm', name: '社恐鼠鼠探头', hint: '鼠鼠 ＋ 枕头/灯/猫/狗', a: T('shushu'), b: T('pillow', 'cozy_home', 'lantern', 'linedog', 'cat'), emoji: '🫂', bubbleA: '那我蹭蹭…', particle: 'heart', calmB: true, msg: (a, b) => `原本缩在角落的${nm(a)}小心翼翼探出头，挨着暖烘烘的${nm(b)}安下心来` }),
  mk({ id: 'meme.hakimi_sing', name: '哈基米开唱', hint: '哈基米/猫meme ＋ 音乐/黑胶/蜂蜜', a: T('hakimi'), b: T('music', 'vinyl_player', 'honey', 'chinese_lute'), emoji: '🎶', bubbleA: '曼波！哈基米～', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}伴着${nm(b)}摇晃小脑袋唱起魔性小曲，整座纸庭都跟着踩点` }),
  mk({ id: 'meme.hakimi_cat', name: '猫meme剧场', hint: '哈基米 ＋ 猫/鱼/萌宠', a: T('hakimi'), b: T('cat', 'kitten', 'fish', 'rare_pets'), emoji: '🐱', bubbleA: '嚼嚼嚼～', bubbleB: '喵呜！', particle: 'heart', msg: (a, b) => `${nm(a)}和${nm(b)}在纸庭演起无声猫meme小剧场，可爱得让人嘴角上扬` }),
  mk({ id: 'meme.yierbubu_sweet', name: '熊熊分甜食', hint: '一二布布 ＋ 蜂蜜/蛋糕/奶茶', a: T('yierbubu'), b: T('honey', 'cake', 'milktea_cup', 'western_food', 'icecream'), emoji: '🧸', bubbleA: '第一口给你！', particle: 'heart', msg: (a, b) => `${nm(a)}把${nm(b)}里最甜的那一口让给了身旁的小伙伴，甜度直接超标` }),
  mk({ id: 'meme.sanrio_dream', name: '梦幻星光茶会', hint: '三丽鸥系 ＋ 彩虹/星星/甜品/花', a: T('sanrio'), b: T('rainbow', 'star', 'cake', 'western_food', 'botany_bloom'), emoji: '🎀', bubbleA: '童话茶会开场！', particle: 'petal', msg: (a, b) => `${nm(a)}在${nm(b)}旁铺开蕾丝小桌布，办了一场闪闪发光的童话下午茶` }),
  mk({ id: 'meme.ggbond_hero', name: '童年男神罩你', hint: '猪猪侠/童年系 ＋ 雷/暗/动物', a: T('ggbond'), b: (e) => any(e, 'electric', 'wolf', 'cuipi', 'shushu') || ANIMAL(e), emoji: '🦸', bubbleA: '有我男神在别怕！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}帅气叉腰挡在${nm(b)}身前，熟悉的童年BGM仿佛在耳边响起` }),

  // ==================== 4. 招财猫 & 锦鲤 & 财神 & 流星雨 ====================
  mk({ id: 'lucky.maneki_koi', name: '欧皇双倍暴击', hint: '招财猫 ＋ 锦鲤', a: T('maneki'), b: T('big_koi', 'koi'), emoji: '🧧', bubbleA: '招财进宝！', bubbleB: '锦鲤附体！', particle: 'magic', msg: (a, b) => `${nm(a)}拼命摇起小金爪，${nm(b)}凌空跃起，纸庭下起一场金色好运雨` }),
  mk({ id: 'lucky.maneki_human', name: '招财猫送喜', hint: '招财猫 ＋ 人/脆皮/动物', a: T('maneki'), b: T('cuipi', 'human', 'malou', 'shushu'), emoji: '🪙', bubbleA: '暴富暴富！', bubbleB: '接好运！', particle: 'spark', msg: (a, b) => `${nm(a)}对着${nm(b)}连招三下手，叮当一声掉出一枚亮闪闪的好运金币` }),
  mk({ id: 'lucky.koi_water', name: '鲤跃龙门', hint: '大锦鲤 ＋ 水/荷花/桥/灯塔', a: T('big_koi'), b: T('lotus', 'wave', 'sea_lighthouse', 'boat'), emoji: '🎏', bubbleA: '一跃成龙！', particle: 'bubble', hopA: true, msg: (a, b) => `${nm(a)}在${nm(b)}间凌空画出一道绯红弧线，水花里全是顺遂的好兆头` }),
  mk({ id: 'lucky.koi_wish', name: '转发锦鲤灵验', hint: '大锦鲤 ＋ 星星/信/人', a: T('big_koi'), b: T('star', 'envelope', 'cuipi', 'campus_life'), emoji: '✨', bubbleA: '逢考必过！', bubbleB: '接住欧气！', particle: 'magic', msg: (a, b) => `${nm(a)}绕着${nm(b)}游了三圈，把「水逆退散、万事胜意」悄悄盖上了印` }),
  mk({ id: 'lucky.folk_feast', name: '迎财神贺岁', hint: '财神/红包 ＋ 人/动物/灯笼', a: T('folk_lucky'), b: (e) => any(e, 'cuipi', 'lantern', 'hanfu_culture', 'maneki') || ANIMAL(e), emoji: '🧧', bubbleA: '大吉大利！', particle: 'spark', msg: (a, b) => `${nm(a)}喜气洋洋地落在${nm(b)}怀里，爆出一蓬喜庆的红金礼花` }),
  mk({ id: 'lucky.meteor_all', name: '星雨同愿', hint: '流星雨 ＋ 动物/人/帐篷', a: T('meteor_wish'), b: (e) => any(e, 'camping_tent', 'ferris_wheel', 'cuipi') || ANIMAL(e), emoji: '🌠', bubbleB: '快许愿！', particle: 'light', calmB: true, msg: (a, b) => `${nm(a)}拖着长长银尾掠过头顶，${nm(b)}立刻闭眼许下一个滚烫心愿` }),

  // ==================== 5. 奶茶 & 火锅 & 糖葫芦 & 嗦粉 & 海鲜 & 西点 ====================
  mk({ id: 'food.milktea_cuipi', name: '全糖去冰续命', hint: '珍珠奶茶 ＋ 脆皮/打工人/吗喽', a: T('milktea_cup'), b: T('cuipi', 'malou', 'shushu', 'campus_life'), emoji: '🧋', bubbleB: '一口回魂！', particle: 'heart', calmB: true, msg: (a, b) => `${nm(b)}猛吸一大口${nm(a)}，Q弹黑糖珍珠瞬间把疲惫统统赶跑` }),
  mk({ id: 'food.milktea_ice', name: '冰爽三分糖', hint: '珍珠奶茶 ＋ 冰/雪/企鹅', a: T('milktea_cup'), b: T('ice', 'snow', 'penguin'), emoji: '🧊', bubbleA: '少冰三分糖～', particle: 'bubble', msg: (a, b) => `${nm(b)}往${nm(a)}里添了两块清凉碎冰，一口下去清爽直冲天灵盖` }),
  mk({ id: 'food.hotpot_winter', name: '雪夜围炉涮锅', hint: '鸳鸯火锅 ＋ 雪/冰/冬衣', a: T('hotpot_pot'), b: T('snow', 'ice', 'scarf', 'scarf2', 'camping_tent'), emoji: '🍲', bubbleA: '咕嘟咕嘟冒泡啦', particle: 'scent', msg: (a, b) => `窗外飘着${nm(b)}，屋里${nm(a)}红白翻滚热气腾腾，幸福感溢满纸庭` }),
  mk({ id: 'food.hotpot_party', name: '深夜放毒局', hint: '鸳鸯火锅 ＋ 小龙虾/烤串/奶茶', a: T('hotpot_pot'), b: T('seafood_feast', 'tanghulu_skewer', 'milktea_cup', 'noodle_bowl'), emoji: '🌶️', bubbleA: '夜宵天花板！', particle: 'scent', msg: (a, b) => `${nm(a)}配${nm(b)}，满纸庭飘起让人把持不住的深夜烟火香味` }),
  mk({ id: 'food.hotpot_animal', name: '围坐炫火锅', hint: '鸳鸯火锅 ＋ 动物/人', a: T('hotpot_pot'), b: ANIMAL, emoji: '🥢', bubbleB: '毛肚七上八下！', particle: 'scent', msg: (a, b) => `${nm(b)}举着小筷子守在${nm(a)}旁，吃得鼻尖冒汗眉开眼笑` }),
  mk({ id: 'food.tanghulu_winter', name: '脆甜童年味', hint: '冰糖葫芦 ＋ 雪/夜市/人/动物', a: T('tanghulu_skewer'), b: (e) => any(e, 'snow', 'night_market', 'cuipi') || ANIMAL(e), emoji: '🍡', bubbleB: '咔嚓好脆甜！', particle: 'heart', msg: (a, b) => `${nm(b)}咬下一颗晶莹剔透的${nm(a)}，酸甜脆响勾起了童年冬日的笑声` }),
  mk({ id: 'food.noodle_warm', name: '快乐嗦粉时刻', hint: '螺蛳粉/拉面 ＋ 人/动物/茶', a: T('noodle_bowl'), b: (e) => any(e, 'cuipi', 'tea_house', 'milktea_cup') || ANIMAL(e), emoji: '🍜', bubbleB: '嗦一口太香了！', particle: 'scent', msg: (a, b) => `${nm(b)}对着热气袅袅的${nm(a)}呼噜呼噜嗦了一大口，整个人都被治愈了` }),
  mk({ id: 'food.seafood_night', name: '大排档剥虾', hint: '小龙虾/海鲜 ＋ 夜市/人/猫', a: T('seafood_feast'), b: (e) => any(e, 'night_market', 'cuipi', 'cat', 'hakimi') || ANIMAL(e), emoji: '🦞', bubbleB: '剥虾绝配！', particle: 'scent', msg: (a, b) => `晚风吹过，${nm(b)}围在${nm(a)}旁剥得停不下来，满庭都是夏夜的快乐` }),
  mk({ id: 'food.western_coffee', name: '精致下午茶', hint: '西点甜品 ＋ 咖啡/手冲/茶', a: T('western_food'), b: T('coffee', 'coffee_roast', 'tea', 'tea_house'), emoji: '🥐', bubbleA: '三点一刻下午茶', particle: 'scent', msg: (a, b) => `${nm(a)}与${nm(b)}凑成一桌精致下午茶，连阳光都在纸面上慢了下来` }),
  mk({ id: 'food.coffee_awake', name: '早八强行开机', hint: '手冲咖啡 ＋ 脆皮/打工人/早八', a: T('coffee_roast'), b: T('cuipi', 'malou', 'campus_life', 'game_pad'), emoji: '☕', bubbleB: '电量恢复 100%！', particle: 'spark', msg: (a, b) => `${nm(b)}灌下一杯香气醇厚的${nm(a)}，眼神立刻清澈，强行开机成功` }),
  mk({ id: 'food.teahouse_calm', name: '围炉煮茶慢聊', hint: '围炉煮茶 ＋ 桂花/银杏/书/猫', a: T('tea_house'), b: T('osmanthus', 'ginkgo', 'book', 'cat', 'porcelain_vase', 'chinese_lute'), emoji: '🍵', bubbleA: '茶烟袅袅～', particle: 'scent', calmB: true, msg: (a, b) => `${nm(a)}在炭火上咕嘟冒泡，${nm(b)}在一旁静静作伴，半日清闲胜十年` }),
  mk({ id: 'food.fruit_party', name: '爆汁水果派对', hint: '水果篮 ＋ 动物/蜜蜂/蝴蝶', a: T('fruit_basket'), b: (e) => any(e, 'bee', 'butterfly', 'nailong', 'usagi') || ANIMAL(e), emoji: '🍑', bubbleB: '好甜好多汁！', particle: 'scent', msg: (a, b) => `${nm(b)}滚进果香四溢的${nm(a)}里，吃得嘴角沾满甜甜的果汁` }),
  mk({ id: 'food.veggie_harvest', name: '田园鲜蔬丰收', hint: '田园蔬果 ＋ 兔子/火锅/土', a: T('veggie_garden'), b: T('rabbit', 'hotpot_pot', 'loofah_soup', 'rain'), emoji: '🌽', bubbleA: '鲜嫩上市！', particle: 'petal', msg: (a, b) => `沾着晨露的${nm(a)}遇上${nm(b)}，散发出一股让人安心的田园清香` }),

  // ==================== 6. 麻将 & 黑胶 & 沙漏 & 热气球 & 摩天轮 & 灯塔 & 露营 & 滑板 & 游戏 ====================
  mk({ id: 'fun.mahjong_luck', name: '杠上开花', hint: '麻将 ＋ 招财猫/锦鲤/财神', a: T('mahjong_tile'), b: T('maneki', 'big_koi', 'folk_lucky', 'niulai'), emoji: '🀄', bubbleA: '清一色自摸！', particle: 'spark', msg: (a, b) => `${nm(b)}给${nm(a)}吹了一口仙气，当场摸出一张红中，杠上开花满堂彩！` }),
  mk({ id: 'fun.mahjong_table', name: '血战到底', hint: '麻将 ＋ 动物/人', a: T('mahjong_tile'), b: ANIMAL, emoji: '🎲', bubbleB: '碰！胡啦！', particle: 'spark', msg: (a, b) => `${nm(b)}兴致勃勃凑到${nm(a)}旁，哗啦啦洗牌声里笑得前仰后合` }),
  mk({ id: 'fun.vinyl_rain', name: '雨夜黑胶白噪音', hint: '黑胶唱片 ＋ 雨/云/窗/茶', a: T('vinyl_player'), b: T('rain', 'raincloud', 'tea_house', 'coffee_roast', 'cozy_home'), emoji: '💿', bubbleA: '沙沙黑胶声…', particle: 'light', calmB: true, msg: (a, b) => `唱针轻轻落下，${nm(a)}伴着${nm(b)}流淌出温柔的复古旋律` }),
  mk({ id: 'fun.vinyl_dance', name: '随乐摇摆', hint: '黑胶唱片 ＋ 动物/人', a: T('vinyl_player'), b: ANIMAL, emoji: '🎧', bubbleB: '这首单曲循环！', particle: 'heart', hopB: true, msg: (a, b) => `${nm(b)}戴上耳机沉浸在${nm(a)}的节拍里，跟着旋律左右轻晃` }),
  mk({ id: 'fun.hourglass_book', name: '慢时光流沙', hint: '沙漏 ＋ 书/信/校园', a: T('hourglass_time'), b: T('book', 'envelope', 'campus_life', 'tea_house'), emoji: '⏳', bubbleA: '慢慢来不着急', particle: 'light', msg: (a, b) => `${nm(a)}里金色细沙缓缓流下，陪着${nm(b)}留住一段安静好时光` }),
  mk({ id: 'fun.hotair_wind', name: '乘风看云海', hint: '热气球 ＋ 风/云/太阳/彩虹', a: T('hotair_balloon'), b: T('wind_src', 'cloud', 'sun', 'rainbow'), emoji: '🎈', bubbleA: '飞向云端啦！', particle: 'light', msg: (a, b) => `${nm(a)}借着${nm(b)}缓缓升空，彩色球囊在纸庭天际画出一道浪漫剪影` }),
  mk({ id: 'fun.hotair_ride', name: '热气球奇旅', hint: '热气球 ＋ 小动物/人', a: T('hotair_balloon'), b: ANIMAL, emoji: '🌤️', bubbleB: '风景太美啦！', particle: 'heart', msg: (a, b) => `${nm(b)}探头爬进${nm(a)}的藤编吊篮，俯瞰整座纸庭的山川星河` }),
  mk({ id: 'fun.ferris_night', name: '摩天轮最高点', hint: '摩天轮 ＋ 星星/月亮/烟花/心', a: T('ferris_wheel'), b: T('star', 'moon', 'firework', 'heart', 'linedog', 'yierbubu'), emoji: '🎡', bubbleA: '转到最高点啦', particle: 'heart', msg: (a, b) => `${nm(a)}载着${nm(b)}缓缓升到星光最高点，整座夜空仿佛都为此刻静止` }),
  mk({ id: 'fun.lighthouse_sea', name: '守望灯塔引航', hint: '灯塔 ＋ 海浪/船/鲸鱼/星星', a: T('sea_lighthouse'), b: T('wave', 'boat', 'whale', 'star', 'raincloud'), emoji: '🗼', bubbleA: '为你亮着灯', particle: 'light', calmB: true, msg: (a, b) => `${nm(a)}顶层琉璃室亮起暖光，穿过风浪温柔地为${nm(b)}照亮归途` }),
  mk({ id: 'fun.tent_star', name: '山野星空露营', hint: '露营帐篷 ＋ 星星/月亮/银河/流星', a: T('camping_tent'), b: T('star', 'moon', 'milkyway', 'meteor_wish', 'cosmos_deep'), emoji: '⛺', bubbleA: '枕着星河入眠', particle: 'light', msg: (a, b) => `${nm(a)}在${nm(b)}下点起暖黄串灯，山风轻拂，连梦都带着青草香` }),
  mk({ id: 'fun.tent_fire', name: '篝火露营夜', hint: '露营帐篷 ＋ 火/烤串/吉他', a: T('camping_tent'), b: T('fire', 'tanghulu_skewer', 'guitar', 'animal'), emoji: '🏕️', bubbleA: '围炉夜话～', particle: 'spark', msg: (a, b) => `${nm(a)}旁支起温暖小火堆，${nm(b)}围坐听歌烤棉花糖，笑声飘很远` }),
  mk({ id: 'fun.skate_fast', name: '贴地飞行刷街', hint: '滑板 ＋ 动物/人/风', a: T('sport_skate'), b: (e) => any(e, 'wind_src', 'cuipi') || ANIMAL(e), emoji: '🛹', bubbleB: '追风少年！', particle: 'spark', hopB: true, msg: (a, b) => `${nm(b)}一脚踩上${nm(a)}呼啸掠过纸庭，帅气带起一阵清风` }),
  mk({ id: 'fun.gamepad_play', name: '快乐开黑局', hint: '游戏手柄 ＋ 脆皮/动物/人', a: T('game_pad'), b: (e) => any(e, 'cuipi', 'malou', 'shushu') || ANIMAL(e), emoji: '🎮', bubbleB: '再来亿把！', particle: 'spark', msg: (a, b) => `${nm(b)}握紧${nm(a)}全神贯注搓起连招，一举拿下全场最佳` }),

  // ==================== 7. 新中式国风 & 民俗非遗 & 名胜山河 ====================
  mk({ id: 'guofeng.parasol_rain', name: '江南烟雨撑伞', hint: '油纸伞 ＋ 雨/荷花/船', a: T('oil_parasol'), b: T('rain', 'raincloud', 'lotus', 'boat'), emoji: '☂️', bubbleA: '烟雨入江南', particle: 'petal', calmB: true, msg: (a, b) => `${nm(a)}在${nm(b)}里悠悠撑开，伞骨滴落的水珠像一首江南小诗` }),
  mk({ id: 'guofeng.parasol_hanfu', name: '国风游园惊艳', hint: '油纸伞 ＋ 汉服/灯笼/花', a: T('oil_parasol'), b: T('hanfu_culture', 'lantern', 'sakura', 'botany_bloom', 'jade_pendant'), emoji: '🏮', bubbleA: '衣袂翩翩～', particle: 'petal', msg: (a, b) => `${nm(a)}与${nm(b)}相映成趣，宛如从古画长卷里缓步走出的游园雅客` }),
  mk({ id: 'guofeng.lute_moon', name: '月下抚琴清音', hint: '琵琶/古筝 ＋ 月亮/竹/风/茶', a: T('chinese_lute'), b: T('moon', 'bamboo', 'wind_src', 'tea_house', 'porcelain_vase'), emoji: '🪕', bubbleA: '高山流水遇知音', particle: 'magic', calmB: true, msg: (a, b) => `${nm(a)}在${nm(b)}下轻拨一弦，清越古音荡开，满纸庭都静了下来` }),
  mk({ id: 'guofeng.lute_bird', name: '百鸟朝凤', hint: '琵琶/古筝 ＋ 鸟类/凤凰/纸鹤', a: T('chinese_lute'), b: T('bird', 'phoenix', 'crane', 'garlicbird'), emoji: '🎼', bubbleB: '跟着和鸣！', particle: 'petal', msg: (a, b) => `${nm(a)}奏起清雅古调，${nm(b)}翩翩落在一旁清脆和鸣` }),
  mk({ id: 'guofeng.vase_flower', name: '青花瓶插雅花', hint: '青花瓷 ＋ 花/梅/竹/桃', a: T('porcelain_vase'), b: T('flower', 'sakura', 'botany_bloom', 'rose', 'lotus', 'bamboo'), emoji: '🏺', bubbleA: '瓶花清供', particle: 'petal', msg: (a, b) => `几枝清雅的${nm(b)}斜斜插进${nm(a)}，瞬间点亮了整张宣纸书案` }),
  mk({ id: 'guofeng.jade_glow', name: '温润佩玉护平安', hint: '玉佩/翡翠 ＋ 太阳/月/人/动物', a: T('jade_pendant'), b: (e) => any(e, 'sun', 'moon', 'cuipi', 'hanfu_culture') || ANIMAL(e), emoji: '🟢', bubbleA: '岁岁平安', particle: 'magic', calmB: true, msg: (a, b) => `${nm(a)}在光影下泛起温润翠光，静静护佑着身旁的${nm(b)}顺遂安康` }),
  mk({ id: 'guofeng.landmark_cloud', name: '千里江山如画', hint: '中华名胜 ＋ 云/日/月/鹤/船', a: T('china_landmarks'), b: T('cloud', 'sun', 'moon', 'crane', 'boat', 'hotair_balloon'), emoji: '🏔️', bubbleA: '山河远阔', particle: 'light', msg: (a, b) => `${nm(b)}悠悠掠过壮美的${nm(a)}，宛如一幅活过来的千里江山图` }),
  mk({ id: 'guofeng.hanfu_night', name: '鱼龙舞灯夜游', hint: '汉服/鱼灯/打铁花 ＋ 灯笼/夜市/烟花', a: T('hanfu_culture'), b: T('lantern', 'night_market', 'firework', 'moon', 'star'), emoji: '🐉', bubbleA: '一夜鱼龙舞！', particle: 'spark', msg: (a, b) => `${nm(a)}映着${nm(b)}流光溢彩，东风夜放花千树，热闹非凡` }),
  mk({ id: 'guofeng.market_lively', name: '烟火气最抚人心', hint: '夜市 ＋ 人/动物/美食', a: T('night_market'), b: (e) => any(e, 'cuipi', 'tanghulu_skewer', 'hotpot_pot', 'seafood_feast') || ANIMAL(e), emoji: '🏮', bubbleB: '人间烟火太治愈！', particle: 'light', msg: (a, b) => `${nm(b)}一头扎进灯火通明的${nm(a)}，暖黄灯笼与美食香气让人流连忘返` }),

  // ==================== 8. 萌宠、野兽、花草、节气、星空、居家、校园 ====================
  mk({ id: 'life.rarepet_cuddle', name: '毛孩子贴贴', hint: '品种萌宠 ＋ 猫/狗/人', a: T('rare_pets'), b: T('cat', 'dog', 'linedog', 'hakimi', 'cuipi'), emoji: '🐾', bubbleA: '呼噜呼噜～', particle: 'heart', msg: (a, b) => `软乎乎的${nm(a)}凑过去蹭蹭${nm(b)}，毛茸茸的治愈力直接拉满` }),
  mk({ id: 'life.wildcute_snow', name: '高原萌兽巡山', hint: '雪豹/藏狐/兔狲 ＋ 雪/山/树', a: T('wild_cute'), b: T('snow', 'mountain', 'china_landmarks', 'pine', 'tree'), emoji: '🐆', bubbleA: '巡视我的江山', particle: 'light', msg: (a, b) => `${nm(a)}端坐在${nm(b)}上踩着毛茸茸的大尾巴，淡定巡视着纸庭风光` }),
  mk({ id: 'life.wildcute_friend', name: '动物城奇遇', hint: '野生萌兽 ＋ 动物', a: T('wild_cute'), b: ANIMAL, emoji: '🦊', bubbleA: '新朋友你好！', particle: 'heart', msg: (a, b) => `${nm(a)}好奇地歪头打量${nm(b)}，两只跨界小伙伴立刻玩到了一起` }),
  mk({ id: 'life.botany_butterfly', name: '花海寻芳', hint: '花海植物 ＋ 蝴蝶/蜜蜂/风', a: T('botany_bloom'), b: T('butterfly', 'bee', 'wind_src', 'rain'), emoji: '🌸', bubbleA: '满庭花香～', particle: 'petal', msg: (a, b) => `${nm(b)}轻盈掠过盛放的${nm(a)}，卷起一阵沁人心脾的缤纷花瓣雨` }),
  mk({ id: 'life.potted_grow', name: '绿植向阳抽芽', hint: '盆栽多肉 ＋ 太阳/雨/灯', a: T('green_potted'), b: T('sun', 'rain', 'cozy_home', 'lantern'), emoji: '🪴', bubbleA: '又冒新叶子啦！', particle: 'petal', msg: (a, b) => `沐浴着${nm(b)}，${nm(a)}悄悄舒展开一片油亮翠绿的新芽` }),
  mk({ id: 'life.solar_poetic', name: '四时流转诗意', hint: '二十四节气 ＋ 花/雪/雨/月/茶', a: T('solar_terms'), b: T('flower', 'botany_bloom', 'snow', 'rain', 'moon', 'tea_house'), emoji: '🎋', bubbleA: '顺应四时～', particle: 'petal', msg: (a, b) => `${nm(a)}的风轻拂过${nm(b)}，节气更迭里藏着东方最温柔的浪漫` }),
  mk({ id: 'life.cosmos_voyage', name: '星际奇观漫游', hint: '极光/星云/空间站 ＋ 火箭/星星/鲸鱼', a: T('cosmos_deep'), b: T('rocket', 'star', 'whale', 'meteor_wish', 'moon'), emoji: '🌌', bubbleA: '跨越光年遇见你', particle: 'magic', msg: (a, b) => `${nm(b)}划过绚丽的${nm(a)}，宇宙级浪漫在宣纸夜空中静静铺展` }),
  mk({ id: 'life.cozyhome_rest', name: '回家躺平回血', hint: '居家好物 ＋ 脆皮/打工人/猫/动物', a: T('cozy_home'), b: (e) => any(e, 'cuipi', 'malou', 'shushu', 'cat') || ANIMAL(e), emoji: '🛋️', bubbleB: '回家太舒服啦！', particle: 'heart', calmB: true, msg: (a, b) => `${nm(b)}陷进暖融融的${nm(a)}里卸下一身疲惫，安心享受独处慢时光` }),
  mk({ id: 'life.campus_dream', name: '上岸圆梦喜讯', hint: '校园/通知书 ＋ 人/锦鲤/猫头鹰/纸鹤', a: T('campus_life'), b: T('cuipi', 'big_koi', 'owl', 'crane', 'folk_lucky'), emoji: '🎓', bubbleA: '高分上岸！', bubbleB: '恭喜圆梦！', particle: 'spark', msg: (a, b) => `${nm(a)}与${nm(b)}相遇闪耀金光，所有的挑灯夜读都换来了满意答卷` }),
  mk({ id: 'life.campus_youth', name: '青春校园晚风', hint: '校园 ＋ 自行车/风/夕阳/吉他', a: T('campus_life'), b: T('bike', 'wind_src', 'sun', 'guitar', 'vinyl_player'), emoji: '🚲', bubbleA: '永远热泪盈眶', particle: 'petal', msg: (a, b) => `${nm(b)}穿过记忆里的${nm(a)}，晚风里全是少年时代闪闪发光的夏天` }),

  // ==================== 9. 跨界趣味彩蛋连锁（提升两两组合惊喜感） ====================
  mk({ id: 'cross.meme_tea', name: '全网热梗下午茶', hint: '热门萌梗 ＋ 奶茶/围炉煮茶', a: T('meme'), b: T('milktea_cup', 'tea_house', 'coffee_roast'), emoji: '🧋', bubbleA: '干杯！快乐加倍', particle: 'heart', msg: (a, b) => `${nm(a)}举起${nm(b)}和纸庭伙伴碰了个杯，烦恼统统退散` }),
  mk({ id: 'cross.meme_photo', name: '表情包合影', hint: '热门萌梗 ＋ 相机/明信片', a: T('meme'), b: T('camera', 'envelope', 'book'), emoji: '📷', bubbleA: '茄子！存进表情包', particle: 'light', msg: (a, b) => `${nm(a)}对着${nm(b)}定格下一张绝版可爱表情包，笑着收藏进回忆里` }),
  mk({ id: 'cross.meme_camp', name: '萌宠露营团建', hint: '热门萌梗 ＋ 露营/摩天轮/热气球', a: T('meme'), b: T('camping_tent', 'ferris_wheel', 'hotair_balloon', 'night_market'), emoji: '🎡', bubbleA: '今天去团建！', particle: 'spark', hopA: true, msg: (a, b) => `${nm(a)}拉着小伙伴们在${nm(b)}开启欢乐大团建，笑声传遍纸庭` }),
  mk({ id: 'cross.meme_guofeng', name: '萌梗穿国风', hint: '热门萌梗 ＋ 油纸伞/汉服/玉佩', a: T('meme'), b: T('oil_parasol', 'hanfu_culture', 'jade_pendant', 'chinese_lute'), emoji: '🏮', bubbleA: '新中式萌神！', particle: 'petal', msg: (a, b) => `${nm(a)}配上雅致的${nm(b)}，意外解锁超绝反差萌的新中式造型` }),
  mk({ id: 'cross.meme_cosmos', name: '热梗冲出银河', hint: '热门萌梗 ＋ 火箭/极光/流星雨', a: T('meme'), b: T('rocket', 'cosmos_deep', 'meteor_wish'), emoji: '🚀', bubbleA: '向星河出发！', particle: 'magic', hopA: true, msg: (a, b) => `${nm(a)}乘着${nm(b)}冲向浩瀚星海，把快乐广播到全宇宙` }),
  mk({ id: 'cross.food_landmark', name: '舌尖上的旅行', hint: '中华美食 ＋ 名胜山河', a: T('hotpot_pot', 'noodle_bowl', 'tanghulu_skewer', 'seafood_feast'), b: T('china_landmarks', 'train'), emoji: '🗺️', bubbleA: '为了这口也值了！', particle: 'scent', msg: (a, b) => `奔赴${nm(b)}打卡地道${nm(a)}，风景与美味双向奔赴` }),
  mk({ id: 'cross.sport_drink', name: '运动补水回血', hint: '滑板运动 ＋ 奶茶/果篮/水', a: T('sport_skate'), b: T('milktea_cup', 'fruit_basket', 'tea_house'), emoji: '💦', bubbleA: '畅快流汗！', particle: 'bubble', msg: (a, b) => `玩完${nm(a)}酣畅淋漓，来一口冰爽的${nm(b)}简直神清气爽` }),
  mk({ id: 'cross.home_pet', name: '宅家云吸宠', hint: '居家好物 ＋ 品种萌宠/猫/狗', a: T('cozy_home'), b: T('rare_pets', 'linedog', 'hakimi', 'yierbubu'), emoji: '🏠', bubbleB: '陪你宅家～', particle: 'heart', msg: (a, b) => `${nm(b)}蜷在暖暖的${nm(a)}旁打起呼噜，宅家时光幸福得不想出门` }),
  mk({ id: 'cross.art_season', name: '非遗入四时', hint: '手搓/青花瓷 ＋ 二十四节气', a: T('handcraft', 'porcelain_vase', 'oil_parasol'), b: T('solar_terms', 'botany_bloom'), emoji: '🎐', bubbleA: '匠心映四时', particle: 'petal', msg: (a, b) => `${nm(a)}映照着${nm(b)}的细腻光色，每道折痕都藏着慢下来的仪式感` }),
  mk({ id: 'cross.music_night', name: '晚风音乐会', hint: '黑胶/古琴 ＋ 摩天轮/灯塔/夜市', a: T('vinyl_player', 'chinese_lute'), b: T('ferris_wheel', 'sea_lighthouse', 'night_market', 'camping_tent'), emoji: '🎵', bubbleA: '晚风与歌声', particle: 'light', msg: (a, b) => `${nm(a)}的旋律随着晚风飘过${nm(b)}，整座纸庭变成了一场温柔露天音乐会` }),
  mk({ id: 'cross.lucky_study', name: '锦鲤附体稳过', hint: '财神/招财猫/木鱼 ＋ 校园/书', a: T('folk_lucky', 'maneki', 'muyu'), b: T('campus_life', 'book', 'hourglass_time'), emoji: '📚', bubbleA: '稳稳上岸！', particle: 'magic', msg: (a, b) => `${nm(a)}默默守在${nm(b)}旁加持buff，复习效率翻倍、好运自然来` }),
  mk({ id: 'cross.pet_park', name: '公园二十分钟', hint: '绿植/花海 ＋ 脆皮/打工人/动物', a: T('green_potted', 'botany_bloom', 'tree', 'grass'), b: T('cuipi', 'malou', 'shushu', 'loopy'), emoji: '🌳', bubbleB: '公园20分钟真香！', particle: 'petal', calmB: true, msg: (a, b) => `${nm(b)}在${nm(a)}旁发呆晒了二十分钟太阳，班味瞬间清空，能量满格` }),
  mk({ id: 'cross.sweet_hug', name: '甜食治愈不开心', hint: '蛋糕/西点/水果 ＋ 难过/焦虑的', a: T('western_food', 'fruit_basket', 'milktea_cup', 'tanghulu_skewer'), b: (e) => ANIMAL(e) && (e.s.mood < 0 || e.sadCloud), emoji: '🍓', bubbleB: '吃点甜的好多啦', particle: 'heart', calmB: true, msg: (a, b) => `${nm(b)}尝了一口香甜的${nm(a)}，头顶的小乌云一下子就被甜散了` }),
  mk({ id: 'cross.letter_far', name: '跨越山海寄给你', hint: '信封/沙漏 ＋ 名胜/热气球/灯塔', a: T('envelope', 'hourglass_time'), b: T('china_landmarks', 'hotair_balloon', 'sea_lighthouse', 'train'), emoji: '📮', bubbleA: '见字如面～', particle: 'heart', msg: (a, b) => `${nm(a)}翻越${nm(b)}准时抵达，折痕里封存着最真挚的思念` }),
  mk({ id: 'cross.meme_pair', name: '热梗世纪同框', hint: '热门萌梗 ＋ 热门萌梗', a: T('meme'), b: T('meme'), cd: 180, emoji: '🤣', bubbleA: '哈哈你也来啦！', bubbleB: '世纪同框！', particle: 'spark', hopA: true, hopB: true, msg: (a, b) => `${nm(a)}与${nm(b)}在纸庭世纪同框，弹幕刷满「梦幻联动哈哈哈哈」` }),
]
