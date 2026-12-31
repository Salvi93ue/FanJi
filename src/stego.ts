// 凡几 · 「一图藏一信」PNG tEXt 数据块隐写与活信封拆
// 纯原生实现标准 PNG CRC32 与数据块拼接，零视觉损毁、兼容所有浏览器与看图软件。
import { openBox, sealBox } from './crypto'
import type { Drawing } from './drawing'
import type { NoteRec } from './store'

export const LIVE_CHUNK_KEY = 'Fanji-LiveLetter'
const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 33) return false
  for (let i = 0; i < 8; i++) if (bytes[i] !== PNG_SIG[i]) return false
  return true
}

/** 将 ASCII 字符串作为标准 PNG tEXt 数据块插入 IEND 之前 */
export function embedPngText(png: Uint8Array, key: string, value: string): Uint8Array {
  if (!isPng(png)) return png
  const enc = new TextEncoder()
  const keyBytes = enc.encode(key.slice(0, 79))
  const valBytes = enc.encode(value)
  const dataLen = keyBytes.length + 1 + valBytes.length
  const chunk = new Uint8Array(12 + dataLen)
  const dv = new DataView(chunk.buffer)
  dv.setUint32(0, dataLen, false)
  chunk.set([0x74, 0x45, 0x58, 0x74], 4) // 'tEXt'
  chunk.set(keyBytes, 8)
  chunk[8 + keyBytes.length] = 0
  chunk.set(valBytes, 9 + keyBytes.length)
  dv.setUint32(8 + dataLen, crc32(chunk.subarray(4, 8 + dataLen)), false)

  // 找到 IEND 块起点
  let pos = 8
  let iendPos = -1
  const srcView = new DataView(png.buffer, png.byteOffset, png.byteLength)
  while (pos + 12 <= png.length) {
    const len = srcView.getUint32(pos, false)
    const type = String.fromCharCode(png[pos + 4], png[pos + 5], png[pos + 6], png[pos + 7])
    if (type === 'IEND') { iendPos = pos; break }
    pos += 12 + len
  }
  if (iendPos < 0) return png
  const out = new Uint8Array(png.length + chunk.length)
  out.set(png.subarray(0, iendPos), 0)
  out.set(chunk, iendPos)
  out.set(png.subarray(iendPos), iendPos + chunk.length)
  return out
}

/** 从 PNG 字节中提取指定 key 的 tEXt 数据块 */
export function extractPngText(png: Uint8Array, key: string): string | null {
  if (!isPng(png)) return null
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const dec = new TextDecoder()
  let pos = 8
  while (pos + 12 <= png.length) {
    const len = dv.getUint32(pos, false)
    if (pos + 12 + len > png.length) break
    const type = String.fromCharCode(png[pos + 4], png[pos + 5], png[pos + 6], png[pos + 7])
    if (type === 'tEXt') {
      const data = png.subarray(pos + 8, pos + 8 + len)
      const nul = data.indexOf(0)
      if (nul > 0 && dec.decode(data.subarray(0, nul)) === key) {
        return dec.decode(data.subarray(nul + 1))
      }
    }
    if (type === 'IEND') break
    pos += 12 + len
  }
  return null
}

export interface LiveLetterPayload {
  v: 1
  phrase: string
  text: string
  paper: string
  mood?: string
  author: string
  created: number
  melody?: number[]
  drawing?: Drawing
}

function toB64Url(str: string): string {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(b64: string): string {
  const pad = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)
  const bin = atob(pad)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export async function sealLiveLetter(note: NoteRec, passphrase = ''): Promise<string> {
  const payload: LiveLetterPayload = {
    v: 1,
    phrase: note.phrase,
    text: note.text,
    paper: note.paper,
    mood: note.mood,
    author: note.from === 'me' ? '纸友' : (note.author || '纸友'),
    created: note.created,
    ...(note.melody?.length ? { melody: note.melody } : {}),
    ...(note.drawing ? { drawing: note.drawing } : {}),
  }
  const pwd = passphrase.trim()
  if (pwd) {
    const enc = await sealBox(payload, 'fanji-live-v1', pwd)
    return 'enc:' + enc
  }
  return 'pub:' + toB64Url(JSON.stringify(payload))
}

export async function openLiveLetter(
  raw: string,
  passphrase = '',
): Promise<{ status: 'ok'; letter: LiveLetterPayload } | { status: 'locked' } | { status: 'error'; error: string }> {
  if (!raw || typeof raw !== 'string') return { status: 'error', error: '图片中未找到凡几活信数据' }
  if (raw.startsWith('pub:')) {
    try {
      const obj = JSON.parse(fromB64Url(raw.slice(4))) as LiveLetterPayload
      if (!obj || obj.v !== 1 || typeof obj.phrase !== 'string') return { status: 'error', error: '活信格式已损坏' }
      return { status: 'ok', letter: obj }
    } catch {
      return { status: 'error', error: '活信解码失败（可能已被聊天软件压缩）' }
    }
  }
  if (raw.startsWith('enc:')) {
    const pwd = passphrase.trim()
    if (!pwd) return { status: 'locked' }
    try {
      const obj = (await openBox(raw.slice(4), 'fanji-live-v1', pwd)) as LiveLetterPayload
      if (!obj || obj.v !== 1 || typeof obj.phrase !== 'string') return { status: 'error', error: '口令不对或活信已损坏' }
      return { status: 'ok', letter: obj }
    } catch {
      return { status: 'error', error: '口令不对，打不开这封藏在画里的信' }
    }
  }
  return { status: 'error', error: '无法识别的活信版本' }
}

export async function readLiveLetterFromFile(file: File): Promise<{ raw: string | null; error?: string }> {
  if (!file.type.includes('png') && !file.name.toLowerCase().endsWith('.png')) {
    return { raw: null, error: '请拖入凡几导出的 PNG 原图明信片（被压缩转成 JPG 会丢失隐写数据）' }
  }
  const buf = new Uint8Array(await file.arrayBuffer())
  const raw = extractPngText(buf, LIVE_CHUNK_KEY)
  if (!raw) return { raw: null, error: '这张 PNG 里没有发现凡几活信数据（若经微信发送，请发送「原图」）' }
  return { raw }
}
