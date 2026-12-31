// 凡几 · 明信片：把一张纸笺 / 一眼纸庭做成可以保存、分享的图片
import type { NoteRec, PactRec } from './store'
import { MOOD_CN } from './store'
import { compose, PAPER } from './engine/compose'
import { drawFold } from './engine/render'
import { strokePaths, isEmptyDrawing, PAD_AR } from './drawing'
import { embedPngText, LIVE_CHUNK_KEY, sealLiveLetter } from './stego'

const FONT = '"LXGW WenKai Screen", "LXGW WenKai", "Kaiti SC", "STKaiti", "KaiTi", serif'
const SERIF = '"Source Han Serif SC", "Noto Serif SC", "Songti SC", "SimSun", serif'

function paperBg(g: CanvasRenderingContext2D, W: number, H: number, h = 40, s = 30, l = 95) {
  g.fillStyle = `hsl(${h} ${Math.min(s, 35)}% ${Math.max(90, l)}%)`
  g.fillRect(0, 0, W, H)
  // 纸纹
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(90,70,50,${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 1.2, 1.2) }
  g.strokeStyle = 'rgba(90,70,50,0.05)'
  for (let i = 0; i < 70; i++) { const x = Math.random() * W, y = Math.random() * H; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 14, y + Math.random() * 6, x + 30, y + Math.random() * 4); g.stroke() }
  // 对折痕
  const gr = g.createLinearGradient(W / 2 - 3, 0, W / 2 + 3, 0)
  gr.addColorStop(0, 'rgba(60,40,20,0)'); gr.addColorStop(0.5, 'rgba(60,40,20,0.07)'); gr.addColorStop(1, 'rgba(60,40,20,0)')
  g.fillStyle = gr; g.fillRect(W / 2 - 3, 0, 6, H)
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines: number) {
  const lines: string[] = []
  for (const para of text.split('\n')) {
    let cur = ''
    for (const ch of para) { if (g.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch } else cur += ch }
    lines.push(cur)
  }
  const out = lines.slice(0, maxLines)
  if (lines.length > maxLines) out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + '…'
  out.forEach((ln, i) => g.fillText(ln, x, y + i * lh))
  return out.length
}

function stamp(g: CanvasRenderingContext2D, x: number, y: number, text: string) {
  g.save(); g.translate(x, y); g.rotate(-0.08)
  g.fillStyle = '#C8553D'; g.fillRect(-34, -34, 68, 68)
  g.strokeStyle = 'rgba(251,243,234,0.8)'; g.lineWidth = 2; g.strokeRect(-28, -28, 56, 56)
  g.fillStyle = '#FBF3EA'; g.font = `600 22px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText(text.slice(0, 2), 0, -9); g.fillText(text.slice(2, 4) || '', 0, 15)
  g.restore()
}
function postmark(g: CanvasRenderingContext2D, x: number, y: number, date: string) {
  g.save(); g.translate(x, y); g.rotate(0.12)
  g.strokeStyle = 'rgba(62,107,110,0.55)'; g.lineWidth = 2.5
  g.beginPath(); g.arc(0, 0, 46, 0, Math.PI * 2); g.stroke()
  g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.stroke()
  g.fillStyle = 'rgba(62,107,110,0.7)'; g.font = `16px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'
  g.fillText('凡几', 0, -12); g.font = `13px ${FONT}`; g.fillText(date, 0, 10)
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(52, -18 + i * 12); g.bezierCurveTo(80, -24 + i * 12, 100, -12 + i * 12, 140, -18 + i * 12); g.stroke() }
  g.restore()
}

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((ok, bad) => c.toBlob(b => b ? ok(b) : bad(new Error('生成失败')), 'image/png'))

/** 纸笺明信片：左边折物 + 画，右边字、邮票、邮戳；内置 PNG tEXt 活信隐写 */
export async function notePostcard(n: NoteRec, peer: string, opts?: { live?: boolean; passphrase?: string }): Promise<Blob> {
  if (document.fonts?.ready) { try { await document.fonts.ready } catch {} }
  const W = 1500, H = 1000
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const pp = PAPER[n.paper] ?? PAPER.plain
  paperBg(g, W, H, pp.h, pp.s, pp.l)
  // 左：折物与画
  const concept = compose(n.phrase)
  const hasDraw = !isEmptyDrawing(n.drawing)
  if (hasDraw) {
    const d = n.drawing!
    const ar = d.ar || PAD_AR
    const bw = 600, bh = bw / ar
    const bx = 75, by = Math.max(70, (H - bh) / 2 - 40)
    g.save(); g.translate(bx, by); g.rotate(-0.025)
    g.fillStyle = '#fffdf8'; g.shadowColor = 'rgba(70,45,20,0.25)'; g.shadowBlur = 24; g.shadowOffsetY = 8; g.fillRect(0, 0, bw, bh); g.shadowColor = 'transparent'
    g.scale(bw / 1000, bh / 1000); g.lineCap = 'round'; g.lineJoin = 'round'
    for (const st of d.s) { g.strokeStyle = st.c; for (const p of strokePaths(st)) { g.lineWidth = p.w; g.stroke(new Path2D(p.d)) } }
    g.restore()
    // 胶带
    g.fillStyle = 'rgba(232,180,184,0.55)'; g.save(); g.translate(bx + bw / 2, by - 8); g.rotate(0.06); g.fillRect(-70, -16, 140, 32); g.restore()
    drawFold(g, concept.body, concept.look, bx + bw - 30, by + bh + 120, { t: 1, scale: 1.6, shadow: true })
  } else {
    drawFold(g, concept.body, concept.look, 380, 640, { t: 1, scale: 4.2, shadow: true, paper: [pp.h, pp.s, 95] })
  }
  // 中线
  g.strokeStyle = 'rgba(60,40,20,0.18)'; g.lineWidth = 2; g.setLineDash([8, 10]); g.beginPath(); g.moveTo(760, 120); g.lineTo(760, H - 120); g.stroke(); g.setLineDash([])
  // 右：字
  stamp(g, W - 120, 130, '凡几纸')
  const d = new Date(n.created)
  const date = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
  postmark(g, W - 300, 150, date)
  g.fillStyle = '#2B2A28'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'
  g.font = `30px ${FONT}`
  g.fillText(`写给 ${n.from === 'me' ? peer : '我'}：`, 820, 300)
  g.font = `36px ${FONT}`
  const body = n.text || '（一张画，没写字）'
  const lines = wrap(g, body, 820, 370, W - 900, 58, 8)
  // 横线
  g.strokeStyle = 'rgba(62,107,110,0.18)'; g.lineWidth = 1.5
  for (let i = 0; i < Math.max(6, lines); i++) { g.beginPath(); g.moveTo(820, 385 + i * 58); g.lineTo(W - 80, 385 + i * 58); g.stroke() }
  g.font = `30px ${FONT}`; g.fillStyle = '#6B655B'; g.textAlign = 'right'
  g.fillText(`—— ${n.from === 'me' ? '我' : n.author}`, W - 90, 385 + Math.max(6, lines) * 58 + 20)
  g.textAlign = 'left'; g.font = `24px ${FONT}`; g.fillStyle = '#A39B8C'
  const mood = n.mood && MOOD_CN[n.mood] ? ` · ${MOOD_CN[n.mood]}` : ''
  g.fillText(`折成了「${n.phrase}」${mood} · ${date}`, 820, H - 140)
  g.fillStyle = '#C8553D'; g.font = `600 26px ${SERIF}`; g.textAlign = 'right'
  g.fillText('凡几 · 想你一次，就折一只', W - 80, H - 90)
  if (opts?.live !== false) {
    g.save()
    g.fillStyle = 'rgba(200,85,61,0.12)'; g.strokeStyle = 'rgba(200,85,61,0.55)'; g.lineWidth = 1.6
    g.fillRect(72, H - 92, 238, 38); g.strokeRect(72, H - 92, 238, 38)
    g.fillStyle = '#B5493A'; g.font = `500 20px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'
    g.fillText(opts?.passphrase?.trim() ? '✦ 含加密活信 · 拖入凡几拆封' : '✦ 含活信 · 拖入凡几可复活', 84, H - 73)
    g.restore()
  }
  const rawBlob = await toBlob(c)
  if (opts?.live === false) return rawBlob
  try {
    const sealed = await sealLiveLetter(n, opts?.passphrase || '')
    const pngBytes = new Uint8Array(await rawBlob.arrayBuffer())
    const out = embedPngText(pngBytes, LIVE_CHUNK_KEY, sealed)
    const ab = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer
    return new Blob([ab], { type: 'image/png' })
  } catch {
    return rawBlob
  }
}

/** 纸庭明信片：截下当前纸庭，镶进纸框 */
export async function gardenPostcard(src: HTMLCanvasElement, title: string, line: string): Promise<Blob> {
  if (document.fonts?.ready) { try { await document.fonts.ready } catch {} }
  const W = 1600, H = 1100
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  paperBg(g, W, H)
  const iw = W - 160, ih = Math.min(H - 300, iw * src.height / src.width)
  const ix = 80, iy = 80
  g.save(); g.shadowColor = 'rgba(70,45,20,0.28)'; g.shadowBlur = 30; g.shadowOffsetY = 10; g.fillStyle = '#fff'; g.fillRect(ix - 14, iy - 14, iw + 28, ih + 28); g.restore()
  // 按画布比例裁中间
  const sr = src.width / src.height, dr = iw / ih
  let sx = 0, sy = 0, sw = src.width, sh = src.height
  // 竖屏截图：纸庭的地面和折物在下面，裁的时候往下靠
  if (sr > dr) { sw = src.height * dr; sx = (src.width - sw) / 2 } else { sh = src.width / dr; sy = (src.height - sh) * 0.88 }
  g.drawImage(src, sx, sy, sw, sh, ix, iy, iw, ih)
  g.fillStyle = '#2B2A28'; g.font = `600 40px ${SERIF}`; g.fillText(title, 90, iy + ih + 90)
  g.font = `30px ${FONT}`; g.fillStyle = '#6B655B'
  wrap(g, line, 90, iy + ih + 145, W - 520, 44, 2)
  stamp(g, W - 130, iy + ih + 110, '凡几纸')
  postmark(g, W - 330, iy + ih + 110, new Date().toLocaleDateString('zh-CN'))
  return toBlob(c)
}

/** 月度 / 纪念日回忆长图：把纸约的往来纸笺、回折与双人合折汇成宣纸竖卷 */
export async function memoryScrollPostcard(p: PactRec, allNotes: NoteRec[]): Promise<Blob> {
  if (document.fonts?.ready) { try { await document.fonts.ready } catch {} }
  const items = allNotes
    .filter(n => n.status === 'opened' || n.status === 'released' || n.from === 'me')
    .slice()
    .sort((a, b) => b.created - a.created)
    .slice(0, 6)
  const W = 1000
  const rowH = 190
  const H = Math.max(760, 440 + items.length * rowH + 170)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  paperBg(g, W, H, 40, 30, 95)

  // 顶部标题与印章
  g.fillStyle = '#2B3E42'; g.font = `700 44px ${SERIF}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  g.fillText(p.kind === 'self' ? '写给未来的自己 · 回忆长卷' : `你与 ${p.peer} · 凡几回忆长卷`, 70, 115)
  g.fillStyle = '#6B655B'; g.font = `24px ${FONT}`
  g.fillText(`截至 ${new Date().toLocaleDateString('zh-CN')} · 共收存 ${allNotes.length} 张纸笺`, 70, 160)
  stamp(g, W - 110, 115, '凡几志')

  // 三枚统计卡
  const replyCount = allNotes.filter(n => !!n.replyTo).length
  const keepsakeCount = (p.keepsakes || []).length
  const stats = [
    ['互寄纸笺', `${allNotes.length} 封`],
    ['两相回折', `${replyCount} 次`],
    ['合折信物', `${keepsakeCount} 件`],
  ]
  stats.forEach(([label, val], i) => {
    const sx = 70 + i * 294, sy = 200
    g.fillStyle = 'rgba(255,253,248,0.82)'; g.strokeStyle = 'rgba(130,96,62,0.22)'; g.lineWidth = 1.5
    g.fillRect(sx, sy, 272, 116); g.strokeRect(sx, sy, 272, 116)
    g.fillStyle = '#B5493A'; g.font = `700 36px ${SERIF}`; g.textAlign = 'center'
    g.fillText(val, sx + 136, sy + 62)
    g.fillStyle = '#6B655B'; g.font = `22px ${FONT}`
    g.fillText(label, sx + 136, sy + 98)
  })

  // 精选纸笺列表
  g.textAlign = 'left'
  g.fillStyle = '#2B3E42'; g.font = `600 28px ${SERIF}`
  g.fillText('近期纸笺留影', 70, 380)
  g.strokeStyle = 'rgba(130,96,62,0.25)'; g.lineWidth = 1.5
  g.beginPath(); g.moveTo(70, 396); g.lineTo(W - 70, 396); g.stroke()

  if (!items.length) {
    g.fillStyle = '#8C8478'; g.font = `26px ${FONT}`
    g.fillText('纸庭刚刚启程，寄出第一只折纸后，这里会记下你们的往来足迹。', 70, 470)
  } else {
    items.forEach((n, idx) => {
      const y0 = 420 + idx * rowH
      g.fillStyle = 'rgba(255,253,248,0.78)'; g.strokeStyle = 'rgba(130,96,62,0.16)'; g.lineWidth = 1.2
      g.fillRect(70, y0, W - 140, rowH - 22); g.strokeRect(70, y0, W - 140, rowH - 22)
      const concept = compose(n.phrase)
      const pp = PAPER[n.paper] ?? PAPER.plain
      drawFold(g, concept.body, concept.look, 155, y0 + 130, { t: 1, scale: 1.35, shadow: true, paper: [pp.h, pp.s, 95] })
      const d = new Date(n.created)
      const ds = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
      g.fillStyle = '#6B655B'; g.font = `21px ${FONT}`; g.textAlign = 'left'
      g.fillText(`${n.from === 'me' ? '我' : n.author} · 折成「${n.phrase}」 · ${ds}`, 250, y0 + 44)
      g.fillStyle = '#2B2A28'; g.font = `26px ${FONT}`
      wrap(g, n.text || '（一幅手绘小画）', 250, y0 + 88, W - 350, 38, 2)
    })
  }

  g.fillStyle = '#B5493A'; g.font = `600 24px ${SERIF}`; g.textAlign = 'center'
  g.fillText('凡几 FANJI · 想你一次，就折一只', W / 2, H - 62)
  return toBlob(c)
}

export async function saveOrShare(blob: Blob, name: string) {
  const file = new File([blob], name, { type: 'image/png' })
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean }
  if (nav.share && nav.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await nav.share({ files: [file], title: '凡几' }); return 'shared' } catch {}
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  return 'saved'
}
