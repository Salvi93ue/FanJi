// 凡几 · 灵感签：不知道写什么的时候，给一个小小的开头
// 今日纸题每天一题（按日期固定，两个人同一天看到的是同一题），也可以换一题。

export const DAILY: string[] = [
  '今天让你笑出来的一件小事是什么？',
  '最近一次想到我，是在做什么的时候？',
  '如果明天一起放假，你想去哪儿？',
  '描述一下你现在窗外的样子。',
  '今天吃到的最好吃的一口是？',
  '有没有一首最近总在循环的歌？',
  '说一件你从没告诉过我的小事。',
  '今天的天空是什么颜色的？',
  '如果能把今天的一个瞬间寄给我，你会寄哪一个？',
  '最近有什么让你有点骄傲的事？',
  '你现在最想吃什么？',
  '今天有没有哪一刻觉得累了？说给我听听。',
  '写一句只有我们俩懂的话。',
  '下次见面，第一件想做的事是什么？',
  '回忆一个我们一起淋过雨（或晒过太阳）的时刻。',
  '你桌上现在摆着什么？',
  '如果把今天的心情折成一个东西，会是什么？',
  '最近读到、看到的一句话。',
  '今天路上遇见的一只小动物。',
  '谢谢我一件小事吧（我也会谢谢你的）。',
  '说一个你最近的小烦恼，我替你折成乌云带走。',
  '睡前最后想的一件事。',
  '今天的你给自己打几分？为什么？',
  '最近学会了什么新东西？',
  '你觉得我们像哪两种小动物？',
  '如果我现在就在你身边，你想让我做什么？',
  '画一样你现在看得见的东西。',
  '画一下你今天的表情。',
  '写下三个此刻想到的词。',
  '我们第一次见面，你记得的一个细节。',
  '明天最期待的一件事。',
  '今天有没有被谁温柔对待？',
  '如果可以给十年后的我们留一句话。',
  '最近一次真心大笑是因为什么？',
  '把今天的天气写成一句诗（写得歪也没关系）。',
  '今天没说出口的一句话。',
  '给我推荐一样东西，任何东西都行。',
  '你现在身上最舒服的一件衣服是哪件？',
  '这周最想感谢的一个人。',
  '如果把想念折成一只小动物，它会是什么？',
  '今天最想吐槽的一件离谱小事是什么？',
  '如果现在能瞬移，你想拉我去吃什么夜宵？',
  '给今天的精神状态打几分？用一只动物形容。',
  '最近一次“电子布洛芬”瞬间是什么？',
  '今天摸鱼的时候，脑子里突然飘过什么念头？',
  '如果明天可以正当翘班/翘课一天，怎么安排？',
  '说出今天最想喝的一杯奶茶或咖啡配方。',
  '发一条假装很正经、其实在撒娇的话。',
  '最近收藏夹里吃灰但一直想一起去的地方。',
  '如果我是你桌上一只纸猫，现在正在干嘛？',
  '用三个词剧透一下你理想中的周末。',
  '今天有没有哪一秒觉得“幸好有你在”？',
]

/** 今日折纸运势签（更有活的小互动，每日按日期同步） */
export const FORTUNES: { title: string; luck: string; line: string; word: string }[] = [
  { title: '上上签', luck: '锦鲤附体', line: '宜早点下班，宜喝全糖，忌内耗。', word: '锦鲤' },
  { title: '吉签', luck: '松弛感满格', line: '天青色等烟雨，而你适合理直气壮摸会儿鱼。', word: '熊猫' },
  { title: '暖签', luck: '双向奔赴', line: '心里刚冒出个念头，纸庭里就有人替你贴贴。', word: '纸鹤' },
  { title: '妙签', luck: '奇遇连连', line: '今天适合把两只八竿子打不着的折物凑一块儿。', word: '孔明灯' },
  { title: '甜签', luck: '热量归风', line: '没有什么是一杯奶茶解决不了的，如果有就两杯。', word: '奶茶' },
  { title: '醒签', luck: '续命成功', line: '美式续命虽好，今晚记得比昨天早睡十分钟。', word: '咖啡' },
  { title: '闲签', luck: '偷得浮生', line: '宜盖被听雨，宜和纸猫一起发呆。', word: '被子' },
  { title: '旺签', luck: '水逆退散', line: '坏情绪折成纸飞机丢出去，接住一兜星星粉。', word: '星星' },
]

export function todayFortune(d = new Date()) {
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5)
  return FORTUNES[((day * 7 + 3) % FORTUNES.length + FORTUNES.length) % FORTUNES.length]
}

/** 按日期取今日纸题（同一天两人一致） */
export function todayPrompt(offset = 0, d = new Date()) {
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5)
  const i = ((day + offset) % DAILY.length + DAILY.length) % DAILY.length
  return DAILY[i]
}

/** 不知道怎么说的时候：按心情给几句开头 */
export const MOOD_LINES: Record<string, string[]> = {
  miss: ['路过一家店，突然很想你。', '今天也有一点想你，就一点点。', '如果你在就好了。'],
  love: ['喜欢你，没有理由。', '你是我今天最好的事。', '想把这一整天都分你一半。'],
  happy: ['今天发生了一件好事！', '嘿嘿，猜我为什么高兴。', '今天的我心情是晴天。'],
  proud: ['我做到了！快夸我。', '今天的我有点厉害。', '跟你说个好消息。'],
  grateful: ['谢谢你那天陪着我。', '谢谢你一直记得。', '有你真好，真的。'],
  hopeful: ['等见面的那天。', '明天会好的，我们都是。', '我在盼着一件事。'],
  calm: ['晚安，今天辛苦了。', '慢慢来，不着急。', '今天很安静，想起你。'],
  shy: ['有句话一直不好意思说……', '其实，我挺想你的。', '你别笑我。'],
  tired: ['今天好累，想抱一下。', '先睡了，明天再说。', '借你的肩膀靠一下。'],
  anxious: ['有点担心明天的事。', '心里有点慌，跟你说说就好。', '你在就安心一点。'],
  wronged: ['今天有点委屈。', '被误会了，不太开心。', '想找个人说说。'],
  sad: ['今天不太好。', '有点想哭，但没事。', '可以陪我一会儿吗？'],
  sorry: ['对不起，那天是我不好。', '别生气了，好不好。', '我想好好跟你道个歉。'],
}

/** 轻语：不写字，只想让对方知道 */
export const NUDGES: { k: string; n: string; i: string; say: string }[] = [
  { k: 'miss', n: '想你了', i: '💌', say: '想你了' },
  { k: 'morning', n: '早安', i: '🌤', say: '说早安' },
  { k: 'night', n: '晚安', i: '🌙', say: '说晚安' },
  { k: 'hug', n: '抱抱', i: '🫂', say: '抱了抱你' },
  { k: 'pat', n: '摸摸头', i: '🖐', say: '摸了摸你的头' },
  { k: 'cheer', n: '加油', i: '✊', say: '给你加油' },
]
export const NUDGE_OF = (k: string) => NUDGES.find(x => x.k === k)

/** 心情天气：今天的自己是什么天气 */
export const WEATHERS: { k: string; n: string; i: string }[] = [
  { k: 'sunny', n: '晴', i: '☀️' },
  { k: 'cloudy', n: '多云', i: '⛅' },
  { k: 'rain', n: '小雨', i: '🌧' },
  { k: 'storm', n: '雷雨', i: '⛈' },
  { k: 'snow', n: '下雪', i: '❄️' },
  { k: 'rainbow', n: '雨过天晴', i: '🌈' },
]
export const WEATHER_OF = (k?: string) => WEATHERS.find(x => x.k === k)

/** 日期工具：本地日期 YYYY-MM-DD */
export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const dayDiff = (a: string, b = ymd()) => {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number)
  if (pa.length !== 3 || pb.length !== 3 || pa.some(isNaN) || pb.some(isNaN)) return NaN
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 864e5)
}
/** 今天是不是值得放烟火的日子：见面日、认识的周年、每满 100 天 */
export function festivalToday(met?: string, meet?: string, today = ymd()): string | null {
  if (meet && meet === today) return '今天要见面了'
  if (met) {
    const n = dayDiff(met, today)
    if (n > 0 && met.slice(5) === today.slice(5)) return `认识 ${Math.round(n / 365)} 周年`
    if (n > 0 && (n + 1) % 100 === 0) return `认识第 ${n + 1} 天`
  }
  return null
}
