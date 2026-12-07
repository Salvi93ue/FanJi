// 凡几 · 示例纸约：第一次打开就有一柜子可以拆的折物，并模拟对方的回应
import { db, save, uid, enqueue, bumpNudge, type PactRec } from './store'
import { NUDGE_OF, WEATHER_OF, ymd } from './prompts'
import type { Drawing } from './drawing'

/** 示例里那张会“活过来”的手绘：一只歪歪扭扭的小猫 */
function demoCat(): Drawing {
  const ring = (cx: number, cy: number, rx: number, ry: number, a0 = 0, a1 = Math.PI * 2, n = 36) => {
    const p: number[] = []
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push(Math.round(cx + Math.cos(a) * rx + Math.sin(i * 1.7) * 3), Math.round(cy + Math.sin(a) * ry + Math.cos(i * 1.3) * 3)) }
    return p
  }
  const ink = '#2b2a28', zhu = '#c8553d', pink = '#e8b4b8'
  return { v: 1, ar: 4 / 3, s: [
    { c: ink, w: 10, p: ring(470, 430, 170, 150) },
    { c: ink, w: 10, p: [330, 340, 350, 190, 430, 290] },
    { c: ink, w: 10, p: [520, 290, 610, 190, 620, 350] },
    { c: ink, w: 9, p: ring(470, 760, 150, 170, Math.PI * 1.15, Math.PI * 1.85 + Math.PI * 2 * 0.0, 20).concat([620, 690, 640, 900, 300, 900, 320, 690]) },
    { c: ink, w: 9, p: [620, 830, 760, 800, 820, 700, 790, 640] },
    { c: ink, w: 14, p: [410, 420, 412, 432] },
    { c: ink, w: 14, p: [540, 420, 542, 432] },
    { c: zhu, w: 8, p: [455, 480, 475, 500, 495, 480] },
    { c: ink, w: 5, p: [330, 470, 220, 450] },
    { c: ink, w: 5, p: [330, 500, 225, 515] },
    { c: ink, w: 5, p: [610, 470, 720, 450] },
    { c: ink, w: 5, p: [610, 500, 715, 515] },
    { c: pink, w: 18, p: [370, 490, 372, 492] },
    { c: pink, w: 18, p: [575, 490, 577, 492] },
    { c: zhu, w: 9, p: ring(470, 640, 40, 30, 0, Math.PI * 2, 16) },
  ] }
}

const SAMPLES: [string, string, string, string?][] = [
  ['今天下了一整天的雨，路过一只被雨淋湿的小狗，想起你说过怕打雷。', '被雨淋湿的小狗', 'sad', '下雨那天'],
  ['给你一朵乌云。难过的时候，让它替你把雨下完。', '乌云', 'calm', '难过的时候拆'],
  ['伞放你那儿了，下次下雨记得撑。', '雨伞', 'plain'],
  ['种下一颗种子，等它发芽，我就回来了。', '种子', 'pine', '等发芽'],
  ['一只会唱歌的青蛙，下雨天它最开心，你也是。', '青蛙', 'happy'],
  ['小熊说它想吃蜂蜜。我也想。', '小熊', 'plain'],
  ['一罐蜂蜜，甜的，别一口吃完。', '蜂蜜', 'happy'],
  ['抱抱。没什么事，就是想抱抱你。', '抱抱', 'love', '没什么事'],
  ['一颗鸡蛋，放在暖和的地方，会发生什么呢？', '鸡蛋', 'plain', '猜猜看'],
  ['闹钟定好了，明天别迟到。', '闹钟', 'angry'],
  ['生日快乐！蛋糕我先替你尝了一口。', '蛋糕', 'love', '生日那天'],
  ['再给你一支蜡烛，许愿用的。', '蜡烛', 'happy'],
  ['晚安。今晚月亮替我看着你。', '月亮', 'calm', '睡前拆'],
  ['一阵风，把你的坏心情吹走。', '风', 'plain'],
  ['今天又想你了。想你一次，就折一只纸飞机。', '纸飞机', 'miss', '想你的时候'],
  ['那天是我不好。给你一朵小花，别生气了。', '小花', 'sorry', '对不起'],
]

export function ensureDemo(): PactRec {
  let p = db.pacts.find(x => x.kind === 'demo')
  if (p) return p
  p = { id: 'demo-' + uid(6), key: '', peer: '凡几', kind: 'demo', created: Date.now(), seed: 20261026, joined: true, since: 0, gentle: true }
  db.pacts.push(p)
  const box = 'demo-box-' + uid(4)
  const now = Date.now()
  db.boxes.push({ id: box, pact: p.id, dir: 'in', notes: [], sealed: now - 3600e3, from: '凡几' })
  SAMPLES.forEach(([text, phrase, paper, cover], i) => {
    const id = uid(10)
    const mood = ['miss', 'sorry', 'sad', 'happy', 'love', 'calm', 'angry'].includes(paper) ? paper : undefined
    const melody = phrase === '月亮'
      ? [0, 2, 3, 4, 3, 2, 1, 0]
      : phrase === '纸飞机'
        ? [4, 3, 2, 3, 4, 5, 4, 2]
        : undefined
    db.notes.push({ id, pact: p!.id, from: 'peer', author: '凡几', text, phrase, paper, cover, created: now - (SAMPLES.length - i) * 3600e3 * 5, status: 'arrived', box, mood, melody })
    db.boxes[db.boxes.length - 1].notes.push(id)
  })
  // 一张会活过来的画：放进纸庭以后，它就是你看到的这只小猫
  const cat = uid(10)
  db.notes.push({ id: cat, pact: p.id, from: 'peer', author: '凡几', text: '画了一只猫给你，它说想住进纸庭。', phrase: '小猫', paper: 'shy', cover: '一张画', created: now - 1800e3, status: 'arrived', box, drawing: demoCat(), alive: true, mood: 'shy' })
  db.boxes[db.boxes.length - 1].notes.push(cat)
  backfillDemo(p)
  save()
  return p
}

/** 示例纸约的日子与天气（旧的示例纸约也补上） */
function backfillDemo(p: PactRec) {
  if (!p.met) p.met = ymd(new Date(Date.now() - 99 * 864e5))
  if (!p.meet) p.meet = ymd(new Date(Date.now() + 7 * 864e5))
  if (!p.peerWeather) p.peerWeather = { k: 'sunny', at: Date.now() }
}
export function refreshDemo() {
  const p = db.pacts.find(x => x.kind === 'demo')
  if (!p) return
  const before = JSON.stringify([p.met, p.meet])
  backfillDemo(p)
  if (Date.now() - (p.peerWeather?.at ?? 0) > 20 * 3600e3) p.peerWeather = { k: 'sunny', at: Date.now() }
  if (JSON.stringify([p.met, p.meet]) !== before) save()
}

/** 示例纸约：你说一句轻语或叠一颗星，凡几过一会儿回一句 */
const BACK: Record<string, string> = { miss: 'miss', morning: 'morning', night: 'night', hug: 'hug', pat: 'pat', cheer: 'hug', star: 'star' }
export function demoNudge(p: PactRec, k: string) {
  setTimeout(() => {
    const back = BACK[k] ?? 'miss'
    enqueue(p.id, { kind: 'nudge', k: back, who: '凡几', mine: true, at: Date.now() })
    bumpNudge(p.id, back)
    if (back === 'star') {
      localStorage.setItem(`fanji.stars.${p.id}`, String(Number(localStorage.getItem(`fanji.stars.${p.id}`) || 0) + 1))
      window.dispatchEvent(new CustomEvent('fanji-notice', { detail: '凡几 也给你回折了一颗星星，落进了纸庭' }))
    } else {
      const nd = NUDGE_OF(back)!
      window.dispatchEvent(new CustomEvent('fanji-notice', { detail: `凡几 也${nd.say}` }))
    }
  }, 2400)
}
export function demoWeather(p: PactRec, k: string) {
  setTimeout(() => {
    const sad = k === 'rain' || k === 'storm' || k === 'snow'
    if (sad) {
      enqueue(p.id, { kind: 'nudge', k: 'hug', who: '凡几', mine: true, at: Date.now() })
      bumpNudge(p.id, 'hug')
      window.dispatchEvent(new CustomEvent('fanji-notice', { detail: `凡几 看见你那边${WEATHER_OF(k)!.n}，抱了抱你 🫂` }))
    } else {
      p.peerWeather = { k: 'sunny', at: Date.now() }; save()
      enqueue(p.id, { kind: 'weather', k: 'sunny', who: '凡几', at: Date.now() })
      window.dispatchEvent(new CustomEvent('fanji-notice', { detail: '凡几 那边也是晴天 ☀️' }))
    }
  }, 2600)
}

/** 示例纸约里，你寄出的折物会被“凡几”拆开、放进纸庭，并在背面回一句；第一只还会给你回折一封带八音盒旋律的羁绊纸笺 */
const REPLIES = ['收到啦，它现在在纸庭里跑来跑去。', '拆开的时候笑出了声。', '我把它放在伞旁边了。', '它好像和小狗成了朋友。', '嗯，我也是。', '下次见面当面说。']
const ECHO_FOLDS: [string, string][] = [
  ['千纸鹤', '看到你折来的心意，我也回折一只纸鹤飞去找它。'],
  ['星星', '把今晚最亮的一颗小星星回折给你，让它们在庭里作伴。'],
  ['小船', '折一只小纸船顺水漂回来，接住你的话。'],
]
export function demoReply(noteIds: string[]) {
  noteIds.forEach((id, i) => {
    setTimeout(() => {
      const n = db.notes.find(x => x.id === id); if (!n || n.status !== 'sent') return
      n.receipt = { opened: Date.now() }; save()
      setTimeout(() => {
        if (n.status !== 'sent') return
        n.receipt = { ...n.receipt, released: Date.now() }
        n.reply = REPLIES[Math.floor(Math.random() * REPLIES.length)]; n.replyAt = Date.now(); n.replyBy = 'peer'
        // 第一只折物额外收到一封「回折一封 · 两相羁绊」示例回礼，单人也能立即体验回折红线与双人合折
        if (i === 0) {
          const [echoPhrase, echoText] = ECHO_FOLDS[Math.floor(Math.random() * ECHO_FOLDS.length)]
          const echoId = uid(10)
          db.notes.push({
            id: echoId,
            pact: n.pact,
            from: 'peer',
            author: '凡几',
            text: echoText,
            phrase: echoPhrase,
            paper: 'love',
            cover: `回折·${n.phrase.slice(0, 6)}`,
            created: Date.now(),
            status: 'arrived',
            box: 'plane:' + echoId,
            mood: 'love',
            melody: [3, 4, 5, 6, 5, 4, 3, 5],
            replyTo: { id: n.id, phrase: n.phrase, author: n.author },
          })
          save()
          window.dispatchEvent(new CustomEvent('fanji-notice', { detail: `⇄ 凡几 把你的${n.phrase}放进纸庭，还回折了一只带八音盒旋律的「${echoPhrase}」到橱柜！` }))
          return
        }
        save()
        window.dispatchEvent(new CustomEvent('fanji-notice', { detail: `凡几 把你写的${n.phrase}放进了纸庭，还在背面写了一句话` }))
      }, 2500)
      window.dispatchEvent(new CustomEvent('fanji-notice', { detail: `凡几 拆开了你写的${n.phrase}` }))
    }, 2500 + i * 1800)
  })
}
