// 凡几 v5 · 端到端加密与打包（严格 WebCrypto AES-256-GCM + 解压炸弹上限）
// 纸匣：AES-GCM，密钥 = PBKDF2-SHA256(链接里的随机密钥 + 6 位取件口令)。随机密钥只放在 URL 的 # 片段，不会发给服务器。
// 纸约信箱：每个纸约一把 128 位随机密钥，服务器只转发密文。
const te = new TextEncoder(), td = new TextDecoder()
export const secure = typeof crypto !== 'undefined' && !!crypto.subtle
const MAX_DECOMPRESS_BYTES = 6 * 1024 * 1024 // 6 MiB 防压缩炸弹上限

function assertSecure() {
  if (!secure) {
    throw new Error('当前页面未处于 HTTPS 或 localhost 安全上下文，已禁止不安全的加密降级，请改用 HTTPS 访问后再寄送或同步')
  }
}

export const b64u = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
export const ub64u = (s: string) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u }
export const randKey = (n = 16) => b64u(crypto.getRandomValues(new Uint8Array(n)))
export const randCode = () => String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))

async function pipeLimited(u: Uint8Array, s: CompressionStream | DecompressionStream, maxBytes = MAX_DECOMPRESS_BYTES): Promise<Uint8Array> {
  const reader = new Blob([u as BlobPart]).stream().pipeThrough(s).getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      try { await reader.cancel() } catch {}
      throw new Error('数据解压体积超出安全上限')
    }
    chunks.push(value)
  }
  return cat(...chunks)
}

const canDeflateRaw = (() => {
  if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') return false
  try {
    new CompressionStream('deflate-raw')
    new DecompressionStream('deflate-raw')
    return true
  } catch {
    return false
  }
})()

// 显式 1 字节压缩头：0x01 = deflate-raw，0x00 = 原始 UTF-8；同时向下兼容旧版无头 deflate-raw 密文
export const zip = async (s: string): Promise<Uint8Array> => {
  const raw = te.encode(s)
  if (canDeflateRaw) {
    const z = await pipeLimited(raw, new CompressionStream('deflate-raw'))
    return cat(new Uint8Array([1]), z)
  }
  return cat(new Uint8Array([0]), raw)
}

export const unzip = async (u: Uint8Array): Promise<string> => {
  if (!u.length) throw new Error('空密文')
  if (u[0] === 0) return td.decode(u.slice(1))
  if (u[0] === 1) {
    if (!canDeflateRaw) throw new Error('当前浏览器不支持解压该纸匣，请升级浏览器')
    return td.decode(await pipeLimited(u.slice(1), new DecompressionStream('deflate-raw')))
  }
  // 向下兼容旧版未带头字节的 deflate-raw 或裸 JSON
  if (u[0] === 0x7b || u[0] === 0x5b) return td.decode(u)
  if (!canDeflateRaw) throw new Error('当前浏览器不支持解压该纸匣')
  return td.decode(await pipeLimited(u, new DecompressionStream('deflate-raw')))
}

const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o }

async function pbkdf(secret: string, code: string, salt: Uint8Array) {
  assertSecure()
  const base = await crypto.subtle.importKey('raw', te.encode(secret + '|' + code), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 120000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
const rawKey = (k: string) => {
  assertSecure()
  return crypto.subtle.importKey('raw', ub64u(k) as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/** 用“链接密钥 + 口令”封一个对象（强制 AES-256-GCM） */
export async function sealBox(obj: unknown, secret: string, code: string) {
  assertSecure()
  const data = await zip(JSON.stringify(obj))
  const salt = crypto.getRandomValues(new Uint8Array(12)), iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await pbkdf(secret, code, salt)
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data as BufferSource))
  return 'g' + b64u(cat(salt, iv, c))
}

export async function openBox<T>(s: string, secret: string, code: string): Promise<T> {
  assertSecure()
  if (!s || s[0] !== 'g') throw new Error('纸匣格式不受支持或已停用旧版不安全混淆格式')
  const u = ub64u(s.slice(1))
  if (u.length < 40) throw new Error('纸匣数据损坏')
  const key = await pbkdf(secret, code, u.slice(0, 12))
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(12, 24) }, key, u.slice(24)))
  return JSON.parse(await unzip(p))
}

/** 纸约信箱里的消息（强制 AES-GCM） */
export async function sealMsg(obj: unknown, k: string) {
  assertSecure()
  const data = te.encode(JSON.stringify(obj))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await rawKey(k), data))
  return 'g' + b64u(cat(iv, c))
}

export async function openMsg<T>(s: string, k: string): Promise<T> {
  assertSecure()
  if (!s || s[0] !== 'g') throw new Error('消息格式不受支持')
  const u = ub64u(s.slice(1))
  if (u.length < 28) throw new Error('消息数据损坏')
  return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await rawKey(k), u.slice(12))))
}

export async function sha(s: string) {
  assertSecure()
  return b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))))
}

/** 64 位小写十六进制 SHA-256（强制 WebCrypto） */
export async function shaHex(s: string): Promise<string> {
  assertSecure()
  const u = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s)))
  let out = ''
  for (let i = 0; i < u.length; i++) out += u[i].toString(16).padStart(2, '0')
  return out
}

/** 纸约共享密钥哈希鉴权（不向服务器泄露纸约加密密钥） */
export const pactProof = (pactKey: string) => shaHex('fanji-pact-auth:' + pactKey)
