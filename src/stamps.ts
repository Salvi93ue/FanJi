// 凡几 · 笺谱「邮印簿」双人可收集邮票成就体系
import type { NoteRec, PactRec } from './store'
import { cityDistanceKm } from './sky'

export interface StampDef {
  id: string
  name: string
  glyph: string
  color: string
  rule: string
  reward: string
  check: (p: PactRec, notes: NoteRec[]) => boolean
}

export const STAMPS: StampDef[] = [
  { id: 'first_fold', name: '初折鹤', glyph: '鹤', color: '#C8553D', rule: '写下第一封纸笺', reward: '解锁经典朱砂邮票', check: (_p, ns) => ns.length >= 1 },
  { id: 'ten_letters', name: '十笺记', glyph: '拾', color: '#3E6B6E', rule: '纸约往来满 10 封纸笺', reward: '解锁青绿松烟邮票', check: (_p, ns) => ns.length >= 10 },
  { id: 'red_thread', name: '红线初逢', glyph: '绊', color: '#B5493A', rule: '完成一次「回折一封」', reward: '解锁朱砂红绳闲章', check: (_p, ns) => ns.some(n => !!n.replyTo) },
  { id: 'duet_craft', name: '并蒂合折', glyph: '合', color: '#9E6B2E', rule: '在纸庭合折出第一件双人信物', reward: '解锁描金合折邮票', check: (p) => (p.keepsakes?.length || 0) >= 1 },
  { id: 'blind_poem', name: '双盲成诗', glyph: '诗', color: '#5A4A72', rule: '双方交卷完成一次同题盲答或双盲诗', reward: '解锁暮紫诗签邮票', check: (p) => !!(p.blindPrompts?.some(b => b.myAnswer && b.peerAnswer)) },
  { id: 'gold_foil', name: '金箔藏心', glyph: '箔', color: '#B4882E', rule: '寄出或收到一张金箔刮刮暗签', reward: '解锁洒金宣纸印章', check: (_p, ns) => ns.some(n => !!n.scratchText) },
  { id: 'coupon_yes', name: '心意兑现', glyph: '券', color: '#C8553D', rule: '撕下并兑现一张心意兑换券', reward: '解锁齿孔兑现印章', check: (_p, ns) => ns.some(n => !!n.coupon?.redeemedAt) },
  { id: 'morning_jar', name: '晨光纸瓶', glyph: '瓶', color: '#4B7D68', rule: '寄出或收到一罐早安纸条玻璃瓶', reward: '解锁竹青玻璃瓶邮票', check: (p) => (p.jars?.length || 0) >= 1 },
  { id: 'dual_city', name: '两地鸿雁', glyph: '雁', color: '#3E6B6E', rule: '记下两座不同城市的天光日弧', reward: '解锁跨城航线邮戳', check: (p) => (cityDistanceKm(p.myCity, p.peerCity) ?? 0) > 0 },
  { id: 'alive_draw', name: '画活入庭', glyph: '画', color: '#7D5A3B', rule: '让一幅手绘剪纸活进纸庭', reward: '解锁枯笔墨韵邮票', check: (_p, ns) => ns.some(n => !!n.drawing && !!n.alive) },
  { id: 'music_box', name: '五音流韵', glyph: '音', color: '#645480', rule: '寄出或拆开一封带八音盒旋律的信', reward: '解锁宫商八音邮票', check: (_p, ns) => ns.some(n => (n.melody?.length || 0) > 0) },
  { id: 'meet_plan', name: '期盼重逢', glyph: '期', color: '#B5493A', rule: '设好下次见面日期或写下见面愿望', reward: '解锁重逢烟火邮票', check: (p) => !!p.meet || (p.wishlist?.length || 0) >= 1 },
]

export function evaluateStamps(p: PactRec, notes: NoteRec[]) {
  return STAMPS.map(s => ({ ...s, unlocked: s.check(p, notes) }))
}
