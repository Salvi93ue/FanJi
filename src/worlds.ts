import { World, has, type SceneId } from './engine/world'
import { applyMood, compose, PAPER } from './engine/compose'
import { db, save, inGarden, isInTransit, onBeforeWipe, type PactRec, type KeepsakeRec } from './store'
import { recordKeepsake, syncPendingKeepsakes } from './sync'
import { sfx } from './sfx'
import { setDrawingLookup } from './engine/render'
import { isEmptyDrawing } from './drawing'
import { normalizeSceneId } from './engine/scenes'

setDrawingLookup(id => { const n = db.notes.find(x => x.id === id); return n && !isEmptyDrawing(n.drawing) ? n.drawing : undefined })

const worlds = new Map<string, World>()
const KEY = (id: string) => `fanji.garden.${id}`
let wiped = false

// 注册防复活钩子：wipe() 前停用 beforeunload 回写并清空内存世界
onBeforeWipe(() => {
  wiped = true
  worlds.clear()
})

export function getWorld(id: string, seed: number, p?: PactRec): World {
  let w = worlds.get(id)
  if (!w) {
    const raw = localStorage.getItem(KEY(id))
    const sid: SceneId = normalizeSceneId(p?.sceneId)
    try { w = raw ? World.restore(JSON.parse(raw)) : World.fresh(seed, sid) } catch (e) { console.warn('纸庭存档损坏，重新开始', e); w = World.fresh(seed, sid) }
    worlds.set(id, w)
  }
  if (p) {
    w.gentle = p.gentle
    w.peerName = p.peer
    w.myName = db.profile?.name ?? '我'
    if (p.sceneId && w.sceneId !== p.sceneId) w.setScene(p.sceneId, true)
    syncNotes(w, p)
  }
  return w
}

export function saveWorld(id: string) {
  if (wiped) return
  const w = worlds.get(id); if (!w) return
  try { localStorage.setItem(KEY(id), JSON.stringify(w.serialize())) } catch (e) { console.warn(e) }
}

const DUET_LEX: Record<KeepsakeRec['kind'], string> = {
  biyi: 'biyicrane',
  bingdi: 'bingdilotus',
  starbottle: 'starbottle',
  tongxin: 'tongxinknot',
}

export function formatTransitEta(unlockAt: number, now = Date.now()): string {
  const left = Math.max(0, unlockAt - now)
  if (left <= 60_000) return `${Math.max(1, Math.ceil(left / 1000))}秒后送达`
  if (left <= 3600_000) return `${Math.ceil(left / 60_000)}分钟后送达`
  const d = new Date(unlockAt)
  const sameDay = d.toDateString() === new Date(now).toDateString()
  const hm = d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  return sameDay ? `今日 ${hm}` : `${d.getMonth() + 1}/${d.getDate()} ${hm}`
}

/** 巡检慢递飞鸽是否到点落地 + 同步纸庭飞鸽状态与双人合折信物 */
export function tickPactRuntime(w: World, p: PactRec) {
  const now = Date.now()
  const transit = db.notes
    .filter(n => n.pact === p.id && isInTransit(n, p, now))
    .sort((a, b) => (a.unlockAt ?? 0) - (b.unlockAt ?? 0))
  w.transitCount = transit.length
  w.transitEta = transit[0]?.unlockAt ? formatTransitEta(transit[0].unlockAt, now) : ''

  // 检查刚到钟点的慢递纸笺：触发一次清脆风铃与落庭通知
  let landed = 0
  for (const n of db.notes) {
    if (n.pact === p.id && n.status === 'arrived' && n.unlockAt && n.unlockAt <= now && n.slowLanded === false) {
      n.slowLanded = true
      landed++
    }
  }
  if (landed > 0) {
    save()
    sfx.chime()
    for (let i = 0; i < 8; i++) w.emit('petal', 760 + (Math.random() - 0.5) * 160, 90, (Math.random() - 0.5) * 60, 28 + Math.random() * 20, 4)
    w.ev('slow.land', [], `🕊️ 慢递飞鸽准时落进庭院，${landed} 封慢递纸笺已在橱柜解封`, { emoji: '🕊️' })
    window.dispatchEvent(new CustomEvent('fanji-notice', { detail: `🕊️ 慢递飞鸽落庭啦！来自 ${p.kind === 'self' ? '过去的你' : p.peer} 的纸笺已可拆封` }))
  }

  // 将引擎新触发的双人合折信物写入纸约纪念册并端到端同步给对方
  if (w.pendingDuets.length > 0) {
    for (const d of w.pendingDuets.splice(0)) {
      recordKeepsake(p, d, true)
    }
  }
  syncPendingKeepsakes(p)

  // 若对方那边先触发了合折信物并同步过来，确保本端纸庭也长出对应信物且不再重复触发
  if (p.keepsakes && p.keepsakes.length > 0) {
    let curCount = w.ents.filter(e => has(e, 'duet_keepsake')).length
    for (const k of p.keepsakes) {
      if (!w.duetPairs.has(k.id)) {
        w.duetPairs.add(k.id)
        if (curCount < 6) {
          const lexKey = DUET_LEX[k.kind] || 'tongxinknot'
          const c = w.C(lexKey)
          const x = has({ c } as any, 'floats') ? (w.geom.shoreL ? w.geom.shoreL + 60 : 900) : w.safeLandX(820 + (curCount * 95) % 420)
          const y = c.move === 'fly' || c.move === 'float' ? 145 : (has({ c } as any, 'floats') && w.waterYNow() !== null ? w.waterYNow()! : undefined)
          const ks = w.spawn(c, x, y, { generated: false, life: Infinity, fold: 0.2 })
          ks.s.lit = true; ks.s.glow = 0.9
          curCount++
        }
      }
    }
  }
}

/** 让纸庭里的纸笺折物与“哪些纸笺住进了纸庭”保持一致 */
export function syncNotes(w: World, p: PactRec) {
  const want = db.notes.filter(n => n.pact === p.id && inGarden(n))
  for (const n of want) {
    const had = w.ents.find(e => e.note?.id === n.id)
    if (had) {
      if (had.note) {
        had.note.alive = !!n.alive && !isEmptyDrawing(n.drawing)
        had.note.melody = n.melody
        had.note.replyToId = n.replyTo?.id
        had.note.replyToPhrase = n.replyTo?.phrase
      }
      continue
    }
    const c = applyMood(compose(n.phrase), n.mood ?? '')
    const pp = PAPER[n.paper]
    if (pp && n.paper !== 'plain') { c.look.h = c.look.h * 0.4 + pp.h * 0.6; c.look.s = (c.look.s + pp.s) / 2 }
    if (n.adventurous) c.tags.push('adventurous')
    // 如果是回折羁绊纸笺，且被回应的那只已在纸庭里，初始落点靠近对方，方便重逢演出
    const partnerEnt = n.replyTo ? w.ents.find(e => e.note?.id === n.replyTo?.id) : undefined
    const xs = w.ents.filter(e => e.note).map(e => e.x)
    const cx = partnerEnt ? partnerEnt.x : (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 780)
    const spread = partnerEnt ? 150 : 520
    const rawX = Math.max(120, Math.min(2280, cx + (Math.random() - 0.5) * spread))
    const isWaterKind = c.move === 'swim' || c.tags.includes('floats') || c.tags.includes('water_plant')
    const x = (isWaterKind || c.move === 'fly' || c.move === 'float') ? rawX : w.safeLandX(rawX)
    const e = w.spawn(c, x, c.move === 'float' || c.move === 'fly' ? 140 : undefined, { fold: 0 })
    e.note = {
      id: n.id,
      author: n.from === 'me' ? (db.profile?.name ?? '我') : n.author,
      mine: n.from === 'me',
      text: n.text || (n.drawing ? '（一张手绘的小纸条）' : ''),
      mood: n.mood,
      adventurous: !!n.adventurous,
      alive: !!n.alive && !isEmptyDrawing(n.drawing),
      protected: !n.adventurous && (n.mood === 'sad' || n.mood === 'anxious' || c.tags.includes('sad')),
      melody: n.melody,
      replyToId: n.replyTo?.id,
      replyToPhrase: n.replyTo?.phrase,
    }
    if (n.from === 'me' && p.kind === 'self') e.note.mine = true
    if (!w.events.length) w.ev('arrive', [e], `${e.c.name}住进了纸庭`, { emoji: '📜' })
  }
  tickPactRuntime(w, p)
}

export function allWorlds() { return worlds }
;(globalThis as any).__fanjiWorlds = worlds
setInterval(() => { if (!wiped) for (const id of worlds.keys()) saveWorld(id) }, 5000)
addEventListener('beforeunload', () => { if (!wiped) for (const id of worlds.keys()) saveWorld(id) })
addEventListener('visibilitychange', () => { if (!wiped && document.hidden) for (const id of worlds.keys()) saveWorld(id) })
