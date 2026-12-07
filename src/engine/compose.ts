// 凡几 · 纸性引擎 · 组词造物（不依赖大模型）
// 1) 词典精确命中  2) 中心词在后：最长后缀作中心、前面的词作修饰
// 3) 逐字部首推断  4) 修饰词改写属性  5) 情绪识别
import type { Concept, Element, EntState, Look, Move } from './types'
import { LEX, WORDS } from './lexicon'

export const hash = (s: string) => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}

const clone = (c: Concept): Concept => ({
  ...c,
  look: { ...c.look },
  tags: c.key && !c.key.startsWith('w:') && !c.tags.includes(c.key) ? [c.key, ...c.tags] : [...c.tags],
  eats: [...c.eats],
  emits: [...c.emits],
  init: c.init ? { ...c.init } : undefined,
})

// ---------- 修饰词 ----------
type Mod = { w: string[]; label: string; f: (c: Concept) => void }
const addTag = (c: Concept, ...t: string[]) => { for (const x of t) if (!c.tags.includes(x)) c.tags.push(x) }
const addEmit = (c: Concept, ...e: Element[]) => { for (const x of e) if (!c.emits.includes(x)) c.emits.push(x) }
const setInit = (c: Concept, s: Partial<EntState>) => { c.init = { ...(c.init || {}), ...s } }
const color = (h: number, s: number, l: number) => (c: Concept) => { c.look.h = h; c.look.s = s; c.look.l = l }

export const MODS: Mod[] = [
  { w: ['被雨淋湿', '淋湿', '湿漉漉', '湿透', '湿湿'], label: '淋湿的', f: c => setInit(c, { wet: 0.9 }) },
  { w: ['睡着', '沉睡', '熟睡', '打瞌睡'], label: '睡着的', f: c => setInit(c, { asleep: true }) },
  { w: ['冻僵', '冻住', '结冰'], label: '冻住的', f: c => setInit(c, { frozen: 0.9 }) },
  { w: ['会飞', '飞天', '飞翔', '长翅膀', '有翅膀'], label: '会飞的', f: c => { c.move = 'fly'; addTag(c, 'fly') } },
  { w: ['会游泳', '游泳', '水里'], label: '会游泳的', f: c => { c.move = c.move === 'walk' ? 'amphi' : 'swim'; addTag(c, 'swim') } },
  { w: ['发光', '闪闪', '亮晶晶', '闪亮', '会发光'], label: '发光的', f: c => { addTag(c, 'bright', 'glow'); addEmit(c, 'light') } },
  { w: ['迷你', '小小', '小'], label: '小小的', f: c => { c.size = Math.max(0.6, c.size * 0.65) } },
  { w: ['巨大', '巨型', '超大', '大大', '大'], label: '大大的', f: c => { c.size = Math.min(5, c.size * 1.6); addTag(c, 'big') } },
  { w: ['冰冻', '冰冷', '冷冰冰', '冰'], label: '冰冷的', f: c => { addTag(c, 'cold'); addEmit(c, 'cold'); c.look.h = 195; c.look.s = 50; c.look.l = 85 } },
  { w: ['燃烧', '火焰', '着火', '火红', '火'], label: '燃烧的', f: c => { addTag(c, 'hot'); addEmit(c, 'heat'); c.look.h = 15; c.look.s = 90; c.look.l = 58 } },
  { w: ['热乎乎', '暖暖', '温暖', '暖和', '热'], label: '暖暖的', f: c => { addTag(c, 'warm'); addEmit(c, 'heat') } },
  { w: ['甜甜', '甜蜜', '甜'], label: '甜甜的', f: c => { addTag(c, 'sweet'); addEmit(c, 'scent') } },
  { w: ['香香', '香喷喷', '香'], label: '香香的', f: c => { addEmit(c, 'scent') } },
  { w: ['难过', '伤心', '哭泣', '哭哭', '孤单', '孤独', '失落', '不开心', '不高兴', '沮丧', '低落', '闷闷不乐'], label: '难过的', f: c => { setInit(c, { mood: -0.8 }); addTag(c, 'sad'); addEmit(c, 'gloom') } },
  { w: ['开心', '快乐', '高兴', '笑嘻嘻', '幸福'], label: '开心的', f: c => { setInit(c, { mood: 0.9 }); addEmit(c, 'heart') } },
  { w: ['生气', '愤怒', '气鼓鼓', '暴躁'], label: '生气的', f: c => { addTag(c, 'angry'); addEmit(c, 'spark') } },
  { w: ['困困', '困', '懒洋洋', '懒'], label: '困困的', f: c => { addTag(c, 'sleepy', 'lazy') } },
  { w: ['安心', '放心', '安稳', '心里踏实'], label: '安心的', f: c => { addTag(c, 'calm'); setInit(c, { scared: 0, mood: 0.5 }) } },
  { w: ['紧张', '焦虑', '担心', '不安', '心慌', '忐忑'], label: '紧张的', f: c => { addTag(c, 'anxious'); setInit(c, { mood: -0.35, scared: 0.3 }); addEmit(c, 'gloom') } },
  { w: ['感谢', '感激', '感动', '谢谢'], label: '感激的', f: c => { addTag(c, 'grateful'); setInit(c, { mood: 0.75 }); addEmit(c, 'heart') } },
  { w: ['期待', '盼望', '憧憬', '向往'], label: '期待的', f: c => { addTag(c, 'hopeful'); setInit(c, { mood: 0.6 }); addEmit(c, 'magic') } },
  { w: ['疲惫', '疲累', '疲倦', '没力气', '心累', '好累'], label: '疲惫的', f: c => { addTag(c, 'tired', 'sleepy'); setInit(c, { mood: -0.2 }) } },
  { w: ['胆小', '怕生'], label: '胆小的', f: c => addTag(c, 'timid') },
  { w: ['想念', '思念', '想你'], label: '想念的', f: c => { addTag(c, 'love', 'miss'); setInit(c, { mood: 0.4 }); addEmit(c, 'heart') } },
  { w: ['委屈', '憋屈'], label: '委屈的', f: c => { addTag(c, 'sad', 'wronged'); setInit(c, { mood: -0.6 }); addEmit(c, 'gloom') } },
  { w: ['害羞', '腼腆', '脸红'], label: '害羞的', f: c => { addTag(c, 'shy', 'timid'); setInit(c, { mood: 0.35 }) } },
  { w: ['骄傲', '自豪', '得意'], label: '骄傲的', f: c => { addTag(c, 'proud', 'bright'); setInit(c, { mood: 0.9 }); addEmit(c, 'light') } },
  { w: ['道歉', '抱歉', '认错'], label: '道歉的', f: c => { addTag(c, 'sorry', 'gentle'); setInit(c, { mood: -0.1 }) } },
  { w: ['勇敢', '无畏'], label: '勇敢的', f: c => addTag(c, 'brave') },
  { w: ['会唱歌', '唱歌', '爱唱歌', '吵闹'], label: '会唱歌的', f: c => { addTag(c, 'sing'); addEmit(c, 'sound') } },
  { w: ['魔法', '神奇', '会魔法'], label: '有魔法的', f: c => { addTag(c, 'magic'); addEmit(c, 'magic') } },
  { w: ['夜行', '夜里', '深夜', '半夜'], label: '夜里的', f: c => addTag(c, 'night') },
  { w: ['彩虹', '七彩', '五彩', '彩色'], label: '七彩的', f: c => { c.look.rainbow = true; addTag(c, 'pretty') } },
  { w: ['金色', '黄金', '金'], label: '金色的', f: c => { c.look.gold = true; color(45, 85, 58)(c); addTag(c, 'shiny') } },
  { w: ['透明', '幽灵', '隐形'], label: '透明的', f: c => { c.look.ghost = true; addTag(c, 'ghost') } },
  { w: ['机械', '机器', '铁皮'], label: '机械的', f: c => { addTag(c, 'metal'); c.look.s = 10; c.look.l = 60 } },
  { w: ['毛茸茸', '软绵绵', '毛绒'], label: '毛茸茸的', f: c => addTag(c, 'soft', 'warm_blood') },
  { w: ['红色', '红'], label: '红色的', f: color(355, 75, 55) },
  { w: ['橙色', '橘色'], label: '橘色的', f: color(28, 90, 58) },
  { w: ['黄色', '黄'], label: '黄色的', f: color(50, 90, 60) },
  { w: ['绿色', '绿'], label: '绿色的', f: color(110, 50, 48) },
  { w: ['蓝色', '蓝'], label: '蓝色的', f: color(210, 65, 58) },
  { w: ['紫色', '紫'], label: '紫色的', f: color(275, 45, 60) },
  { w: ['粉色', '粉红', '粉'], label: '粉色的', f: color(345, 70, 80) },
  { w: ['白色', '雪白', '白'], label: '白色的', f: color(40, 20, 95) },
  { w: ['黑色', '漆黑', '黑'], label: '黑色的', f: color(240, 10, 22) },
  { w: ['灰色', '灰'], label: '灰色的', f: color(220, 8, 60) },
]
const MOD_WORDS: [string, Mod][] = MODS.flatMap(m => m.w.map(w => [w, m] as [string, Mod])).sort((a, b) => b[0].length - a[0].length)

// ---------- 部首/字族推断 ----------
type Family = { chars: string; base: string; tweak?: (c: Concept) => void; label: string }
const FAMILIES: Family[] = [
  { label: '水族（氵）', chars: '江河湖海洋波浪涛泉流淋滴润湿泪汗汁油汤池潭溪涧泊港湾滩渊漫溢泡沫清澈游泳洗浴淌泽潮瀑涟漪', base: 'sea' },
  { label: '雨族（雨）', chars: '雨雪雷霜露雾霞霖霁雹霰霄零霓', base: 'raincloud' },
  { label: '火族（火灬）', chars: '火炎烧灯炉烟烤煮热照焰烛炮爆燃灼炽烫煎炸烘焚煌灿烁熔焱', base: 'fire' },
  { label: '寒族（冫）', chars: '冰冻凉冷凛凌凝冽寒', base: 'ice' },
  { label: '木族（木）', chars: '木林森树枝桃李杏梅松柏桂杨柳槐樱桐楠椰榕檀杉枫棠桦', base: 'tree' },
  { label: '器木（木）', chars: '桌椅床杯板棒棋格箱柜梳桥栏', base: 'chest' },
  { label: '草族（艹）', chars: '花草芽苗茶莲荷菊兰蒲萍药菜蔬芋葵萝茉莉蔷薇芍芒芭蕉苔藤芳芬蕊萌莺', base: 'flower' },
  { label: '菌族（艹）', chars: '菇蘑菌蕈', base: 'mushroom' },
  { label: '竹族（竹）', chars: '竹笔笛筷篮筐笼箭篷签', base: 'bamboo' },
  { label: '兽族（犭）', chars: '狗猫狼狐狮猴猪猩獾猎狸猬獒猿犬狈', base: 'dog' },
  { label: '兽族（马牛羊鹿豸）', chars: '马驹骏骑驴骆牛牧犊羊羔鹿麋麟豹豺貂虎彪', base: 'horse' },
  { label: '鸟族（鸟隹）', chars: '鸟鸡鸭鹅鸽鹰鹤鹊鹦鹉鸳鸯雀雁雏雕鹏鸥鹭鹃雉燕', base: 'sparrow' },
  { label: '鱼族（鱼）', chars: '鱼鲤鲸鲨鲫鳄鲈鲑鳗鲶鳞鲍鲲', base: 'fish' },
  { label: '虫族（虫）', chars: '虫蚁蜂蝶蛾蝉蚊蛙蛇蜗蚂蜻蜓蝌蚪萤螃蟹虾蚕蛛蝎蜈蛉螺蚌蚝蝈蟋', base: 'bee' },
  { label: '石族（石）', chars: '石砖碑磨矿碗砂岩礁碎硬', base: 'stone' },
  { label: '金族（钅金）', chars: '金铁铜银钟铃针链锁钥锅镜钻钢锤钱铲锦铛', base: 'chime' },
  { label: '玉族（王玉）', chars: '玉珠宝玲珑琴琥珀瑶璃玻环瑰琼瑾', base: 'gem' },
  { label: '日族（日）', chars: '日晴晖晨昏晚暖晒昼明星暮曦旭阳光昊晶', base: 'sun' },
  { label: '月族（月夕）', chars: '月夜夕朦胧朗', base: 'moon' },
  { label: '山族（山土）', chars: '山峰岭岛岸崖峡峦地坡堆坑城墙塔坝', base: 'mountain' },
  { label: '丝族（纟）', chars: '线绳纸红绿网织结纱绒缎绸绣丝', base: 'scarf' },
  { label: '衣族（衤）', chars: '衣衫裙袜裤袍被裳', base: 'scarf' },
  { label: '食族（饣食米）', chars: '饭饼饺馒包饮馄饨馅饴馍食粥粮粒粉糖糕粽', base: 'bun' },
  { label: '声族（口）', chars: '唱叫鸣吹哭笑呼吼啼哈呀嘀叮咚喵汪嗷呜歌', base: 'song' },
  { label: '心族（心忄）', chars: '心想念爱情思恋怀悲愁怒恨惊怕快悦慢忆忘忍恩感愿憾惜', base: 'heart' },
  { label: '车族（车）', chars: '车轮轨轿辆', base: 'car' },
  { label: '舟族（舟）', chars: '舟船舰舱航艇帆', base: 'boat' },
  { label: '贝族（贝）', chars: '贝财宝贵贺赏', base: 'gem' },
  { label: '风族', chars: '风飘飓飒', base: 'wind' },
  { label: '天族', chars: '天空云宇宙', base: 'cloud' },
  { label: '酉族（酉）', chars: '酒醋酱酥醉', base: 'bottle' },
  { label: '书族（言讠）', chars: '书信诗话语说词读记课', base: 'book' },
]
const charFamily = (ch: string) => FAMILIES.find(f => f.chars.includes(ch))

// ---------- 情绪 ----------
// 情绪只代表“这张纸此刻的语气”，不做任何医疗或心理判断；用户随时可以手动改。
// 词表按“越具体越长越优先”匹配，并跳过被否定的词（不说“不开心”算开心）。
export type Emotion = 'plain' | 'sad' | 'happy' | 'love' | 'angry' | 'calm' | 'anxious' | 'tired' | 'grateful' | 'hopeful' | 'miss' | 'wronged' | 'shy' | 'proud' | 'sorry'
export const EMO_KEYS: Emotion[] = ['plain', 'sad', 'happy', 'love', 'angry', 'calm', 'anxious', 'tired', 'grateful', 'hopeful', 'miss', 'wronged', 'shy', 'proud', 'sorry']
export const isEmotion = (k: unknown): k is Emotion => typeof k === 'string' && (EMO_KEYS as string[]).includes(k)

const EMO: Record<Exclude<Emotion, 'plain'>, string[]> = {
  sad: ['不开心', '不高兴', '不快乐', '不太开心', '没那么开心', '难过', '伤心', '眼泪', '孤单', '孤独', '失落', '遗憾', '想哭', '心疼', '难受', '沮丧', '低落', '闷闷不乐', '心酸', '哭'],
  anxious: ['焦虑', '紧张', '担心', '不安', '忐忑', '心慌', '压力', '坐立不安', '睡不踏实', '心里发紧', '有点怕', '慌'],
  tired: ['疲惫', '疲倦', '疲累', '没力气', '撑不住', '想躺下', '心累', '好累', '很累', '太累', '累了', '困', '累'],
  angry: ['生气', '气死', '讨厌', '愤怒', '火大', '气鼓鼓', '烦'],
  love: ['我爱你', '喜欢你', '爱你', '抱抱', '亲亲', '心动', '宝贝', '爱意', '爱'],
  miss: ['好想你', '想你了', '想见你', '想你', '想念', '思念', '想见', '惦记', '牵挂', '挂念'],
  wronged: ['委屈', '被误会', '冤枉', '憋屈', '不被理解', '心里堵'],
  shy: ['不好意思说', '害羞', '脸红', '腼腆', '害臊', '偷偷'],
  proud: ['骄傲', '自豪', '做到了', '成功了', '考过了', '上岸了', '拿到了', '被夸了', '厉害吧'],
  sorry: ['对不起', '抱歉', '是我不好', '我错了', '原谅我', '别生气了', '道歉'],
  grateful: ['谢谢你', '谢谢', '感谢', '多谢', '感激', '多亏', '有心了', '感动', '暖心', '记得你的好'],
  hopeful: ['明天会更好', '会好的', '我相信', '期待', '希望', '盼望', '憧憬', '向往', '盼着', '等你'],
  happy: ['开心', '快乐', '高兴', '哈哈', '笑', '幸福', '好棒', '太好了', '耶', '嘿嘿', '美滋滋'],
  calm: ['晚安', '安心', '踏实', '安静下来', '安静', '慢慢', '平静', '月亮', '夜'],
}
// 同分时的取舍：负面/身体状态优先被看见，再排正向
const EMO_ORDER: Exclude<Emotion, 'plain'>[] = ['sorry', 'wronged', 'sad', 'anxious', 'tired', 'angry', 'miss', 'love', 'shy', 'proud', 'grateful', 'hopeful', 'happy', 'calm']
// 否定词（长词优先），命中后整段屏蔽，避免“不想你”被判成 love
const NEGATORS = ['一点儿也不', '一点也没', '一点也不', '一点都不', '不怎么', '没那么', '算不上', '谈不上', '不是', '没有', '不再', '从不', '并未', '并不', '不太', '不够', '不', '没', '未', '别', '甭', '勿']
// 单字词很容易是别的词的一部分（积累、困难、可爱、笑话），命中后先做一层排除
const CHAR_GUARD: Record<string, [string, string]> = {
  累: ['积拖连带受', '计加积赘'],
  困: ['贫围窘', '难惑境苦'],
  爱: ['可', '好'],
  笑: ['玩嘲冷苦讥', '话柄'],
}

export const PAPER: Record<string, { name: string; h: number; s: number; l: number }> = {
  plain: { name: '宣纸白', h: 40, s: 30, l: 93 },
  sad: { name: '黛青', h: 195, s: 25, l: 52 },
  happy: { name: '藤黄', h: 42, s: 75, l: 62 },
  love: { name: '樱粉', h: 350, s: 60, l: 82 },
  angry: { name: '朱砂', h: 8, s: 62, l: 52 },
  calm: { name: '墨灰', h: 220, s: 10, l: 45 },
  anxious: { name: '藕荷', h: 285, s: 20, l: 74 },
  tired: { name: '茶褐', h: 28, s: 20, l: 70 },
  grateful: { name: '暖杏', h: 24, s: 52, l: 82 },
  hopeful: { name: '新绿', h: 95, s: 34, l: 74 },
  miss: { name: '胭脂', h: 345, s: 45, l: 76 },
  wronged: { name: '雨灰', h: 210, s: 22, l: 68 },
  shy: { name: '桃夭', h: 8, s: 62, l: 84 },
  proud: { name: '金黄', h: 46, s: 85, l: 64 },
  sorry: { name: '月白', h: 200, s: 26, l: 90 },
  pine: { name: '松绿', h: 105, s: 22, l: 52 },
}

const negatedAt = (t: string, i: number) => {
  const before = t.slice(Math.max(0, i - 4), i)
  return NEGATORS.some(n => before.endsWith(n))
}
const guardedAt = (t: string, i: number, w: string) => {
  const g = CHAR_GUARD[w[0]]
  if (!g) return false
  const prev = i > 0 ? t[i - 1] : ''
  const next = i + w.length < t.length ? t[i + w.length] : ''
  return (!!prev && g[0].includes(prev)) || (!!next && g[1].includes(next))
}

/**
 * 识别一张纸的语气。manual 传入时优先（用户手动更正），非法值自动忽略。
 * 纯词面判断，不下任何医疗结论；无法确定时返回 plain。
 */
export const detectEmotion = (text: string, manual?: string | null): Emotion => {
  if (isEmotion(manual)) return manual
  const t = (text || '').replace(/[\s，。！？、,.!?~～…"“”'（）()：:；;]/g, '')
  if (!t) return 'plain'
  const taken = new Array(t.length).fill(false)
  const score = new Map<string, number>()
  const all: [string, string][] = []
  for (const e of EMO_ORDER) for (const w of EMO[e]) all.push([w, e])
  // 长词先占位；“不开心”会先于“开心”被看见
  all.sort((a, b) => b[0].length - a[0].length || EMO_ORDER.indexOf(a[1] as Exclude<Emotion, 'plain'>) - EMO_ORDER.indexOf(b[1] as Exclude<Emotion, 'plain'>))
  for (const [w, emo] of all) {
    let from = 0
    for (;;) {
      const i = t.indexOf(w, from)
      if (i < 0) break
      from = i + 1
      let free = true
      for (let k = i; k < i + w.length; k++) if (taken[k]) { free = false; break }
      if (!free) continue
      const skip = negatedAt(t, i) || guardedAt(t, i, w)
      for (let k = i; k < i + w.length; k++) taken[k] = true
      if (skip) continue
      score.set(emo, (score.get(emo) ?? 0) + Math.min(4, w.length))
    }
  }
  let best: Emotion = 'plain', bestScore = 0
  for (const e of EMO_ORDER) {
    const v = score.get(e) ?? 0
    if (v > bestScore) { bestScore = v; best = e }
  }
  return best
}

/** 情绪 → 备用折法。suggestFromNote 与界面共用同一张表，避免两处不一致 */
export const EMO_FALLBACK: Record<Emotion, string> = {
  plain: '千纸鹤',
  sad: '难过的乌云',
  happy: '开心的太阳',
  love: '千纸鹤',
  angry: '生气的雷雨云',
  calm: '月亮',
  anxious: '紧张的小猫',
  tired: '疲惫的小熊',
  grateful: '感谢的纸鹤',
  hopeful: '期待的星星',
  miss: '想念的纸飞机',
  wronged: '委屈的小狗',
  shy: '害羞的兔子',
  proud: '骄傲的孔雀',
  sorry: '道歉的小花',
}

/** 情绪的“物质化”映射：只改标签/初始状态/气质色，不动身体、不改名字 */
const MOOD_SPEC: Record<Exclude<Emotion, 'plain'>, { tags: string[]; init?: Partial<EntState>; emits?: Element[] }> = {
  sad: { tags: ['sad'], init: { mood: -0.8 }, emits: ['gloom'] },
  happy: { tags: ['happy'], init: { mood: 0.9 }, emits: ['heart'] },
  love: { tags: ['love'], init: { mood: 0.7 }, emits: ['heart'] },
  angry: { tags: ['angry'], init: { mood: -0.5 }, emits: ['spark'] },
  calm: { tags: ['calm'], init: { mood: 0.35 } },
  anxious: { tags: ['anxious'], init: { mood: -0.35, scared: 0.3 }, emits: ['gloom'] },
  tired: { tags: ['tired', 'sleepy'], init: { mood: -0.2 } },
  grateful: { tags: ['grateful'], init: { mood: 0.75 }, emits: ['heart'] },
  hopeful: { tags: ['hopeful'], init: { mood: 0.6 }, emits: ['magic'] },
  miss: { tags: ['love', 'miss'], init: { mood: 0.4 }, emits: ['heart'] },
  wronged: { tags: ['sad', 'wronged'], init: { mood: -0.6 }, emits: ['gloom'] },
  shy: { tags: ['shy', 'timid'], init: { mood: 0.35 } },
  proud: { tags: ['proud', 'bright'], init: { mood: 0.9 }, emits: ['light'] },
  sorry: { tags: ['sorry', 'gentle'], init: { mood: -0.1 } },
}

/**
 * 把纸笺心情落到概念属性上（主 Agent 在 worlds 注入 note.mood 时调用）。
 * 始终返回 clone，绝不改动词典模板；未知心情按 plain 原样返回。
 */
export function applyMood(c: Concept, mood: string): Concept {
  const out = clone(c)
  if (!isEmotion(mood) || mood === 'plain') return out
  const spec = MOOD_SPEC[mood]
  for (const t of spec.tags) if (!out.tags.includes(t)) out.tags.push(t)
  if (spec.emits) for (const e of spec.emits) if (!out.emits.includes(e)) out.emits.push(e)
  out.init = { ...(out.init || {}), ...(spec.init || {}) }
  const pp = PAPER[mood]
  if (pp) { out.look.ah = pp.h; out.look.as = pp.s; out.look.al = pp.l }
  return out
}

// ---------- 造物 ----------
/** 只匹配完整的“中心词”，返回最长后缀命中 */
const suffixHit = (s: string) => {
  for (let i = 0; i < s.length; i++) {
    const tail = s.slice(i)
    const hit = WORDS.find(([w]) => w === tail)
    if (hit) return { rest: s.slice(0, i), key: hit[1], word: hit[0] }
  }
  return null
}

/** 把任意一个词（如“会飞的生气小鲸鱼”“月亮船”“彩虹糖”“雪狐”）变成物质 */
export function compose(raw: string): Concept {
  let s = raw.replace(/[\s，。！？、,.!?~～…"“”'（）()]/g, '').replace(/^(一只|一朵|一颗|一个|一把|一阵|一片|一条|一艘|一盏|一封|只|个)/, '')
  if (!s) s = '纸'
  const name = raw.trim() || '纸'
  const applied: string[] = []
  const pending: Mod[] = []
  // 先看整词有没有直接命中（“冰淇淋”“火凤凰”不能被拆）
  const direct = WORDS.find(([w]) => w === s)
  let c: Concept
  const origin: string[] = []
  if (direct) {
    c = clone(LEX[direct[1]]); origin.push(`词典：${direct[0]}`)
  } else {
    // 剥离修饰词（可在任意位置，“的”作分隔）
    let core = s
    let changed = true
    while (changed) {
      changed = false
      for (const [w, m] of MOD_WORDS) {
        const idx = core.indexOf(w)
        if (idx < 0) continue
        // 中心词本身就是这个字时不剥（例如单独一个“冰”“火”“小”）
        const after = core.slice(0, idx) + core.slice(idx + w.length)
        if (after.replace(/的/g, '').length === 0) continue
        // 剥掉后剩余部分必须仍能找到中心词，否则作为复合词处理（“火龙果”“冰山”）
        const test = after.replace(/的/g, '')
        if (WORDS.some(([x]) => x === core.replace(/的/g, ''))) continue
        if (!suffixHit(test) && suffixHit(core.replace(/的/g, ''))) continue
        core = after; pending.push(m); changed = true; break
      }
    }
    core = core.replace(/的/g, '')
    const hit = suffixHit(core)
    if (hit) {
      c = clone(LEX[hit.key]); origin.push(`中心词：${hit.word}`)
      if (hit.rest) mergeModifierNoun(c, hit.rest, origin)
    } else {
      c = inferByChars(core, origin)
    }
  }
  for (const m of pending) { m.f(c); applied.push(m.label) }
  if (applied.length) origin.push(`修饰：${applied.join(' ')}`)
  c.name = name
  c.key = `w:${s}`
  c.origin = origin.join(' · ')
  // 同一个词每次长得一样：用哈希做细微差异
  const hv = hash(s)
  c.look.h = (c.look.h + ((hv % 21) - 10) + 360) % 360
  c.look.l = Math.max(18, Math.min(97, c.look.l + ((hv >>> 5) % 9) - 4))
  return c
}

/** 修饰性名词：“月亮船”里的“月亮”把一部分性质借给“船” */
function mergeModifierNoun(c: Concept, rest: string, origin: string[]) {
  const m = WORDS.find(([w]) => w === rest) || suffixHit(rest) && [rest, suffixHit(rest)!.key] as [string, string]
  let src: Concept | null = null
  if (m) src = LEX[m[1]]
  else {
    const f = charFamily(rest[rest.length - 1])
    if (f) src = LEX[f.base]
  }
  if (!src) return
  origin.push(`借性：${rest}`)
  const borrow = src.tags.filter(t => !['animal', 'object', 'plant', 'food', 'abstract', 'weather', 'celestial', 'mammal'].includes(t)).slice(0, 4)
  for (const t of borrow) if (!c.tags.includes(t)) c.tags.push(t)
  for (const e of src.emits.slice(0, 2)) if (!c.emits.includes(e)) c.emits.push(e)
  if (src.move === 'fly' || src.move === 'float') { if (c.move !== 'swim') c.move = src.move === 'fly' ? 'fly' : 'float' }
  c.look.ah = src.look.h; c.look.as = src.look.s; c.look.al = src.look.l
  if (src.tags.includes('rainbow')) c.look.rainbow = true
}

/** 词典里完全没有时：按字族（部首）逐字推断，最后一个字定身体，前面的字借性质 */
function inferByChars(core: string, origin: string[]): Concept {
  const chars = [...core]
  let headIdx = -1
  for (let i = chars.length - 1; i >= 0; i--) {
    if (charFamily(chars[i]) || WORDS.some(([w]) => w === chars[i])) { headIdx = i; break }
  }
  let c: Concept
  if (headIdx >= 0) {
    const ch = chars[headIdx]
    const w = WORDS.find(([x]) => x === ch)
    const f = charFamily(ch)!
    c = clone(LEX[w ? w[1] : f.base])
    origin.push(w ? `单字：${ch}` : `字族推断：${ch} ∈ ${f.label}`)
    const rest = chars.filter((_, i) => i !== headIdx).join('')
    if (rest) mergeModifierNoun(c, rest, origin)
  } else {
    // 实在认不出：一只神秘的纸团，性质由字的哈希决定
    const h = hash(core)
    const pool = ['blob', 'gem', 'star5', 'ball', 'heart', 'cloud']
    const traits = [['bright', 'magic'], ['sweet', 'edible'], ['warm'], ['cold'], ['sing'], ['float_up', 'light_weight'], ['prickly'], ['playful']]
    c = {
      key: '', name: core, body: pool[h % pool.length],
      look: { h: h % 360, s: 55, l: 65 }, move: (['walk', 'float', 'hop', 'static'] as Move[])[(h >>> 4) % 4],
      size: 1 + ((h >>> 8) % 3) * 0.5, tags: ['mystery', ...traits[(h >>> 11) % traits.length]], eats: [], emits: (['magic', 'light', 'scent', 'sound'] as Element[]).slice((h >>> 14) % 4, ((h >>> 14) % 4) + 1),
    }
    origin.push('未知之物：按字的哈希折成神秘纸团')
  }
  return c
}

// ---------- 从一张纸笺里找折法 ----------
export interface Suggestion { phrase: string; concept: Concept; reason: string }

export function suggestFromNote(text: string): Suggestion[] {
  const clean = text.replace(/\s/g, '')
  const found: { word: string; key: string; at: number }[] = []
  for (let i = 0; i < clean.length; i++) {
    const hit = WORDS.find(([w]) => clean.startsWith(w, i))
    if (hit) { found.push({ word: hit[0], key: hit[1], at: i }); i += hit[0].length - 1 }
  }
  const out: Suggestion[] = []
  const seen = new Set<string>()
  // 先给每个命中算出“紧挨着的修饰语”范围，被别人的修饰语覆盖的命中跳过（“被雨淋湿的小狗”里的“雨”）
  const spans = found.map(f => {
    let start = f.at, guard = 0
    while (start > 0 && guard++ < 6) {
      const before = clean.slice(0, start)
      const m = MOD_WORDS.find(([w]) => before.endsWith(w))
      if (m) { start -= m[0].length; continue }
      if ('的很超好特别被'.includes(before[before.length - 1])) { start -= 1; continue }
      break
    }
    return { ...f, start }
  })
  const covered = (f: { at: number; key: string }) => spans.some(s => s.key !== f.key && f.at >= s.start && f.at < s.at)
  const weak = (f: { word: string; key: string }) => LEX[f.key].tags.includes('abstract') || LEX[f.key].tags.includes('terrain') || (f.word.length === 1 && !LEX[f.key].tags.includes('animal'))
  // 物质优先，抽象词（爱、晚安）次之
  found.sort((a, b) => Number(weak(a)) - Number(weak(b)) || b.word.length - a.word.length)
  const emo0 = detectEmotion(clean)
  const strongN = found.filter(f => !weak(f) && !covered(f)).length
  let emoAdded = false
  for (const f of found) {
    if (seen.has(f.key) || covered(f)) continue
    if (weak(f) && !emoAdded && strongN < 3 && emo0 !== 'plain') {
      emoAdded = true
      const p = EMO_FALLBACK[emo0]
      if (p) out.push({ phrase: p, concept: compose(p), reason: '按这张纸的心情' })
      if (out.length >= 3) break
    }
    seen.add(f.key)
    // 只吃“紧挨着”中心词的修饰语：从中心词往前，连续是修饰词/的/很/超/被 才算（“被雨淋湿的小狗”）
    let start = f.at
    let guard = 0
    while (start > 0 && guard++ < 6) {
      const before = clean.slice(0, start)
      const m = MOD_WORDS.find(([w]) => before.endsWith(w))
      if (m) { start -= m[0].length; continue }
      const ch = before[before.length - 1]
      if ('的很超好特别被'.includes(ch)) { start -= 1; continue }
      break
    }
    const window = clean.slice(start, f.at).replace(/^[的很超好特别]+/, '')
    const phrase = window ? window + f.word : f.word
    const concept = compose(phrase)
    out.push({ phrase, concept, reason: window ? `纸上写着“${phrase}”` : `纸上提到了“${f.word}”` })
    if (out.length >= 3) break
  }
  const emo = detectEmotion(clean)
  if (out.length < 3) {
    const p = EMO_FALLBACK[emo]
    if (p && !out.some(o => o.phrase === p)) out.push({ phrase: p, concept: compose(p), reason: '按这张纸的心情' })
  }
  for (const p of ['纸飞机', '星星', '小船']) {
    if (out.length >= 3) break
    if (!out.some(o => o.phrase === p)) out.push({ phrase: p, concept: compose(p), reason: '经典折法' })
  }
  return out.slice(0, 3)
}

/** 给界面用：概念的性质说明 */
const TAG_CN: Record<string, string> = {
  fly: '会飞', swim: '会游', fire_breath: '会喷火', bright: '发光', glow: '发光', hot: '炽热', cold: '冰冷', sweet: '甜',
  edible: '可以吃', shelter: '能遮挡', rain_guard: '挡雨', timid: '胆小', brave: '勇敢', sleepy: '爱睡', nap: '爱打盹',
  dislike_water: '怕水', rain_lover: '喜欢雨', water_life: '水生', hunter: '会捕猎', pollinator: '会采蜜', grow: '会长大',
  melt: '会融化', melt_heat: '怕热会化', melt_wet: '遇水会化', soggy_wet: '怕泡水', wind_lift: '乘风', wind_seed: '随风播种',
  light_at_night: '夜里亮灯', night: '夜行', wish: '能许愿', magic: '有魔法', sing: '会唱歌', music: '会奏乐', thunder: '会打雷',
  raincloud: '会下雨', hatchable: '能孵化', floats: '浮在水上', carrier: '能载物', float_up: '会飘起来', prickly: '带刺',
  sticky: '黏黏的', fertile: '肥沃', ring_in_wind: '风吹会响', cold_lover: '喜欢冷', fear_thunder: '怕打雷', lucky: '带来好运',
  love: '装着爱', sad: '有点难过', angry: '在生气', calm: '心里安定', anxious: '有点不安', tired: '累了', grateful: '心存感激',
  hopeful: '怀着期待', miss: '在想念', wronged: '有点委屈', shy: '害羞', proud: '很骄傲', sorry: '想道歉', steam_maker: '会冒热气', wind_maker: '会吹风', wind_turn: '风吹会转',
  climbable: '能爬', tall: '很高', big: '很大', water_spray: '会喷水', fragile_pop: '一扎就破', follow_sun: '追着太阳',
  mystery: '谁也说不清', shiny_lover: '喜欢亮东西', light_lover: '追光', rebirth: '浴火重生', ghost: '半透明', metal: '金属',
}
const EMIT_CN: Record<string, string> = {
  rain: '降雨', snow: '落雪', heat: '散热', cold: '散寒', light: '照亮', wind: '起风', sound: '出声', scent: '飘香',
  heart: '冒爱心', spark: '迸火星', steam: '冒热气', magic: '撒魔法', pollen: '撒花粉', petal: '落花瓣', bubble: '吐泡泡', gloom: '叹气',
}
export const describe = (c: Concept) => {
  const t = [...new Set(c.tags.map(x => TAG_CN[x]).filter(Boolean))]
  const e = c.emits.map(x => EMIT_CN[x]).filter(Boolean)
  return [...t, ...e].slice(0, 7)
}
