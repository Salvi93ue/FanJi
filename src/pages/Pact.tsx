import { useEffect, useMemo, useRef, useState } from 'react'
import {
  db, save, uid, inCabinet, isInTransit, todayOpened, pactOf, isFav, toggleFav, MOOD_CN,
  cleanMelody, cleanReplyBond, consumePendingReply,
  type NoteRec, type PactRec, type BoxRec, type ReplyBond,
} from '../store'
import { compose, suggestFromNote, detectEmotion, describe, PAPER } from '../engine/compose'
import { RULES, ELEMENT_RULES, ruleName } from '../engine/rules'
import { SCENES, type SceneId } from '../engine/scenes'
import { aiSuggest, aiReact, aiPolishDiary, getAiConfig } from '../ai'
import { FoldCanvas } from '../ui/FoldCanvas'
import { GardenView } from '../ui/GardenView'
import { Letter } from '../ui/Letter'
import { DrawingPad } from '../ui/DrawingPad'
import { DrawingView } from '../ui/DrawingView'
import { BoxSeal, QR } from '../ui/Anim'
import { getWorld, saveWorld, tickPactRuntime, formatTransitEta } from '../worlds'
import { DRAWING_PHRASES, cleanDrawing, cloneDrawing, isEmptyDrawing, type Drawing } from '../drawing'
import { sealAndSend, sendPlane, canRecall, recall, inviteLink, online, sendStar, sendScene, isLocalUrl } from '../sync'
import { demoReply } from '../demo'
import { sfx, MUSIC_BOX_NOTES, MUSIC_BOX_PRESETS } from '../sfx'
import { go, toast, useStore } from '../App'
import { PactStrip } from '../ui/PactStrip'
import { PostcardModal } from '../ui/Postcard'
import { memoryScrollPostcard } from '../postcard'
import { openYearEndBookPrint } from '../printBook'
import { evaluateStamps } from '../stamps'
import { todayPrompt, todayFortune, FORTUNES, MOOD_LINES, festivalToday, ymd, NUDGES } from '../prompts'
import { drainQueue, nudgeCounts } from '../store'

export function PactPage({ id, tab, focus }: { id: string; tab: string; focus?: string }) {
  useStore()
  const p = pactOf(id)
  if (!p) return <div className="page empty">找不到这个纸约。<br /><button className="btn" onClick={() => go('/')}>回首页</button></div>
  const cab = db.notes.filter(n => n.pact === p.id && inCabinet(n, p)).length
  return (
    <>
      <div className="page" style={{ paddingTop: 0 }}>
        <div className="row" style={{ marginBottom: '.6rem' }}>
          <div className="title" style={{ fontSize: '1.15rem' }}>{p.kind === 'self' ? '写给未来的自己' : <>我 <span className="muted">⇄</span> {p.peer}</>}</div>
          {p.kind === 'duo' && !p.joined && <span className="tag zhu">等 TA 接受纸约</span>}
          {p.kind === 'demo' && <span className="tag">示例纸约</span>}
          <div className="tabs desk">{TABS.map(t => <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => go(`/p/${p.id}/${t.k}`)}>{t.n}{t.k === 'cabinet' && cab ? ` · ${cab}` : ''}</button>)}</div>
        </div>
        <PactStrip p={p} />
        {tab === 'write' && <Write key={p.id} p={p} />}
        {tab === 'cabinet' && <Cabinet p={p} />}
        {tab === 'garden' && <Garden p={p} focus={focus} />}
        {tab === 'book' && <Book p={p} />}
      </div>
      <nav className="bottom-nav">{TABS.map(t => <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => go(`/p/${p.id}/${t.k}`)}>{t.icon}<span>{t.n}{t.k === 'cabinet' && cab ? ` ${cab}` : ''}</span></button>)}</nav>
    </>
  )
}

const I = (d: string) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d={d} /></svg>
const TABS = [
  { k: 'cabinet', n: '橱柜', icon: I('M4 3h16v18H4zM4 9h16M4 15h16M12 3v18') },
  { k: 'garden', n: '纸庭', icon: I('M3 17c3-5 6-7 9-7s6 2 9 7M2 20h20M8 10l2-5 3 3 2-4') },
  { k: 'write', n: '落笔', icon: I('M4 20l4-1 11-11-3-3L5 16zM14 6l3 3') },
  { k: 'book', n: '笺谱', icon: I('M4 4h7a3 3 0 013 3v13a2 2 0 00-2-2H4zM20 4h-5a3 3 0 00-1 .2M20 4v14h-6') },
]

// 温和治愈系纸背谐音小签（有活、不尴尬、无雷区）
const PUN_SLIPS: { match: RegExp; tag: string; line: string }[] = [
  { match: /鹤/, tag: '鹤你同行', line: '折一只千纸鹤，祝你今天“鹤”颜悦色、慢步也有好风。' },
  { match: /猫/, tag: '喵不可言', line: '纸猫已经帮你踩稳今天的节奏，宜贴贴、忌内耗。' },
  { match: /狗/, tag: '旺旺护体', line: '显眼包小狗已就位，坏天气全帮你摇尾巴扇走。' },
  { match: /奶茶|甜|蛋糕|糖/, tag: '莓烦恼', line: '热量归风，快乐归你；没有什么是一杯全糖解决不了的。' },
  { match: /咖啡/, tag: '啡你莫属', line: '美式续命管够，但今晚记得“咖”紧时间早点睡。' },
  { match: /锦鲤|鱼/, tag: '鲤所当然', line: '好运“鲤”所当然游向你，顺便宜理直气壮摸会儿鱼。' },
  { match: /灯|烛|星|月/, tag: '橘事顺意', line: '暖灯一盏替你留着，今晚“橘”事顺意，慢一点也没关系。' },
  { match: /熊猫|竹/, tag: '竹够松弛', line: '今天“竹”够松弛就好，剩下的交给纸庭里的小生灵操心。' },
  { match: /伞|雨|云/, tag: '晴投意合', line: '乌云先替你存进纸匣，等雨停了，“晴”投意合见彩虹。' },
]

function localFortuneLine(phrase: string, offset = 0): { badge: string; line: string; word: string } {
  if (offset === 0 && phrase) {
    const hit = PUN_SLIPS.find(s => s.match.test(phrase))
    if (hit) return { badge: hit.tag, line: hit.line, word: phrase }
  }
  const f = offset === 0 ? todayFortune() : FORTUNES[(FORTUNES.indexOf(todayFortune()) + offset) % FORTUNES.length]
  return { badge: `${f.title} · ${f.luck}`, line: f.line, word: f.word }
}

// ======================= 落笔 + 案头 =======================
const DRAFT = (pact: string) => `fanji.draft.${pact}`
type SlowMode = 'now' | 'demo15s' | 'night22' | 'morn08' | 'custom'
interface Draft {
  text: string; pick: string | null; custom: string; paper: string | null
  cover: string; unlock: string; slowMode: SlowMode
  adv: boolean; mood: string; drawing: Drawing | null; alive: boolean
  melody: number[]; replyTo: ReplyBond | null
}
const blankDraft = (): Draft => ({
  text: '', pick: null, custom: '', paper: null, cover: '', unlock: '', slowMode: 'now',
  adv: false, mood: '', drawing: null, alive: true, melody: [], replyTo: null,
})
const readDraft = (pact: string): Draft => {
  const d = blankDraft()
  try {
    const raw = localStorage.getItem(DRAFT(pact))
    if (raw) {
      const o = JSON.parse(raw) as Record<string, unknown>
      if (typeof o.text === 'string') d.text = o.text.slice(0, 500)
      if (typeof o.pick === 'string') d.pick = o.pick.slice(0, 16)
      if (typeof o.custom === 'string') d.custom = o.custom.slice(0, 16)
      if (typeof o.paper === 'string' && PAPER[o.paper]) d.paper = o.paper
      if (typeof o.cover === 'string') d.cover = o.cover.slice(0, 12)
      if (typeof o.unlock === 'string') d.unlock = o.unlock.slice(0, 24)
      if (o.slowMode === 'demo15s' || o.slowMode === 'night22' || o.slowMode === 'morn08' || o.slowMode === 'custom') d.slowMode = o.slowMode
      d.adv = !!o.adv
      if (typeof o.mood === 'string' && MOOD_CN[o.mood]) d.mood = o.mood
      d.drawing = o.drawing ? cleanDrawing(o.drawing) : null
      d.alive = o.alive !== false
      d.melody = cleanMelody(o.melody) ?? []
      d.replyTo = cleanReplyBond(o.replyTo) ?? null
    }
  } catch {}
  const pending = consumePendingReply(pact)
  if (pending) d.replyTo = pending
  return d
}

function computeSlowUnlock(mode: SlowMode, customStr: string, kind: PactRec['kind']): number | undefined {
  const now = Date.now()
  if (mode === 'demo15s') return now + 15_000
  if (mode === 'night22') {
    const d = new Date(now)
    d.setHours(22, 0, 0, 0)
    if (d.getTime() <= now + 60_000) d.setDate(d.getDate() + 1)
    return d.getTime()
  }
  if (mode === 'morn08') {
    const d = new Date(now)
    d.setHours(8, 0, 0, 0)
    if (d.getTime() <= now + 60_000) d.setDate(d.getDate() + 1)
    return d.getTime()
  }
  if (mode === 'custom' && customStr) {
    const t = new Date(customStr).getTime()
    return Number.isFinite(t) ? t : undefined
  }
  return kind === 'self' ? now + 24 * 3600e3 : undefined
}
const hasDraw = (n: NoteRec) => !isEmptyDrawing(n.drawing)
const MOODS: [string, string][] = [['plain', '平常'], ['miss', '想念'], ['love', '心动'], ['happy', '开心'], ['proud', '骄傲'], ['grateful', '感激'], ['hopeful', '期待'], ['calm', '平静'], ['shy', '害羞'], ['tired', '累了'], ['anxious', '有点不安'], ['wronged', '委屈'], ['sad', '难过'], ['sorry', '抱歉']]

function Write({ p }: { p: PactRec }) {
  const [init] = useState(() => readDraft(p.id))
  const [text, setText] = useState(init.text)
  const [pick, setPick] = useState<string | null>(init.pick)
  const [custom, setCustom] = useState(init.custom)
  const [paper, setPaper] = useState<string | null>(init.paper)
  const [cover, setCover] = useState(init.cover)
  const [unlock, setUnlock] = useState(init.unlock)
  const [slowMode, setSlowMode] = useState<SlowMode>(init.slowMode)
  const [adv, setAdv] = useState(init.adv)
  const [mood, setMood] = useState(init.mood)
  const [drawing, setDrawing] = useState<Drawing | null>(init.drawing)
  const [alive, setAlive] = useState(init.alive)
  const [melody, setMelody] = useState<number[]>(init.melody)
  const [replyTo, setReplyTo] = useState<ReplyBond | null>(init.replyTo)
  const [pOff, setPOff] = useState(0)
  const prompt = todayPrompt(pOff)
  const [folding, setFolding] = useState<string | null>(null)
  // 灵犀一折推荐态
  const [aiItems, setAiItems] = useState<{ phrase: string; reason: string; mood?: string; paper?: string }[] | null>(null)
  const [aiSource, setAiSource] = useState<'ai' | 'local' | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  // 纸背吉签（可展开收起，折后自动赠一句温润笺语）
  const [slipOpen, setSlipOpen] = useState(false)
  const [slipOff, setSlipOff] = useState(0)
  const [fortuneNote, setFortuneNote] = useState<{ badge: string; line: string; source: 'ai' | 'local'; word?: string } | null>(null)
  // 「加点心意」渐进展开区（情境封条 / 暗号 / 藏话日历 / 金箔暗签 / 心意兑换券）
  const [extrasOpen, setExtrasOpen] = useState(false)
  const [openWhen, setOpenWhen] = useState('')
  const [riddleQ, setRiddleQ] = useState('')
  const [riddleA, setRiddleA] = useState('')
  const [hideEta, setHideEta] = useState(false)
  const [scratchText, setScratchText] = useState('')
  const [couponTitle, setCouponTitle] = useState('')
  const [couponDetail, setCouponDetail] = useState('')

  const skipSave = useRef(false)
  const hasText = text.trim().length > 0
  const drawingOn = !isEmptyDrawing(drawing)
  const localSugg = useMemo(() => hasText ? suggestFromNote(text) : [], [text, hasText])
  const sugg = useMemo(() => {
    if (!hasText) return []
    if (aiItems && aiItems.length) {
      return aiItems.map(it => ({ phrase: it.phrase, concept: compose(it.phrase), reason: it.reason, mood: it.mood, paper: it.paper }))
    }
    return localSugg.map(s => ({ ...s, mood: undefined as string | undefined, paper: undefined as string | undefined }))
  }, [hasText, aiItems, localSugg])

  // 文字改动清空旧一次灵犀推荐结果，回到实时本心推荐
  useEffect(() => { setAiItems(null); setAiSource(null) }, [text])

  const drawFolds = useMemo(() => DRAWING_PHRASES.map(phrase => ({ phrase, concept: compose(phrase), reason: '不用认画，挑一个喜欢的', mood: undefined as string | undefined, paper: undefined as string | undefined })), [])
  const emo = useMemo(() => detectEmotion(text, mood), [text, mood])
  const phrase = custom.trim() || pick || (hasText ? sugg[0]?.phrase : '') || (drawingOn ? DRAWING_PHRASES[0] : '')
  const concept = useMemo(() => phrase ? compose(phrase) : null, [phrase])
  const paperKey = paper ?? emo
  const ok = (hasText || drawingOn) && !!phrase

  useEffect(() => {
    if (skipSave.current) { skipSave.current = false; return }
    const d: Draft = { text, pick, custom, paper, cover, unlock, slowMode, adv, mood, drawing, alive, melody, replyTo }
    try { localStorage.setItem(DRAFT(p.id), JSON.stringify(d)) } catch {}
  }, [p.id, text, pick, custom, paper, cover, unlock, slowMode, adv, mood, drawing, alive, melody, replyTo])

  const askLingxi = async () => {
    if (!hasText || aiBusy) return
    setAiBusy(true)
    const res = await aiSuggest(text)
    setAiBusy(false)
    if (res.items.length) {
      setAiItems(res.items)
      setAiSource(res.fromAi ? 'ai' : 'local')
      setPick(res.items[0].phrase)
      setCustom('')
      if (res.items[0].mood && MOOD_CN[res.items[0].mood]) setMood(res.items[0].mood)
      if (res.items[0].paper && PAPER[res.items[0].paper]) setPaper(res.items[0].paper)
      sfx.tap()
      toast(res.fromAi ? '✦ 灵犀已为你挑好折法' : '已按本心引擎为你挑好折法（无需 AI 也能秒出）')
    }
  }

  const reset = () => {
    skipSave.current = true
    try { localStorage.removeItem(DRAFT(p.id)) } catch {}
    setText(''); setPick(null); setCustom(''); setCover(''); setUnlock(''); setSlowMode('now')
    setAdv(false); setPaper(null); setMood(''); setDrawing(null); setAlive(true); setFolding(null)
    setMelody([]); setReplyTo(null)
    setOpenWhen(''); setRiddleQ(''); setRiddleA(''); setHideEta(false)
    setScratchText(''); setCouponTitle(''); setCouponDetail(''); setExtrasOpen(false)
    setAiItems(null); setAiSource(null)
  }

  const fold = () => {
    if (!ok) return
    const snapPhrase = phrase
    const snapText = text.trim()
    const resolvedUnlock = computeSlowUnlock(slowMode, unlock, p.kind)
    const slowDelayMs = slowMode === 'demo15s' ? 15_000 : undefined
    const n: NoteRec = {
      id: uid(10), pact: p.id, from: 'me', author: db.profile!.name, text: snapText, phrase: snapPhrase,
      paper: paperKey, cover: cover.trim() || (replyTo ? `回折·${replyTo.phrase.slice(0, 6)}` : undefined),
      unlockAt: slowDelayMs ? undefined : resolvedUnlock,
      slowDelayMs,
      slowLanded: !slowDelayMs && (!resolvedUnlock || resolvedUnlock <= Date.now()),
      created: Date.now(), status: 'draft', adventurous: adv,
      drawing: drawingOn && drawing ? cloneDrawing(drawing) : undefined,
      alive: drawingOn && alive ? true : undefined,
      mood: mood || emo,
      melody: melody.length ? [...melody] : undefined,
      replyTo: replyTo ?? undefined,
      openWhen: openWhen.trim() ? openWhen.trim().slice(0, 32) : undefined,
      riddle: riddleQ.trim() && riddleA.trim() ? { q: riddleQ.trim().slice(0, 60), a: riddleA.trim().slice(0, 24) } : undefined,
      hideEta: hideEta && (!!slowDelayMs || !!(resolvedUnlock && resolvedUnlock > Date.now())) ? true : undefined,
      scratchText: scratchText.trim() ? scratchText.trim().slice(0, 100) : undefined,
      coupon: couponTitle.trim() ? { title: couponTitle.trim().slice(0, 28), detail: couponDetail.trim().slice(0, 60) || undefined } : undefined,
    }
    setFolding(n.id)
    sfx.fold()
    db.notes.push(n); save()
    // 折后生成一句温润纸背笺语（优先本地秒出，开启灵思时静默润色升级）
    const loc = localFortuneLine(snapPhrase, 0)
    setFortuneNote({ badge: loc.badge, line: loc.line, source: 'local', word: loc.word })
    setSlipOpen(true)
    if (getAiConfig().enabled) {
      aiReact({ phrase: snapPhrase, text: snapText, scene: p.sceneId }).then(r => {
        if (r?.reply) setFortuneNote({ badge: '✦ 灵犀笺语', line: r.reply, source: 'ai', word: snapPhrase })
      }).catch(() => {})
    }
  }

  const curSlip = fortuneNote ?? { ...localFortuneLine(phrase, slipOff), source: 'local' as const }

  return (
    <div className="desk">
      <div className="col">
        {replyTo && (
          <div className="paper reply-banner fadeup">
            <div>
              <b>⇄ 正在回折 {replyTo.author} 的「{replyTo.phrase}」</b>
              <div className="faint">折好寄出后，这只回礼会与 TA 的「{replyTo.phrase}」结成两相红线羁绊，在纸庭主动寻路贴贴。</div>
            </div>
            <button type="button" className="btn ghost sm" onClick={() => setReplyTo(null)}>取消回折</button>
          </div>
        )}
        <div className="paper sheet">
          <span className="count faint">{text.length}/500</span>
          <div className="faint" style={{ marginBottom: '.3rem' }}>写给 {p.kind === 'self' ? '以后的自己' : p.peer}</div>
          <textarea value={text} maxLength={500} onChange={e => setText(e.target.value)} placeholder={'想到什么就写什么。\n比如：今天下大雨没带伞，想你。'} />
          <div className="inspire">
            <span className="ins-tag">今日纸题</span>
            <span className="ins-q">{prompt}</span>
            <button type="button" className="ins-b" onClick={() => setPOff(v => v + 1)} title="换一题">换一题</button>
            <button type="button" className="ins-b on" onClick={() => setText(t => (t.trim() ? t.replace(/\s*$/, '\n') : '') + prompt + '\n')} title="把这题写进纸里">写这题</button>
          </div>
        </div>
        <div className="paper" style={{ padding: '.9rem 1rem' }}>
          <div className="row" style={{ marginBottom: '.45rem' }}>
            <div className="title" style={{ fontSize: '1rem' }}>也可以画下来</div>
            <span className="faint" style={{ marginLeft: 'auto' }}>{drawingOn ? '画和字可以一起寄' : '只画不写，也算一张纸笺'}</span>
          </div>
          <DrawingPad value={drawing} onChange={setDrawing} paper={paperKey} />
          {drawingOn && (
            <label className="alive-toggle">
              <input type="checkbox" checked={alive} onChange={e => setAlive(e.target.checked)} />
              <span><b>让画活过来</b>：放进纸庭以后，它就长成你画的样子，自己走来走去（脾气按折法来）。</span>
            </label>
          )}
        </div>
        {(sugg.length > 0 || (drawingOn && !hasText)) && (
          <div>
            <div className="row" style={{ margin: '.2rem 0 .45rem', alignItems: 'center' }}>
              <span className="faint">{hasText ? '这张纸可以折成……' : '不用认画，挑一个折法'}</span>
              {hasText && (
                <>
                  <span className={'src-badge ' + (aiSource === 'ai' ? 'ai' : 'local')}>
                    {aiSource === 'ai' ? '✦ 灵犀推荐' : '本心推荐'}
                  </span>
                  <button
                    type="button"
                    className="ins-b lingxi-btn"
                    style={{ marginLeft: 'auto' }}
                    disabled={aiBusy}
                    onClick={() => void askLingxi()}
                    title="让灵犀按你的句子挑折法（未配置 AI 时秒级回退本地推荐）"
                  >
                    {aiBusy ? '灵犀思索中…' : '✦ 灵犀一折'}
                  </button>
                </>
              )}
            </div>
            <div className="folds">{(hasText ? sugg : drawFolds).map(s => (
              <div
                key={s.phrase}
                className={'paper fold-card' + (phrase === s.phrase && !custom ? ' on' : '')}
                onClick={() => {
                  setPick(s.phrase); setCustom('')
                  if (s.mood && MOOD_CN[s.mood]) setMood(s.mood)
                  if (s.paper && PAPER[s.paper]) setPaper(s.paper)
                }}
              >
                <FoldCanvas concept={s.concept} paper={paperKey} />
                <div className="nm">{s.phrase}</div><div className="why">{s.reason}</div>
              </div>
            ))}</div>
          </div>
        )}
        <div className="paper" style={{ padding: '1rem 1.1rem' }}>
          <div className="field"><label>或者，想把它折成什么都行（写一个词）</label>
            <input className="input" value={custom} onChange={e => setCustom(e.target.value)} placeholder="会飞的鲸鱼 / 奶茶 / 锦鲤 / 孔明灯 / 冰糖葫芦…" maxLength={16} /></div>
          <div className="row" style={{ marginTop: '.8rem' }}>
            <span className="faint">纸色</span>
            <div className="colors">{Object.entries(PAPER).map(([k, v]) => <button key={k} title={v.name} className={paperKey === k ? 'on' : ''} style={{ background: `hsl(${v.h} ${v.s}% ${v.l}%)` }} onClick={() => setPaper(k)} />)}</div>
            <span className="faint">{PAPER[paperKey]?.name}{!paper && text && '（按心情）'}</span>
          </div>
          <div className="row" style={{ marginTop: '.6rem' }}>
            <span className="faint">纸笺心情</span>
            <div className="dj-moods">{MOODS.map(([k, n]) => (
              <button type="button" key={k} className={'dj-mood' + (mood === k ? ' on' : '')} onClick={() => setMood(mood === k ? '' : k)}>{n}</button>
            ))}</div>
            <span className="faint">可选，写不写都不影响折法</span>
          </div>
          {(mood || emo) !== 'plain' && MOOD_LINES[mood || emo] && (
            <div className="mood-lines">
              <span className="faint">不知道怎么说？</span>
              {MOOD_LINES[mood || emo].map(l => <button type="button" key={l} className="ml" onClick={() => setText(t => (t ? t + (/[\n，。！？…]$/.test(t) ? '' : '，') : '') + l)}>{l}</button>)}
            </div>
          )}
          <div className="row" style={{ marginTop: '.6rem' }}>
            <div className="field grow"><label>封面小字（对方拆之前只看得到这行）</label><input className="input" value={cover} maxLength={12} onChange={e => setCover(e.target.value)} placeholder={replyTo ? `回折·${replyTo.phrase.slice(0, 6)}` : '下雨那天'} /></div>
          </div>

          {/* 慢递邮戳与飞鸽预告 */}
          <div className="slow-box">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
              <span className="faint">🕊️ 慢递邮戳（未到点前对方纸庭会有信鸽巡航预告）</span>
              {slowMode !== 'now' && <span className="postmark-stamp">慢递邮戳</span>}
            </div>
            <div className="dj-moods">
              {([
                ['now', p.kind === 'self' ? '明天此时（默认）' : '即刻飞达'],
                ['demo15s', '15秒慢递（体验飞鸽）'],
                ['night22', '今夜 22:00 · 晚安戳'],
                ['morn08', '明晨 08:00 · 晨光戳'],
                ['custom', '自选钟点'],
              ] as [SlowMode, string][]).map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  className={'dj-mood' + (slowMode === k ? ' on' : '')}
                  onClick={() => { setSlowMode(k); sfx.tap() }}
                >{label}</button>
              ))}
            </div>
            {slowMode === 'custom' && (
              <div style={{ marginTop: '.45rem' }}>
                <input className="input" type="datetime-local" value={unlock} onChange={e => setUnlock(e.target.value)} />
              </div>
            )}
          </div>

          {/* 八音盒旋律纸孔条 */}
          <div className="musicbox-card">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.35rem' }}>
              <span className="faint">♪ 八音盒纸孔条（封入 ≤12 颗五声音符，TA 拆信瞬间自动轻响）</span>
              <span className="faint">{melody.length}/12</span>
            </div>
            <div className="mb-keys" role="group" aria-label="五声八音盒琴键">
              {MUSIC_BOX_NOTES.map(n => (
                <button
                  type="button"
                  key={n.idx}
                  className="mb-key"
                  disabled={melody.length >= 12}
                  onClick={() => {
                    sfx.musicNote(n.idx)
                    setMelody(m => m.length < 12 ? [...m, n.idx] : m)
                  }}
                >
                  <b>{n.jianpu}</b>
                  <small>{n.name}</small>
                </button>
              ))}
            </div>
            <div className="row" style={{ marginTop: '.45rem', gap: '.35rem', flexWrap: 'wrap' }}>
              <span className="faint" style={{ fontSize: '.76rem' }}>随手谱曲：</span>
              {MUSIC_BOX_PRESETS.map(pr => (
                <button
                  type="button"
                  key={pr.name}
                  className="ins-b"
                  onClick={() => { setMelody(pr.notes); sfx.playMelody(pr.notes, 0.24) }}
                >♪ {pr.name}</button>
              ))}
              {melody.length > 0 && (
                <div className="row" style={{ marginLeft: 'auto', gap: '.3rem' }}>
                  <button type="button" className="ins-b on" onClick={() => sfx.playMelody(melody, 0.26)}>▶ 试听</button>
                  <button type="button" className="ins-b" onClick={() => setMelody(m => m.slice(0, -1))}>退一格</button>
                  <button type="button" className="ins-b" onClick={() => setMelody([])}>清空</button>
                </div>
              )}
            </div>
            {melody.length > 0 && (
              <div className="mb-strip" aria-label="已打孔的八音盒纸带">
                {melody.map((idx, i) => (
                  <span key={i} className="mb-dot" title={MUSIC_BOX_NOTES[idx]?.name}>
                    {MUSIC_BOX_NOTES[idx]?.jianpu}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 渐进展开：加点心意（情境封条 / 金箔暗签 / 心意兑换券 / 不预告藏话） */}
          <div style={{ marginTop: '.6rem' }}>
            <button type="button" className="btn ghost sm" onClick={() => setExtrasOpen(v => !v)} aria-expanded={extrasOpen}>
              {extrasOpen ? '▴ 收起心意封条与暗签' : '＋ 加点心意（情境封条 / 金箔刮刮 / 心意券 / 藏话日历）'}
              {(openWhen || scratchText || couponTitle || hideEta) && <span className="tag" style={{ marginLeft: '.35rem' }}>已选</span>}
            </button>
            {extrasOpen && (
              <div className="cloud-box fadeup" style={{ marginTop: '.45rem', display: 'flex', flexDirection: 'column', gap: '.55rem' }}>
                <div className="field">
                  <label>情境拆封封条（Open When，选填）</label>
                  <div className="row" style={{ gap: '.3rem', flexWrap: 'wrap', marginBottom: '.25rem' }}>
                    {['当你难过时再拆', '当你下雨天再拆', '当你睡不着时再拆', '当你特别想我时再拆'].map(preset => (
                      <button key={preset} type="button" className="tag" style={{ cursor: 'pointer', border: 0 }} onClick={() => setOpenWhen(preset)}>{preset}</button>
                    ))}
                  </div>
                  <input className="input" maxLength={32} value={openWhen} onChange={e => setOpenWhen(e.target.value)} placeholder="如：当你加班很累时再拆" />
                </div>
                <div className="row" style={{ gap: '.45rem', flexWrap: 'wrap' }}>
                  <input className="input grow" maxLength={60} value={riddleQ} onChange={e => setRiddleQ(e.target.value)} placeholder="拆信暗号提问（选填，如：我们第一次见面在哪）" />
                  <input className="input" style={{ width: 150 }} maxLength={24} value={riddleA} onChange={e => setRiddleA(e.target.value)} placeholder="暗号答案" />
                </div>
                <div className="field">
                  <label>宣纸金箔刮刮暗签（对方需用手指刮开金箔才能看见，选填）</label>
                  <input className="input" maxLength={100} value={scratchText} onChange={e => setScratchText(e.target.value)} placeholder="藏一句最害羞或最惊喜的悄悄话（≤100字）" />
                </div>
                <div className="field">
                  <label>夹带心意兑换券（线下趣味约定，无任何真实消费，选填）</label>
                  <div className="row" style={{ gap: '.3rem', flexWrap: 'wrap', marginBottom: '.25rem' }}>
                    {['下次见面请喝奶茶券', '免费揉肩十分钟券', '无条件不生气券', '陪看一场电影券'].map(c => (
                      <button key={c} type="button" className="tag" style={{ cursor: 'pointer', border: 0 }} onClick={() => setCouponTitle(c)}>{c}</button>
                    ))}
                  </div>
                  <div className="row" style={{ gap: '.45rem', flexWrap: 'wrap' }}>
                    <input className="input grow" maxLength={28} value={couponTitle} onChange={e => setCouponTitle(e.target.value)} placeholder="兑换券标题（如：奶茶券）" />
                    <input className="input grow" maxLength={60} value={couponDetail} onChange={e => setCouponDetail(e.target.value)} placeholder="补充说明（选填，如：加双倍珍珠）" />
                  </div>
                </div>
                {(slowMode !== 'now') && (
                  <label className="row faint" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={hideEta} onChange={e => setHideEta(e.target.checked)} />
                    <span>不预告藏话日历（到点前在对方橱柜完全隐藏，那天突然像偶遇一样浮出来）</span>
                  </label>
                )}
              </div>
            )}
          </div>

          <label className="row faint" style={{ marginTop: '.55rem', cursor: 'pointer' }}><input type="checkbox" checked={adv} onChange={e => setAdv(e.target.checked)} />允许它冒险（难过的纸笺默认受保护，不会被吞、不怕雷）</label>
          <div style={{ marginTop: '.45rem' }}>
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                const worry = window.prompt('情绪告别折袋：写一句今天想放下的烦恼（仅本机释放，不会寄给对方）')
                if (worry && worry.trim()) {
                  sfx.fold()
                  toast('🍃 已折进告别袋并盖上「放飞」印章，愿此刻轻松一些')
                }
              }}
            >🍃 写进情绪告别折袋</button>
          </div>
        </div>
      </div>
      <div className="col">
        <div className="paper" style={{ padding: '1rem', textAlign: 'center' }}>
          {concept ? (
            <>
              {folding ? <FoldCanvas key={folding} concept={concept} paper={paperKey} mode="fold" style={{ width: '100%', aspectRatio: '1.2' }} size={1.3} onDone={() => { sfx.crease(); setTimeout(() => { reset(); toast('折好了，放在案头上') }, 500) }} />
                : <FoldCanvas concept={concept} paper={paperKey} mode="loop" style={{ width: '100%', aspectRatio: '1.2' }} size={1.3} />}
              <div className="title" style={{ fontSize: '1.3rem' }}>{concept.name}</div>
              <div style={{ margin: '.3rem 0' }}>{describe(concept).map(t => <span className="tag" key={t}>{t}</span>)}</div>
              <div className="origin">{concept.origin}</div>
            </>
          ) : <div className="empty" style={{ padding: '2rem 0' }}><FoldCanvas phrase="千纸鹤" mode="loop" style={{ width: 160, height: 160 }} /><div>写一句，或者画一张，看看它会被折成什么</div></div>}
          <button className="btn zhu" style={{ marginTop: '.8rem', width: '100%' }} disabled={!ok || !!folding} onClick={fold}>折好，放上案头</button>
          {/* 可折叠的温润纸背吉签 */}
          <div className="fortune-bar">
            <button type="button" className="fortune-toggle" onClick={() => setSlipOpen(v => !v)} aria-expanded={slipOpen}>
              <span className="fortune-badge">{curSlip.badge}</span>
              <span className="faint">{slipOpen ? '收起笺语 ▴' : '拆一签纸背笺语 ▾'}</span>
            </button>
            {slipOpen && (
              <div className="fortune-body fadeup">
                <p>{curSlip.line}</p>
                <div className="row" style={{ justifyContent: 'space-between', marginTop: '.35rem' }}>
                  <span className="faint">{curSlip.source === 'ai' ? '✦ 灵犀赠语' : '本心吉签'}</span>
                  <div className="row" style={{ gap: '.35rem' }}>
                    {curSlip.word && <button type="button" className="ins-b on" onClick={() => { setCustom(curSlip.word!); sfx.tap() }}>折只「{curSlip.word}」</button>}
                    <button type="button" className="ins-b" onClick={() => { setFortuneNote(null); setSlipOff(v => v + 1); sfx.tap() }}>再抽一签</button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        <DeskTable p={p} />
      </div>
    </div>
  )
}

function DeskTable({ p }: { p: PactRec }) {
  const drafts = db.notes.filter(n => n.pact === p.id && n.from === 'me' && n.status === 'draft')
  const [sel, setSel] = useState<string[]>([])
  const [slow, setSlow] = useState(0)
  const [sealing, setSealing] = useState<null | { count: number; res?: Awaited<ReturnType<typeof sealAndSend>>; anim: boolean }>(null)
  const out = db.boxes.filter(b => b.pact === p.id && b.dir === 'out').slice().reverse()
  const toggle = (id: string) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  const [busy, setBusy] = useState(false)
  const doSeal = async () => {
    if (busy) return
    const ids = (sel.length ? sel : drafts.map(d => d.id)).filter(id => db.notes.find(n => n.id === id)?.status === 'draft')
    if (!ids.length) return
    setBusy(true)
    setSealing({ count: ids.length, anim: true }); sfx.seal()
    if (p.kind === 'self' || p.kind === 'demo') {
      const id = uid(8)
      const now0 = Date.now()
      db.boxes.push({ id, pact: p.id, dir: 'out', notes: ids, sealed: now0, slow: slow || undefined })
      for (const n of db.notes.filter(n => ids.includes(n.id))) {
        if (n.slowDelayMs && n.slowDelayMs > 0) {
          n.unlockAt = now0 + n.slowDelayMs
          n.slowLanded = false
        }
        n.box = id
        n.status = p.kind === 'self' ? 'arrived' : 'sent'
        if (p.kind === 'self' && n.unlockAt && n.unlockAt > now0) n.slowLanded = false
      }
      save()
      if (p.kind === 'demo') demoReply(ids)
      setSealing(s => s && { ...s, res: { box: db.boxes[db.boxes.length - 1], link: '', code: '', delivered: true } })
    } else {
      try {
        const res = await sealAndSend(p, ids, slow || undefined)
        setSealing(s => s && { ...s, res })
      } catch (e) {
        setSealing(null); setBusy(false)
        toast(e instanceof Error ? e.message : '纸匣没封好，再试一次')
        return
      }
    }
    setSel([]); setBusy(false)
  }
  const plane = async (id: string) => {
    const target = db.notes.find(x => x.id === id)
    const isSlow = !!(target?.slowDelayMs || (target?.unlockAt && target.unlockAt > Date.now()))
    if (p.kind === 'demo') {
      const n = db.notes.find(x => x.id === id)!
      if (n.slowDelayMs && n.slowDelayMs > 0) { n.unlockAt = Date.now() + n.slowDelayMs; n.slowLanded = false }
      n.status = 'sent'; n.box = 'plane:' + id; save(); demoReply([id]); toast(isSlow ? '🕊️ 慢递纸飞机已启程' : '纸飞机飞走了'); return
    }
    if (!p.joined) { toast('TA 还没接受纸约，纸飞机找不到路。先封成纸匣，用链接发过去吧'); return }
    try {
      const ok = await sendPlane(p, id)
      setSel([])
      toast(ok ? (isSlow ? '🕊️ 慢递飞鸽已启程，到点前会在 TA 的纸庭上空巡航' : '纸飞机飞走了') : '信使不在线，纸飞机先停在发件箱里，联网后会自动飞出去')
    } catch (e) {
      toast(e instanceof Error ? e.message : '纸飞机载不动，换成纸匣吧')
    }
  }
  return (
    <div className="paper" style={{ padding: '1rem 1.1rem' }}>
      <div className="row"><div className="title">案头</div><span className="faint">{drafts.length} 只折好了，还没送出</span></div>
      {drafts.length === 0 ? <div className="faint" style={{ padding: '1rem 0' }}>案头空空的。写一句，折一只。</div> : (
        <>
          <div className="shelf" style={{ marginTop: '.6rem' }}>{drafts.map(n => (
            <div key={n.id} className={'paper item' + (sel.includes(n.id) ? ' sel' : '')} onClick={() => toggle(n.id)}>
              {hasDraw(n) ? <DrawingView drawing={n.drawing} className="dj-thumb" replayable={false} /> : <FoldCanvas phrase={n.phrase} paper={n.paper} />}
              <div className="nm">
                {n.phrase}
                {n.melody?.length ? <span className="item-pill">♪</span> : null}
                {n.replyTo ? <span className="item-pill">⇄</span> : null}
              </div>
              <div className="cover">
                {n.slowDelayMs ? `🕊️ 寄出后 ${Math.round(n.slowDelayMs / 1000)}秒解封` : n.unlockAt && n.unlockAt > Date.now() ? `🕊️ ${formatTransitEta(n.unlockAt)}` : (n.cover || (n.text ? n.text.slice(0, 8) : '画了一张小纸条'))}
              </div>
            </div>
          ))}</div>
          <div className="row" style={{ marginTop: '.8rem' }}>
            <button className="btn zhu" onClick={doSeal}>{sel.length ? `把这 ${sel.length} 只封成纸匣` : `全部封成纸匣（${drafts.length}）`}</button>
            {sel.length === 1 && p.kind !== 'self' && <button className="btn dai" onClick={() => plane(sel[0])}>折成纸飞机直接飞过去</button>}
            {sel.length > 0 && <button className="btn ghost sm" onClick={() => { if (confirm('确定把选中的折物揉掉吗？')) { db.notes = db.notes.filter(n => !sel.includes(n.id)); save(); setSel([]) } }}>揉掉</button>}
          </div>
          <label className="row faint" style={{ marginTop: '.5rem' }}>慢慢拆：每天最多拆
            <select value={slow} onChange={e => setSlow(Number(e.target.value))}><option value={0}>不限</option>{[1, 2, 3, 5].map(n => <option key={n} value={n}>{n}</option>)}</select> 只
          </label>
        </>
      )}
      {out.length > 0 && <div style={{ marginTop: '1rem' }}><div className="faint">送出的纸匣（未拆前可凭令牌从服务端撤回）</div>{out.slice(0, 6).map(b => <SentBox key={b.id} b={b} />)}</div>}
      {sealing && (
        <div className="mask"><div className="paper modal">
          <h3>封纸匣</h3>
          <BoxSeal count={sealing.count} onDone={() => setSealing(s => s && { ...s, anim: false })} />
          {sealing.res && !sealing.anim && (p.kind === 'duo' ? <ShareCard p={p} link={sealing.res.link} code={sealing.res.code} delivered={sealing.res.delivered} /> : <div className="muted fadeup">{p.kind === 'self' ? '纸匣放进了你自己的橱柜，到时候再拆。' : '纸匣寄给了「凡几」，等等看 TA 的回执。'}</div>)}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}><button className="btn" onClick={() => setSealing(null)} disabled={sealing.anim}>好</button></div>
        </div></div>
      )}
    </div>
  )
}

export function ShareCard({ p, link, code, delivered }: { p: PactRec; link: string; code: string; delivered: boolean }) {
  return (
    <div className="fadeup">
      {delivered && <div className="tag" style={{ marginBottom: '.6rem' }}>{p.peer} 已经通过信使收到了，不用再发链接</div>}
      <div className="share">
        <QR text={link} />
        <div className="col" style={{ gap: '.3rem' }}>
          <div className="faint">取件口令</div><div className="code">{code}</div>
          <div className="linkbox">{link}</div>
          <div className="row">
            <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(`${db.profile!.name}给你封了一个纸匣：${link}\n取件口令：${code}`); toast('链接和口令都复制好了') }}>复制</button>
            {'share' in navigator && <button className="btn sm" onClick={() => navigator.share({ title: '凡几 · 纸匣', text: `取件口令：${code}`, url: link }).catch(() => {})}>分享</button>}
          </div>
        </div>
      </div>
      {isLocalUrl(link) && <div className="tag zhu" style={{ whiteSpace: 'normal', lineHeight: 1.6, marginTop: '.6rem' }}>这个链接用的是本机地址，只有连同一个 Wi-Fi 的设备能打开。要让外地的人收到：先做内网穿透（见操作手册），再到右上角 ⚙ 设置里填「对外地址」，重新生成一次链接。</div>}
      <div className="faint" style={{ marginTop: '.6rem' }}>链接和口令最好分开发。链接里的钥匙不会经过服务器，没有口令谁也打不开。</div>
    </div>
  )
}

function SentBox({ b }: { b: BoxRec }) {
  const ns = db.notes.filter(n => n.box === b.id)
  const opened = ns.filter(n => n.receipt?.opened || n.status === 'opened' || n.status === 'released').length
  const [show, setShow] = useState(false)
  const p = pactOf(b.pact)!
  const recallable = canRecall(b) && p.kind === 'duo'
  return (
    <div className="mem" style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
      <span>{new Date(b.sealed).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {b.notes.length} 只{b.recalled ? ' · 已撤回销毁' : ` · 拆了 ${opened}`}</span>
      {b.link && !b.recalled && <button className="btn sm ghost" onClick={() => setShow(!show)}>{show ? '收起' : '链接'}</button>}
      {recallable && (
        <button
          className="btn sm ghost recall-btn"
          onClick={() => {
            if (confirm('确定撤回这个纸匣吗？\n\n对方还没拆，里面的折物会回到你的案头；服务端公开链接会在确认销毁后失效（离线直链无法远程撤回）。')) {
              void recall(b).then(res => toast(res.message))
            }
          }}
        >收回</button>
      )}
      {show && b.link && <div style={{ width: '100%' }}><ShareCard p={p} link={b.link} code={b.code!} delivered={false} /></div>}
    </div>
  )
}

// ======================= 橱柜 =======================
function Cabinet({ p }: { p: PactRec }) {
  const [open, setOpen] = useState<NoteRec | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const notes = db.notes.filter(n => n.pact === p.id && inCabinet(n, p))
  const transitNotes = notes.filter(n => isInTransit(n, p, now)).sort((a, b) => (a.unlockAt ?? 0) - (b.unlockAt ?? 0))

  // 有在途慢递时每秒刷新倒计时，并在到点瞬间敲响风铃解封
  useEffect(() => {
    const w = getWorld(p.id, p.seed, p)
    tickPactRuntime(w, p)
    if (!transitNotes.length) return
    const iv = window.setInterval(() => {
      setNow(Date.now())
      tickPactRuntime(w, p)
    }, 1000)
    return () => clearInterval(iv)
  }, [p.id, transitNotes.length])

  const kept = db.notes.filter(n => n.pact === p.id && n.status === 'opened' && (n.from === 'peer' || p.kind === 'self'))
  const groups = new Map<string, NoteRec[]>()
  for (const n of notes) { const k = n.box?.startsWith('plane:') || !n.box ? 'loose' : n.box; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(n) }
  const tiers = [...groups.entries()].sort((a, b) => (db.boxes.find(x => x.id === b[0])?.sealed ?? 9e15) - (db.boxes.find(x => x.id === a[0])?.sealed ?? 9e15))
  const tryOpen = (n: NoteRec) => {
    if (n.unlockAt && n.unlockAt > Date.now()) { toast(`🕊️ 慢递信鸽还在路上，预计 ${formatTransitEta(n.unlockAt)} 解封`); return }
    const b = db.boxes.find(x => x.id === n.box)
    if (b?.slow && todayOpened(b.id) >= b.slow) { toast(`${p.peer} 希望你每天只拆 ${b.slow} 只，明天再来吧`); return }
    setOpen(n)
  }
  const todayD = new Date(now)
  const onThisDay = db.notes.filter(n => {
    if (n.pact !== p.id || n.status === 'draft') return false
    const d = new Date(n.created)
    return d.getMonth() === todayD.getMonth() && d.getDate() === todayD.getDate() && d.getFullYear() < todayD.getFullYear()
  })
  return (
    <div className="col">
      {onThisDay.length > 0 && (
        <div className="paper crease fadeup" style={{ padding: '.7rem .95rem', borderColor: 'rgba(181,73,58,0.4)' }}>
          <div className="row" style={{ justifyContent: 'space-between', gap: '.5rem', flexWrap: 'wrap' }}>
            <div>
              <b>🕰 去年今日 · 往年今天你们写过 {onThisDay.length} 封纸笺</b>
              <div className="faint" style={{ fontSize: '.84rem' }}>「{onThisDay[0].phrase}」：{onThisDay[0].text.slice(0, 36)}</div>
            </div>
            <button type="button" className="btn ghost sm" onClick={() => setOpen(onThisDay[0])}>重温那封信 →</button>
          </div>
        </div>
      )}
      <div className="row"><div className="count-big">这一柜，凡几：<b>{notes.length}</b></div>
        {p.kind === 'duo' && <button className="btn sm ghost" style={{ marginLeft: 'auto' }} onClick={() => { sendStar(p); sfx.pop(); toast(`给 ${p.peer} 叠了一颗星星`) }}>☆ 叠一颗星星给 TA</button>}
      </div>
      {transitNotes.length > 0 && (
        <div className="paper transit-banner fadeup">
          <div className="transit-pigeon"><FoldCanvas phrase="千纸鹤" mode="loop" style={{ width: 54, height: 54 }} /></div>
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: '.4rem' }}>
              <b>🕊️ 飞鸽在途 · {transitNotes.length} 封慢递正在飞来</b>
              <span className="postmark-stamp">{formatTransitEta(transitNotes[0].unlockAt!, now)}</span>
            </div>
            <div className="faint">信鸽正衔着信掠过纸庭上空，到钟点会自动风铃落庭解封。</div>
          </div>
        </div>
      )}
      {notes.length === 0 ? (
        <div className="paper empty"><FoldCanvas phrase="纸飞机" mode="loop" style={{ width: 160, height: 160 }} />
          <div>{p.kind === 'duo' ? (p.joined ? `${p.peer} 还没给你折东西。` : '纸约还没被接受。把邀请链接发给 TA：') : '橱柜空着。'}</div>
          {p.kind === 'duo' && !p.joined && <Invite p={p} />}
        </div>
      ) : (
        <div className="cabinet">{tiers.map(([k, ns]) => {
          const b = db.boxes.find(x => x.id === k)
          return (
            <div className="tier" key={k}>
              <div className="tier-h"><span>{k === 'loose' ? '散格 · 飞来的纸飞机与回折' : `纸匣 · ${new Date(b?.sealed ?? 0).toLocaleDateString('zh-CN')}`}</span>{b?.slow ? <span>{p.peer}希望你每天拆 {b.slow} 只（今天已拆 {todayOpened(b.id)}）</span> : null}</div>
              <div className="shelf">{ns.map(n => {
                const locked = !!(n.unlockAt && n.unlockAt > now)
                return (
                  <div key={n.id} className={'paper item' + (locked ? ' in-transit' : '')} onClick={() => tryOpen(n)}>
                    <FoldCanvas phrase={locked ? '信封' : n.phrase} paper={locked ? 'plain' : n.paper} />
                    <div className="nm">
                      {locked ? '慢递信封' : n.phrase}
                      {!locked && n.melody?.length ? <span className="item-pill" title="内含八音盒旋律">♪</span> : null}
                      {!locked && n.replyTo ? <span className="item-pill" title={`回折自「${n.replyTo.phrase}」`}>⇄</span> : null}
                    </div>
                    <div className="cover">{n.cover || (!locked && hasDraw(n) ? '画了一张小纸条' : '')}</div>
                    {locked && <div className="lock">🕊️ {formatTransitEta(n.unlockAt!, now)}</div>}
                  </div>
                )
              })}</div>
            </div>
          )
        })}</div>
      )}
      {kept.length > 0 && (
        <div className="paper" style={{ padding: '.9rem 1rem' }}>
          <div className="faint">拆过、先收着的（随时可以放进纸庭）</div>
          <div className="shelf" style={{ marginTop: '.5rem' }}>{kept.map(n => <div key={n.id} className="paper item" onClick={() => setOpen(n)}>{hasDraw(n) ? <DrawingView drawing={n.drawing} className="dj-thumb" replayable={false} /> : <FoldCanvas phrase={n.phrase} paper={n.paper} />}<div className="nm">{n.phrase}</div><div className="cover">{n.text ? n.text.slice(0, 8) : '画了一张小纸条'}</div></div>)}</div>
        </div>
      )}
      <OpenedTimeline p={p} onOpenLetter={setOpen} />
      {open && <Letter note={open} pact={p} review={open.status !== 'arrived'} onClose={() => setOpen(null)} onRelease={() => { const id = open.id; setOpen(null); go(`/p/${p.id}/garden/${id}`) }} />}
    </div>
  )
}

/** 橱柜底部的「已拆开的信」时间轴速览（按写信时间正序排列，直达纸庭境遇） */
function OpenedTimeline({ p, onOpenLetter }: { p: PactRec; onOpenLetter: (n: NoteRec) => void }) {
  const [lifeNote, setLifeNote] = useState<NoteRec | null>(null)
  const w = getWorld(p.id, p.seed, p)
  const opened = db.notes
    .filter(n => n.pact === p.id && (n.from === 'peer' || p.kind === 'self') && n.status !== 'arrived')
    .sort((a, b) => a.created - b.created)
  if (!opened.length) return null
  return (
    <div className="paper opened-box">
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.55rem' }}>
        <div>
          <div className="title" style={{ fontSize: '1.05rem' }}>已拆开的信（按写信时间序 · {opened.length} 封）</div>
          <div className="faint">点卡片重读原信，或随时查看这只小生灵在纸庭里的境遇</div>
        </div>
        <button type="button" className="btn ghost sm" onClick={() => go(`/p/${p.id}/book`)}>去笺谱看全部 →</button>
      </div>
      <div className="opened-list">
        {opened.map((n, idx) => {
          const ent = w.ents.find(e => e.note?.id === n.id)
          const evs = ent ? w.events.filter(ev => ev.ids.includes(ent.id) && ev.rule !== 'greet') : []
          const lastEv = evs[evs.length - 1]
          const stateText = ent ? describeEntLiveState(ent) : (n.status === 'released' ? '住进纸庭中' : '收在橱柜里，尚未放进纸庭')
          return (
            <div key={n.id} className="opened-row" onClick={() => onOpenLetter(n)}>
              <div className="opened-idx">#{idx + 1}</div>
              <div className="opened-thumb">
                {hasDraw(n) ? <DrawingView drawing={n.drawing} className="dj-thumb" replayable={false} /> : <FoldCanvas phrase={n.phrase} paper={n.paper} />}
              </div>
              <div className="opened-body">
                <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap' }}>
                  <b>「{n.phrase}」</b>
                  <span className="faint">{new Date(n.created).toLocaleString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  {n.melody?.length ? <span className="item-pill">♪</span> : null}
                  {n.replyTo ? <span className="item-pill">⇄</span> : null}
                </div>
                <div className="opened-excerpt">{n.text || '（手绘小纸条）'}</div>
                <div className="opened-live">
                  <span className="live-dot" />
                  <span>{stateText}{lastEv ? ` · 最近：${lastEv.text}` : ''}</span>
                </div>
              </div>
              <div className="opened-acts" onClick={e => e.stopPropagation()}>
                {n.status === 'released' ? (
                  <>
                    <button type="button" className="btn sm" onClick={() => setLifeNote(n)}>纸庭境遇</button>
                    <button type="button" className="btn zhu sm" onClick={() => go(`/p/${p.id}/garden/${n.id}`)}>找它 →</button>
                  </>
                ) : (
                  <button type="button" className="btn sm ghost" onClick={() => onOpenLetter(n)}>打开放进纸庭</button>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {lifeNote && <CreatureLifeModal note={lifeNote} pact={p} onClose={() => setLifeNote(null)} />}
    </div>
  )
}

function describeEntLiveState(ent: ReturnType<typeof getWorld>['ents'][number]): string {
  const bits: string[] = []
  if (ent.s.asleep) bits.push('正香甜地睡着')
  else if (ent.shelter) bits.push('正在躲雨')
  else if (ent.ride) bits.push('正骑在同伴背上')
  else if (ent.sadCloud) bits.push('头顶飘着小乌云')
  else if (ent.s.mood > 0.35) bits.push('心情亮晶晶的')
  else bits.push('正在纸庭里自在漫步')
  const fCount = Object.values(ent.friends).filter(v => v >= 2).length
  if (fCount > 0) bits.push(`结交了 ${fCount} 位好朋友`)
  if (ent.s.lit) bits.push('身上暖暖亮着')
  return bits.join(' · ')
}

/** 纸庭境遇详情弹窗：查看某封已拆开的信化作的小生灵在纸庭中的全部经历、好友与合折 */
function CreatureLifeModal({ note, pact, onClose }: { note: NoteRec; pact: PactRec; onClose: () => void }) {
  const w = getWorld(pact.id, pact.seed, pact)
  const ent = w.ents.find(e => e.note?.id === note.id)
  const events = ent
    ? w.events.filter(ev => ev.ids.includes(ent.id) && ev.rule !== 'greet').slice(-15).reverse()
    : []
  const friends = ent
    ? Object.entries(ent.friends)
        .filter(([, score]) => score >= 1)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([id, score]) => ({ name: w.get(Number(id))?.c.name, score }))
        .filter(f => !!f.name)
    : []
  const relatedKeepsakes = (pact.keepsakes ?? []).filter(k => k.id.includes(note.id))
  const writtenAt = new Date(note.created).toLocaleString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

  return (
    <div className="mask" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="paper modal life-modal" role="dialog" aria-modal="true" aria-label="纸庭境遇">
        <button className="x" onClick={onClose} aria-label="关闭">×</button>
        <div className="row" style={{ gap: '.8rem', alignItems: 'center', marginBottom: '.65rem' }}>
          <div style={{ width: 68, height: 68, flex: 'none' }}>
            {hasDraw(note) ? <DrawingView drawing={note.drawing} className="dj-thumb" replayable={false} /> : <FoldCanvas phrase={note.phrase} paper={note.paper} mode="loop" />}
          </div>
          <div style={{ minWidth: 0 }}>
            <h3 style={{ margin: 0 }}>「{note.phrase}」的纸庭境遇</h3>
            <div className="faint" style={{ marginTop: '.2rem' }}>{note.from === 'me' ? '你' : note.author} 写于 {writtenAt} · 当前在「{w.scene.name}」</div>
            <div style={{ marginTop: '.3rem' }}>
              <span className="tag zhu">{ent ? describeEntLiveState(ent) : '刚住进纸庭，正四处打量'}</span>
              {note.replyTo && <span className="tag">⇄ 回折自「{note.replyTo.phrase}」</span>}
            </div>
          </div>
        </div>

        {note.text && (
          <div className="life-quote">“{note.text}”</div>
        )}

        {ent && (
          <div className="life-bars">
            {([
              ['心情', Math.max(0.08, (ent.s.mood + 1) / 2), 'var(--teng)'],
              ['淋湿', ent.s.wet, '#5b8fb9'],
              ['落雪', ent.s.snowy, '#8fa6bd'],
              ['饱足', ent.s.full, '#c87d4b'],
            ] as [string, number, string][]).filter(([, v], idx) => idx === 0 || v > 0.05).map(([k, v, col]) => (
              <div key={k} className="life-bar-item">
                <span className="faint">{k}</span>
                <span className="bar"><i style={{ width: `${Math.min(100, v * 100)}%`, background: col }} /></span>
              </div>
            ))}
          </div>
        )}

        {friends.length > 0 && (
          <div style={{ marginTop: '.65rem' }}>
            <div className="faint" style={{ marginBottom: '.3rem' }}>纸庭里结交的同伴</div>
            <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap' }}>
              {friends.map((f, i) => <span key={i} className="tag">{f.name} · 亲密 {f.score}</span>)}
            </div>
          </div>
        )}

        {relatedKeepsakes.length > 0 && (
          <div style={{ marginTop: '.65rem' }}>
            <div className="faint" style={{ marginBottom: '.3rem' }}>参与合折的双人信物</div>
            <div className="row" style={{ gap: '.35rem', flexWrap: 'wrap' }}>
              {relatedKeepsakes.map(k => <span key={k.id} className="tag zhu">💞 {k.title}（{k.myPhrase} × {k.peerPhrase}）</span>)}
            </div>
          </div>
        )}

        <div style={{ marginTop: '.75rem' }}>
          <div className="faint" style={{ marginBottom: '.35rem' }}>最近在纸庭里的经历（{events.length} 条）</div>
          {events.length === 0 ? (
            <div className="faint" style={{ padding: '.6rem .75rem', background: 'rgba(244,239,230,.6)', borderRadius: 6 }}>
              它刚搬进纸庭，正安静地四处逛逛。去纸庭给它下一场雨、撒把星粉，或戳戳它看看吧！
            </div>
          ) : (
            <div className="life-events">
              {events.map((ev, i) => (
                <div key={i} className="mem">
                  <span>{ev.emoji ? `${ev.emoji} ` : ''}{ev.text}</span>
                  <span className="faint"> · {ruleName(ev.rule)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="row" style={{ justifyContent: 'flex-end', marginTop: '1rem', gap: '.5rem' }}>
          <button type="button" className="btn ghost" onClick={onClose}>合上</button>
          <button type="button" className="btn zhu" onClick={() => { onClose(); go(`/p/${pact.id}/garden/${note.id}`) }}>去纸庭找它 →</button>
        </div>
      </div>
    </div>
  )
}

export function Invite({ p }: { p: PactRec }) {
  const link = inviteLink(p)
  return (
    <div className="share" style={{ textAlign: 'left', marginTop: '.8rem', justifyContent: 'center' }}>
      <QR text={link} />
      <div className="col" style={{ gap: '.4rem' }}>
        <div className="linkbox" style={{ maxWidth: 260 }}>{link}</div>
        <div className="row"><button className="btn sm" onClick={() => { navigator.clipboard?.writeText(`${db.profile!.name}邀请你结一个纸约：${link}`); toast('邀请链接已复制') }}>复制邀请</button></div>
        <div className="faint">{online ? 'TA 打开后，你们就能互相投递了。' : '信使暂时不在线：也可以直接封纸匣，用“链接 + 口令”发给 TA。'}</div>
        {isLocalUrl(link) && <div className="faint" style={{ color: 'var(--zhu)' }}>这是本机地址，只有同一 Wi-Fi 下能打开；异地使用见操作手册「内网穿透」。</div>}
      </div>
    </div>
  )
}

// ======================= 纸庭 =======================
function Garden({ p, focus }: { p: PactRec; focus?: string }) {
  const w = useMemo(() => getWorld(p.id, p.seed, p), [p.id])
  useStore()
  useEffect(() => { getWorld(p.id, p.seed, p) })
  useEffect(() => {
    const play = () => {
      for (const ev of drainQueue(p.id)) {
        if (ev.kind === 'nudge') w.nudge(ev.k, ev.who, ev.mine !== false)
        else if (ev.kind === 'weather') w.weatherOf(ev.k, ev.who)
        else if (ev.kind === 'fest') w.festival(ev.k)
      }
      tickPactRuntime(w, p)
    }
    const label = festivalToday(p.met, p.meet)
    const fk = `fanji.fest.${p.id}`
    if (label && localStorage.getItem(fk) !== ymd()) { localStorage.setItem(fk, ymd()); setTimeout(() => w.festival(label), 1200) }
    const t0 = setTimeout(play, 900)
    const iv = setInterval(play, 1500)
    return () => { clearTimeout(t0); clearInterval(iv) }
  }, [w, p.id, p.met, p.meet])
  const n = w.ents.filter(e => e.note).length
  const handleSceneChange = (id: SceneId) => {
    p.sceneId = id
    save()
    saveWorld(p.id)
    if (p.kind === 'duo' && p.joined) {
      void sendScene(p, id)
      toast(`已换境到「${SCENES[id].name}」，${p.peer} 那边也会同步`)
    } else {
      toast(`纸庭换境：${SCENES[id].name}`)
    }
  }
  const handleStar = () => {
    if (p.kind === 'duo' && p.joined) {
      void sendStar(p)
      toast(`🌠 许愿星已落进纸庭，也同步给 ${p.peer} 啦`)
    } else {
      toast('🌠 一颗许愿星划过纸庭夜空')
    }
  }
  return (
    <>
      <GardenView
        world={w}
        mode="pact"
        focusNote={focus}
        onSave={() => saveWorld(p.id)}
        onSceneChange={handleSceneChange}
        onStar={handleStar}
        sceneSyncTip={p.kind === 'duo' && p.joined ? `换境会同步给 ${p.peer}。` : undefined}
        extraHud={
          <>
            <span className="chip">住着 {n} 只纸笺</span>
            {p.keepsakes?.length ? <span className="chip" title="你们的纸笺在庭中心意相合折出的信物">💞 合折 {p.keepsakes.length}</span> : null}
            {w.transitCount > 0 ? <span className="chip" title="正在飞往橱柜的慢递信鸽">🕊️ 慢递 {w.transitCount}</span> : null}
          </>
        }
      />
      {n === 0 && <div className="faint" style={{ textAlign: 'center', marginTop: '.6rem' }}>纸庭还空着：去橱柜拆一只，把它放进来。也可以先用下面的工具和“随手折”玩一玩。</div>}
      {w.awayCount > 0 && <AwayNote w={w} />}
    </>
  )
}
function AwayNote({ w }: { w: ReturnType<typeof getWorld> }) {
  const [show, setShow] = useState(true)
  if (!show) return null
  const list = w.diary.slice(-w.awayCount).slice(-5)
  return (
    <div className="mask" onClick={() => { setShow(false); w.awayCount = 0 }}><div className="paper modal">
      <h3>你不在的时候……</h3>
      <div className="diary">{list.map((d, i) => <div key={i} className="paper d">{d.text}</div>)}</div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}><button className="btn">知道啦</button></div>
    </div></div>
  )
}

// ======================= 笺谱 =======================
const DUET_RIDDLES: Record<string, string> = {
  'bond.reunion': '谜面：拆开 TA 的折物点「回折一封」，两只羁绊折物在纸庭循红线重逢。',
  'duet.biyi': '谜面：两人的纸笺（含飞鸟/纸鹤/纸飞机或回折羁绊）相遇，合折成比翼鹤。',
  'duet.bingdi': '谜面：两人的纸笺（含花草/小船/暖灯）相遇，合折成并蒂莲灯。',
  'duet.starbottle': '谜面：两人的纸笺（含星月/云雪/彩虹）相遇，合折成同心星瓶。',
  'duet.tongxin': '谜面：分属你与 TA 的任意两张纸笺在庭中相伴结缘，合折成同心纸胜。',
}

const CRAFT_RIDDLES: Record<string, string> = {
  'craft.skylantern': '谜面：纸灯笼遇上一团热火或蒸汽，会缓缓鼓起飞上天。',
  'craft.riverlantern': '谜面：小纸船载上烛火或星星，在水面漂成一朵暖光。',
  'craft.tanghulu': '谜面：寒冰雪花裹住甜甜果子，咔嚓一声酸甜脆亮。',
  'craft.aurora': '谜面：雨后彩虹遇上晚风乐声或星月，天边拉出纸雕光幕。',
  'craft.whirlpetal': '谜面：一阵旋风或风车卷过花树与红梅，满庭下起花雨。',
}

const FUN_RIDDLES: Record<string, string> = {
  'fun.coffee_grind': '谜面：熬夜月亮、闹钟或累了的小家伙，遇见一杯苦香黑水。',
  'fun.cat_box': '谜面：纸猫看见快递箱或键盘，多半会产生神秘引力。',
  'fun.dog_propeller': '谜面：小狗拿到球或骨头太激动，尾巴转出直升机转速。',
  'fun.milktea_heal': '谜面：头顶小乌云正委屈，谁递来一杯甜甜热饮。',
  'fun.koi_fortune': '谜面：一条闪亮锦鲤或元宝路过，赶紧接住满屏金粉。',
  'fun.panda_chill': '谜面：大熊猫或咸鱼碰上沙发棉被，当场示范满分松弛感。',
  'fun.rain_moyu': '谜面：天青色等烟雨，而醒着的小家伙正守着被子或咖啡。',
  'fun.plane_elope': '谜面：小体型的纸动物遇上纸飞机，策划一场逃班远行。',
  'fun.feast_party': '谜面：咕嘟冒泡的火锅或烤串摆进庭院，左邻右舍闻香而来。',
  'fun.bestie_tietie': '谜面：已经成了好朋友的两只小动物再次重逢，治愈值拉满。',
}

function Book({ p }: { p: PactRec }) {
  const [sub, setSub] = useState('recv')
  const [open, setOpen] = useState<NoteRec | null>(null)
  const [lifeNote, setLifeNote] = useState<NoteRec | null>(null)
  const [sortAsc, setSortAsc] = useState(true)
  const [q, setQ] = useState('')
  const [favOnly, setFavOnly] = useState(false)
  const [scrollCard, setScrollCard] = useState(false)
  const [polished, setPolished] = useState<Record<number, string>>({})
  const [polishingIdx, setPolishingIdx] = useState<number | null>(null)
  const w = getWorld(p.id, p.seed, p)
  const recv = db.notes.filter(n => n.pact === p.id && (n.from === 'peer' || p.kind === 'self') && n.status !== 'arrived')
  const sent = db.notes.filter(n => n.pact === p.id && n.from === 'me' && n.status !== 'draft')
  const all = db.notes.filter(n => n.pact === p.id)
  const match = (n: NoteRec) => {
    if (favOnly && !isFav(n.id)) return false
    const s = q.trim().toLowerCase()
    if (!s) return true
    const d = new Date(n.created)
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const hay = [n.text, n.phrase, n.cover || '', date, `${d.getMonth() + 1}月${d.getDate()}日`, hasDraw(n) ? '画 手绘 小纸条' : '', n.mood && MOOD_CN[n.mood] ? MOOD_CN[n.mood] : ''].join(' ').toLowerCase()
    return hay.includes(s)
  }
  const searching = !!q.trim() || favOnly
  const list = (sub === 'recv' ? recv : sent)
    .filter(match)
    .slice()
    .sort((a, b) => sortAsc ? a.created - b.created : b.created - a.created)

  const doPolish = async (idx: number, text: string) => {
    if (polishingIdx !== null) return
    if (!getAiConfig().enabled) {
      toast('在右上角 ⚙ 设置里开启「灵思 AI」后，就能把纸庭日记润色成小诗')
      return
    }
    setPolishingIdx(idx)
    const res = await aiPolishDiary([text])
    setPolishingIdx(null)
    if (res) setPolished(m => ({ ...m, [idx]: res }))
    else toast('灵思暂时打了个盹，原文也很好看')
  }

  return (
    <div>
      <div className="dj-book-bar">
        <input className="input grow" value={q} onChange={e => setQ(e.target.value)} placeholder="搜文字、折物，或日期：10月30 / 2026-10-30" maxLength={40} />
        <button type="button" className={'dj-btn' + (favOnly ? ' on' : '')} onClick={() => setFavOnly(v => !v)} aria-label="只看收藏">收藏</button>
        <button type="button" className="dj-btn" onClick={() => setScrollCard(true)} title="把当前纸约的往来纸笺与合折信物导出为宣纸回忆长图">回忆长图</button>
        <button type="button" className="dj-btn" onClick={() => { if (!openYearEndBookPrint(p, all)) toast('浏览器拦截了打印窗口，请允许弹窗后重试') }} title="导出美观版 A4 纪念册（含双城经纬度扉页，可另存为高清 PDF）">年末成册 PDF</button>
      </div>
      <div className="subtabs">{[['recv', `已拆开的信 ${recv.length}`], ['sent', `送出的 ${sent.length}`], ['diary', '纸庭日记'], ['codex', '反应图鉴'], ['stamps', '邮印簿'], ['stats', '凡几']].map(([k, n]) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{n}</button>)}</div>
      {sub === 'diary' && (w.diary.length === 0 ? <div className="paper empty">纸庭里还没发生过什么。</div> : (
        <div className="diary">{w.diary.slice().reverse().slice(0, 120).map((d, i) => (
          <div key={i} className={'paper d' + (d.len >= 4 ? ' long' : '')}>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.2rem' }}>
              <div className="meta" style={{ marginBottom: 0 }}>第 {d.day} 天{d.len >= 3 ? ` · 连锁 ×${d.len}` : ''}{d.peer ? ` · 有 ${p.peer} 的折物` : ''}</div>
              {d.len >= 3 && !polished[i] && (
                <button type="button" className="ins-b" disabled={polishingIdx === i} onClick={() => void doPolish(i, d.text)}>
                  {polishingIdx === i ? '润色中…' : '✦ 灵思润色'}
                </button>
              )}
            </div>
            <div>{d.text}</div>
            {polished[i] && <div className="diary-prose">✦ {polished[i]}</div>}
          </div>
        ))}</div>
      ))}
      {sub === 'codex' && <Codex w={w} p={p} />}
      {(sub === 'recv' || sub === 'sent') && (
        <div>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.55rem' }}>
            <span className="faint">{sub === 'recv' ? '按写信时间排列，可随时查看对应小生灵在纸庭中的境遇' : '你寄出的每一张纸笺与回执记录'}</span>
            <button type="button" className="ins-b" onClick={() => setSortAsc(v => !v)}>
              {sortAsc ? '↑ 按写信时间（由早到晚）' : '↓ 按写信时间（最新在前）'}
            </button>
          </div>
          <div className="notes-list">{list.map((n, idx) => {
            const fav = isFav(n.id)
            const ent = w.ents.find(e => e.note?.id === n.id)
            const evs = ent ? w.events.filter(ev => ev.ids.includes(ent.id) && ev.rule !== 'greet') : []
            const lastEv = evs[evs.length - 1]
            const inG = n.status === 'released' || (sub === 'sent' && !!n.receipt?.released)
            return (
              <div key={n.id} className="paper nl nl-rich" onClick={() => setOpen(n)}>
                {hasDraw(n) ? <DrawingView drawing={n.drawing} replayable={false} /> : <FoldCanvas phrase={n.phrase} paper={n.paper} />}
                <div style={{ minWidth: 0, paddingRight: '2.2rem' }}>
                  <div className="t">
                    <span className="faint" style={{ marginRight: '.35rem', fontSize: '.8rem' }}>#{sortAsc ? idx + 1 : list.length - idx}</span>
                    {n.text || '画了一张小纸条'}
                  </div>
                  <div className="faint">{n.phrase} · 写于 {new Date(n.created).toLocaleString('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    {hasDraw(n) && ' · 有画'}
                    {n.melody?.length ? ' · ♪ 八音盒' : ''}
                    {n.replyTo ? ` · ⇄ 回折「${n.replyTo.phrase}」` : ''}
                    {n.mood && MOOD_CN[n.mood] && ` · ${MOOD_CN[n.mood]}`}
                    {sub === 'sent' && ` · ${n.receipt?.released ? '住进了纸庭' : n.receipt?.opened ? '已拆' : '未拆'}`}
                    {sub === 'recv' && ` · ${n.status === 'released' ? '住进了纸庭' : '先收着'}`}
                    {n.reply ? ` · 背面：${n.reply}` : ''}</div>
                  {ent && (
                    <div className="opened-live" style={{ marginTop: '.28rem' }}>
                      <span className="live-dot" />
                      <span>{describeEntLiveState(ent)}{lastEv ? ` · 最近：${lastEv.text}` : ''}</span>
                    </div>
                  )}
                  {inG && (
                    <div className="row" style={{ marginTop: '.4rem', gap: '.4rem' }} onClick={e => e.stopPropagation()}>
                      <button type="button" className="ins-b on" onClick={() => setLifeNote(n)}>🌿 查看纸庭境遇（{evs.length} 条经历）</button>
                      <button type="button" className="ins-b" onClick={() => go(`/p/${p.id}/garden/${n.id}`)}>去纸庭找它 →</button>
                    </div>
                  )}
                </div>
                <button type="button" className={'dj-fav' + (fav ? ' on' : '')} onClick={e => { e.stopPropagation(); toggleFav(n.id) }} aria-label={fav ? '取消收藏' : '收藏'}>{fav ? '★' : '☆'}</button>
              </div>
            )
          })}{list.length === 0 && <div className="paper empty">{searching ? '没有找到这样的纸笺。' : '还没有。'}</div>}</div>
        </div>
      )}
      {sub === 'stamps' && (
        <div className="paper" style={{ padding: '1rem' }}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.7rem', flexWrap: 'wrap' }}>
            <div>
              <b>邮印簿 · 双人纸艺邮票成就</b>
              <div className="faint" style={{ fontSize: '.82rem' }}>两人互动自然解锁，点击任意已解锁邮票即可选为信封贴票</div>
            </div>
            <span className="tag">已集齐 {evaluateStamps(p, all).filter(x => x.unlocked).length} / 12</span>
          </div>
          <div className="stamp-grid">
            {evaluateStamps(p, all).map(st => {
              const active = p.activeStamp === st.id
              return (
                <button
                  key={st.id}
                  type="button"
                  disabled={!st.unlocked}
                  className={'stamp-card' + (st.unlocked ? ' got' : '') + (active ? ' on' : '')}
                  onClick={() => { p.activeStamp = st.id; save(); sfx.crease(); toast(`已将「${st.name}」设为信封贴票`) }}
                >
                  <span className="stamp-seal" style={{ background: st.unlocked ? st.color : '#bfb7a8' }}>{st.glyph}</span>
                  <div className="stamp-name">{st.name}{active ? ' · 贴票中' : ''}</div>
                  <div className="stamp-rule">{st.unlocked ? st.reward : st.rule}</div>
                </button>
              )
            })}
          </div>
        </div>
      )}
      {sub === 'stats' && <Stats all={all} p={p} />}
      {open && <Letter note={open} pact={p} review onClose={() => setOpen(null)} onRelease={() => { const id = open.id; setOpen(null); go(`/p/${p.id}/garden/${id}`) }} />}
      {lifeNote && <CreatureLifeModal note={lifeNote} pact={p} onClose={() => setLifeNote(null)} />}
      {scrollCard && <PostcardModal make={() => memoryScrollPostcard(p, all)} name={`凡几回忆长卷-${p.peer}.png`} onClose={() => setScrollCard(false)} />}
    </div>
  )
}

function Codex({ w, p }: { w: ReturnType<typeof getWorld>; p: PactRec }) {
  const [filter, setFilter] = useState<'all' | 'duet' | 'craft' | 'fun'>('all')
  const found = Object.values(w.codex)
  const byRule = new Map<string, typeof found>()
  for (const c of found) { if (c.rule === 'greet' || c.rule === 'root' || c.rule === 'arrive') continue; if (!byRule.has(c.rule)) byRule.set(c.rule, []); byRule.get(c.rule)!.push(c) }
  const rules = [...RULES.map(r => ({ id: r.id, name: r.name, hint: r.hint })), ...Object.entries(ELEMENT_RULES).map(([id, v]) => ({ id, ...v }))]
  const ids = new Set(rules.map(r => r.id))
  const extra = [...byRule.keys()].filter(k => !ids.has(k)).map(id => ({ id, name: ruleName(id), hint: '' }))
  const list = [...rules, ...extra]
  const unlocked = list.filter(r => byRule.has(r.id)).length
  const duetList = rules.filter(r => r.id === 'bond.reunion' || r.id.startsWith('duet.'))
  const craftList = rules.filter(r => r.id.startsWith('craft.'))
  const funList = rules.filter(r => r.id.startsWith('fun.'))
  const duetGot = duetList.filter(r => byRule.has(r.id)).length
  const craftGot = craftList.filter(r => byRule.has(r.id)).length
  const funGot = funList.filter(r => byRule.has(r.id)).length
  const shown = filter === 'duet' ? duetList : filter === 'craft' ? craftList : filter === 'fun' ? funList : list
  const keepsakes = p.keepsakes ?? []

  return (
    <div>
      <div className="row" style={{ marginBottom: '.5rem' }}>
        <div className="count-big">反应 <b>{unlocked}</b> / {list.length}</div>
        <span className="faint">具体组合已发现 {found.length} 种 · 两万余对物象组合支持专属反应</span>
      </div>
      <div className="progress" style={{ marginBottom: '.85rem' }}><i style={{ width: `${unlocked / list.length * 100}%` }} /></div>
      {keepsakes.length > 0 && (
        <div className="paper keepsake-album">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: '.45rem' }}>
            <b>💞 两相合折纪念册（{keepsakes.length}）</b>
            <span className="faint">你们各自的折物在纸庭相遇合折而成</span>
          </div>
          <div className="keepsake-grid">
            {keepsakes.slice().reverse().map(k => (
              <div key={k.id} className="keepsake-item">
                <div className="ks-title">✦ {k.title}</div>
                <div className="ks-pair">{k.myAuthor}的「{k.myPhrase}」 × {k.peerAuthor}的「{k.peerPhrase}」</div>
                <div className="faint">{new Date(k.at).toLocaleDateString('zh-CN')} 合折留念</div>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="codex-pills">
        <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>全部图鉴 {unlocked}/{list.length}</button>
        <button type="button" className={filter === 'duet' ? 'on' : ''} onClick={() => setFilter('duet')}>💞 两相合折 {duetGot}/{duetList.length}</button>
        <button type="button" className={filter === 'craft' ? 'on' : ''} onClick={() => setFilter('craft')}>🏮 二阶合成 {craftGot}/{craftList.length}</button>
        <button type="button" className={filter === 'fun' ? 'on' : ''} onClick={() => setFilter('fun')}>✨ 有活彩蛋 {funGot}/{funList.length}</button>
      </div>
      <div className="codex">{shown.slice().sort((a, b) => Number(byRule.has(b.id)) - Number(byRule.has(a.id))).map(r => {
        const got = byRule.get(r.id)
        const isDuet = r.id === 'bond.reunion' || r.id.startsWith('duet.')
        const isCraft = r.id.startsWith('craft.')
        const isFun = r.id.startsWith('fun.')
        const riddle = DUET_RIDDLES[r.id] || CRAFT_RIDDLES[r.id] || FUN_RIDDLES[r.id]
        return (
          <div key={r.id} className={'paper c' + (got ? '' : ' lock') + (isDuet ? ' c-duet' : isCraft ? ' c-craft' : isFun ? ' c-fun' : '')}>
            <div className="row" style={{ justifyContent: 'space-between', gap: '.3rem' }}>
              <b>{got ? r.name : (isDuet ? '💞 两相心意' : isCraft ? '🏮 秘传合成' : isFun ? '✨ 藏谜彩蛋' : '？？')}</b>
              {got && (isDuet || isCraft || isFun) && <span className="tag zhu">{isDuet ? '两相' : isCraft ? '合成' : '有活'}</span>}
            </div>
            <div className="faint">{got ? (r.hint || '—') : (riddle || r.hint || '—')}</div>
            {got && <div style={{ fontSize: '.78rem', marginTop: '.2rem' }}>{got.slice(0, 3).map(g => g.names).join('、')}{got.length > 3 ? ` 等 ${got.length} 种` : ''}</div>}
          </div>
        )
      })}</div>
    </div>
  )
}

function Stats({ all, p }: { all: NoteRec[]; p: PactRec }) {
  const mine = all.filter(n => n.from === 'me' && n.status !== 'draft')
  const theirs = all.filter(n => n.from === 'peer')
  const freq = new Map<string, number>(); for (const n of all) freq.set(n.phrase, (freq.get(n.phrase) || 0) + 1)
  const top = [...freq.entries()].sort((a, b) => b[1] - a[1])[0]
  const latest = all.slice().sort((a, b) => ((new Date(b.created).getHours() + 20) % 24) - ((new Date(a.created).getHours() + 20) % 24))[0]
  const days = new Set(mine.map(n => new Date(n.created).toDateString())).size
  return (
    <div>
      <div className="stats">
        <div className="paper stat"><div className="v">{mine.length}</div><div className="k">你送出的折物</div></div>
        <div className="paper stat"><div className="v">{theirs.length}</div><div className="k">{p.peer} 送来的</div></div>
        <div className="paper stat"><div className="v">{days}</div><div className="k">你写过纸笺的天数</div></div>
        <div className="paper stat"><div className="v">{Number(localStorage.getItem(`fanji.stars.${p.id}`) || 0)}</div><div className="k">收到的星星</div></div>
      </div>
      {(() => { const c = nudgeCounts(p.id); const list = NUDGES.filter(x => c[x.k]); return list.length ? (
        <div className="paper" style={{ padding: '.8rem 1.1rem', marginBottom: '1rem' }}>
          <div className="faint" style={{ marginBottom: '.3rem' }}>{p.peer} 对你说过的轻语</div>
          <div className="row">{list.map(x => <span key={x.k} className="tag">{x.i} {x.n} × {c[x.k]}</span>)}</div>
        </div>) : null })()}
      <div className="paper" style={{ padding: '1rem 1.2rem' }}>
        {top && <p>折得最多的是「{top[0]}」，一共 {top[1]} 只。</p>}
        {latest && <p>最晚的一张写于 {new Date(latest.created).getHours()} 点 {new Date(latest.created).getMinutes()} 分：{latest.text ? `“${latest.text.slice(0, 30)}${latest.text.length > 30 ? '…' : ''}”` : '画了一张小纸条'}</p>}
        <p className="muted">凡几，就是“一共多少”。你们之间，一共 {all.length} 张纸。</p>
      </div>
    </div>
  )
}
