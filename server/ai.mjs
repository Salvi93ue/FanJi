// 凡几 v5 · 外部 AI 增强代理（OpenAI 兼容协议 + SSRF 防护 + 熔断器 + 白名单校验）
import crypto from 'node:crypto'
import dns from 'node:dns/promises'
import net from 'node:net'

export const VALID_BODIES = new Set([
  'quad', 'bird', 'crane', 'fish', 'whale', 'octopus', 'jelly', 'crab', 'turtle', 'frog',
  'star5', 'shell', 'bee', 'butterfly', 'dragonfly', 'bug', 'ant', 'snail', 'worm', 'spider',
  'seed', 'sprout', 'flower', 'sunflower', 'tulip', 'dandelion', 'lotus', 'tree', 'pine',
  'willow', 'bamboo', 'grass', 'clover', 'cactus', 'mushroom', 'leaf', 'cloud', 'drop',
  'puddle', 'snowflake', 'swirl', 'rainbow', 'sun', 'moon', 'meteor', 'flame', 'firework',
  'bolt', 'umbrella', 'house', 'boat', 'lantern', 'candle', 'kite', 'plane', 'balloon',
  'windmill', 'bell', 'envelope', 'gift', 'cup', 'bottle', 'clock', 'scarf', 'pillow',
  'book', 'guitar', 'piano', 'camera', 'ball', 'snowball', 'car', 'bike', 'train', 'rocket',
  'planet', 'ice', 'gem', 'stone', 'snowman', 'scarecrow', 'chest', 'kettle', 'fridge',
  'stove', 'fan', 'magnet', 'mirror', 'apple', 'banana', 'grape', 'melon', 'carrot', 'candy',
  'cake', 'icecream', 'bread', 'cookie', 'honey', 'bone', 'cheese', 'dumpling', 'bowl', 'egg',
  'nut', 'heart', 'note', 'wave', 'mountain', 'road', 'cap', 'person', 'blob',
])

export const VALID_MOVES = new Set([
  'walk', 'hop', 'fly', 'swim', 'amphi', 'float', 'static', 'crawl', 'drift',
])

export const VALID_ELEMENTS = new Set([
  'rain', 'snow', 'heat', 'cold', 'light', 'wind', 'sound', 'scent',
  'heart', 'spark', 'steam', 'magic', 'pollen', 'ash', 'petal', 'bubble', 'gloom',
])

export const VALID_MOODS = new Set([
  'plain', 'happy', 'sad', 'love', 'calm', 'anxious', 'tired', 'grateful',
  'hopeful', 'miss', 'wronged', 'shy', 'proud', 'sorry',
])

export const VALID_PAPERS = new Set([
  'plain', 'pink', 'cyan', 'gold', 'moss', 'mist',
  'rose', 'warm', 'peach', 'violet', 'amber', 'sky', 'lilac', 'ash', 'cream', 'coral',
])

export const VALID_ACTIONS = new Set(['none', 'heart', 'magic', 'rain', 'sun', 'confetti'])

const ALLOWED_TAGS = new Set([
  'animal', 'plant', 'food', 'sweet', 'fruit', 'water', 'fire', 'ice', 'cold', 'hot',
  'light', 'bright', 'glow', 'magic', 'music', 'metal', 'wood', 'paper', 'cloth', 'glass',
  'stone', 'electric', 'wind', 'wind_turn', 'cloud', 'rain', 'snow', 'sun', 'moon', 'star',
  'bird', 'fish', 'bug', 'cat', 'dog', 'bear', 'rabbit', 'fox', 'panda', 'deer', 'duck',
  'flower', 'tree', 'seed', 'mushroom', 'sweet_scent', 'warm', 'soft', 'cute', 'happy', 'sad',
  'calm', 'shy', 'brave', 'sleepy', 'lucky', 'treasure', 'gift', 'letter', 'toy', 'drink',
  'coffee', 'tea', 'milktea', 'shelter', 'ride', 'house', 'boat', 'lantern', 'candle', 'book',
  'phone', 'box', 'kite', 'plane', 'balloon', 'umbrella', 'firework', 'magnet', 'bell',
])

const clampNum = (v, min, max, fallback) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

// ---------------- SSRF 防护（完整覆盖 IPv4 / IPv6 / IPv4-mapped IPv6 / CGNAT / 重定向禁止） ----------------
function isBlockedIpv4(ip, allowLocal) {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true
  const [a, b] = parts
  // 0.0.0.0/8, 169.254.0.0/16 (链路本地 & 云元数据), 224.0.0.0/4 (多播/保留) 始终禁止
  if (a === 0 || (a === 169 && b === 254) || a >= 224) return true
  // 127.0.0.0/8 (回环), 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 100.64.0.0/10 (CGNAT)
  if (a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) {
    return !allowLocal
  }
  return false
}

function isBlockedIp(ip, allowLocal) {
  if (!ip || typeof ip !== 'string') return true
  const raw = ip.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0]
  if (net.isIPv4(raw)) return isBlockedIpv4(raw, allowLocal)
  if (!net.isIPv6(raw)) return true
  // IPv4-mapped IPv6（如 ::ffff:127.0.0.1 或 ::ffff:7f00:1）
  const v4Dot = raw.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (v4Dot) return isBlockedIpv4(v4Dot[1], allowLocal)
  const v4Hex = raw.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/)
  if (v4Hex) {
    const hi = parseInt(v4Hex[1], 16), lo = parseInt(v4Hex[2], 16)
    return isBlockedIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`, allowLocal)
  }
  // :: (未指定), fe80::/10 (链路本地 fe80..febf), ff00::/8 (多播) 始终禁止
  if (raw === '::' || /^fe[89ab][0-9a-f]:/.test(raw) || raw.startsWith('ff')) return true
  // ::1 (回环), fc00::/7 (ULA 私有网段 fc/fd)
  if (raw === '::1' || raw.startsWith('fc') || raw.startsWith('fd')) return !allowLocal
  return false
}

export async function validateAiBaseUrl(rawUrl, { allowLocal = false } = {}) {
  let u
  try { u = new URL(String(rawUrl || '').trim()) } catch { return { ok: false, error: '无效的接口地址' } }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { ok: false, error: '仅支持 http/https 接口地址' }
  if (u.username || u.password) return { ok: false, error: '接口地址不得包含账号密码片段' }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (!allowLocal && u.protocol !== 'https:') {
    return { ok: false, error: '公网外部 AI 接口必须使用 https://' }
  }
  if (host === 'metadata.google.internal' || host === '169.254.169.254' || host.endsWith('.internal') || host.endsWith('.local')) {
    return { ok: false, error: '禁止访问内部域名或元数据地址' }
  }
  if (net.isIP(host)) {
    if (isBlockedIp(host, allowLocal)) return { ok: false, error: '禁止访问该内网地址' }
    return { ok: true, url: u.toString().replace(/\/+$/, '') }
  }
  if (host === 'localhost') {
    if (!allowLocal) return { ok: false, error: '未开启本地接口放行（ALLOW_LOCAL_AI_URL=1）' }
    return { ok: true, url: u.toString().replace(/\/+$/, '') }
  }
  try {
    const addrs = await dns.lookup(host, { all: true })
    if (!addrs.length || addrs.some(a => isBlockedIp(a.address, allowLocal))) {
      return { ok: false, error: '目标域名解析到了受限内网地址' }
    }
  } catch {
    return { ok: false, error: '目标域名无法解析，已拒绝出站连接' }
  }
  return { ok: true, url: u.toString().replace(/\/+$/, '') }
}

// ---------------- 机械校验器 ----------------
export function validateConceptPayload(raw, fallbackName = '纸物') {
  if (!raw || typeof raw !== 'object') return null
  const body = typeof raw.body === 'string' && VALID_BODIES.has(raw.body) ? raw.body : null
  if (!body) return null
  const move = typeof raw.move === 'string' && VALID_MOVES.has(raw.move) ? raw.move : 'walk'
  const size = clampNum(raw.size, 0.65, 3.2, 1.1)
  const lookRaw = raw.look && typeof raw.look === 'object' ? raw.look : {}
  const look = {
    h: Math.round(clampNum(lookRaw.h, 0, 360, 35)),
    s: Math.round(clampNum(lookRaw.s, 12, 92, 52)),
    l: Math.round(clampNum(lookRaw.l, 22, 88, 62)),
  }
  for (const k of ['ear', 'tail', 'snout', 'pattern', 'neck']) {
    if (typeof lookRaw[k] === 'string' && /^[a-z0-9_]{1,16}$/.test(lookRaw[k])) look[k] = lookRaw[k]
  }
  if (lookRaw.rainbow === true) look.rainbow = true
  if (lookRaw.ghost === true) look.ghost = true
  if (lookRaw.gold === true) look.gold = true

  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.filter(t => typeof t === 'string' && ALLOWED_TAGS.has(t)))].slice(0, 8)
    : []
  const eats = Array.isArray(raw.eats)
    ? [...new Set(raw.eats.filter(t => typeof t === 'string' && ALLOWED_TAGS.has(t)))].slice(0, 4)
    : []
  const emits = Array.isArray(raw.emits)
    ? [...new Set(raw.emits.filter(t => typeof t === 'string' && VALID_ELEMENTS.has(t)))].slice(0, 3)
    : []

  return {
    key: 'ai_' + crypto.createHash('sha1').update(String(fallbackName)).digest('hex').slice(0, 8),
    name: String(raw.name || fallbackName).trim().slice(0, 14) || fallbackName,
    body,
    look,
    move,
    size,
    tags,
    eats,
    emits,
    origin: 'ai',
    reason: typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 40) : '',
  }
}

export function validateSuggestPayload(raw) {
  const arr = Array.isArray(raw?.suggestions) ? raw.suggestions : Array.isArray(raw) ? raw : []
  const out = []
  for (const it of arr) {
    if (!it || typeof it !== 'object') continue
    const phrase = String(it.phrase || '').trim().slice(0, 12)
    if (!phrase) continue
    out.push({
      phrase,
      reason: String(it.reason || '').trim().slice(0, 28) || '贴合此刻心意',
      mood: VALID_MOODS.has(it.mood) ? it.mood : 'plain',
      paper: VALID_PAPERS.has(it.paper) ? it.paper : 'plain',
    })
    if (out.length >= 3) break
  }
  return out.length ? { suggestions: out } : null
}

export function validateDiaryPayload(raw) {
  if (!raw || typeof raw !== 'object') return null
  const prose = String(raw.prose || '').trim().slice(0, 180)
  return prose.length >= 4 ? { prose } : null
}

export function validateReactPayload(raw) {
  if (!raw || typeof raw !== 'object') return null
  const reply = String(raw.reply || '').trim().slice(0, 90)
  const bubble = String(raw.bubble || '').trim().slice(0, 10)
  const action = VALID_ACTIONS.has(raw.action) ? raw.action : 'none'
  if (!reply && !bubble) return null
  return { reply, bubble: bubble || reply.slice(0, 8), action }
}

// ---------------- 解析 JSON ----------------
function extractJson(text) {
  const s = String(text || '').trim()
  if (!s) return null
  try { return JSON.parse(s) } catch {}
  const m = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (m) { try { return JSON.parse(m[1].trim()) } catch {} }
  const first = s.indexOf('{'), last = s.lastIndexOf('}')
  if (first >= 0 && last > first) { try { return JSON.parse(s.slice(first, last + 1)) } catch {} }
  return null
}

// ---------------- AI 代理工厂（带熔断器） ----------------
export function createAiProxy({ db, env = process.env } = {}) {
  const circuits = new Map() // key -> { fails, openUntil }
  const FAIL_THRESHOLD = 3
  const OPEN_MS = 60e3

  const serverCfg = () => ({
    baseUrl: String(env.FANJI_AI_BASE_URL || '').trim().replace(/\/+$/, ''),
    apiKey: String(env.FANJI_AI_API_KEY || '').trim(),
    model: String(env.FANJI_AI_MODEL || 'gpt-4o-mini').trim(),
    timeoutMs: clampNum(env.FANJI_AI_TIMEOUT_MS, 1500, 15000, 6500),
    allowLocal: env.ALLOW_LOCAL_AI_URL === '1',
    // 公网默认关闭匿名自定义代理，防 SSRF 滥用；仅在显式开启 ALLOW_CUSTOM_AI_URL=1 或本地放行时允许自定义上游
    allowCustom: env.ALLOW_CUSTOM_AI_URL === '1' || env.ALLOW_LOCAL_AI_URL === '1',
  })

  async function resolveTarget(custom) {
    const sc = serverCfg()
    if (custom && typeof custom === 'object' && custom.baseUrl && custom.apiKey) {
      if (!sc.allowCustom) {
        return { ok: false, status: 403, fallback: true, error: '公网服务端已关闭自定义上游代理，请使用服务端内置灵思或本机开启' }
      }
      const check = await validateAiBaseUrl(custom.baseUrl, { allowLocal: sc.allowLocal })
      if (!check.ok) return { ok: false, status: 400, error: check.error }
      return {
        ok: true,
        isCustom: true,
        baseUrl: check.url,
        apiKey: String(custom.apiKey).trim().slice(0, 256),
        model: String(custom.model || sc.model || 'gpt-4o-mini').trim().slice(0, 80),
        timeoutMs: sc.timeoutMs,
      }
    }
    if (!sc.baseUrl || !sc.apiKey) {
      return { ok: false, status: 503, fallback: true, error: '未配置外部 AI 接口' }
    }
    const check = await validateAiBaseUrl(sc.baseUrl, { allowLocal: sc.allowLocal })
    if (!check.ok) return { ok: false, status: 400, error: check.error }
    return { ok: true, isCustom: false, baseUrl: check.url, apiKey: sc.apiKey, model: sc.model, timeoutMs: sc.timeoutMs }
  }

  async function callChat(target, messages, maxTokens = 260) {
    const ckey = target.isCustom ? null : `${target.baseUrl}|${target.model}`
    const now = Date.now()
    if (ckey) {
      if (circuits.size > 200) {
        for (const [k, v] of circuits) if (v.openUntil <= now) circuits.delete(k)
      }
      const st = circuits.get(ckey)
      if (st && st.openUntil > now) {
        return { ok: false, status: 503, fallback: true, reason: 'circuit_open', error: '上游 AI 暂时熔断，已回退本机引擎' }
      }
    }
    const endpoint = target.baseUrl.endsWith('/chat/completions')
      ? target.baseUrl
      : `${target.baseUrl}/chat/completions`
    const t0 = Date.now()
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${target.apiKey}`,
        },
        body: JSON.stringify({
          model: target.model,
          messages,
          temperature: 0.55,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(target.timeoutMs),
      })
      const latencyMs = Date.now() - t0
      if (!res.ok) {
        if (ckey) {
          const cur = circuits.get(ckey) || { fails: 0, openUntil: 0 }
          cur.fails++
          if (cur.fails >= FAIL_THRESHOLD) cur.openUntil = Date.now() + OPEN_MS
          circuits.set(ckey, cur)
        }
        return {
          ok: false,
          status: res.status === 401 || res.status === 403 ? 401 : 502,
          fallback: true,
          reason: `http_${res.status}`,
          latencyMs,
          error: `上游 AI 返回 ${res.status}`,
        }
      }
      // 限制上游响应体 <= 256 KB，防超大响应体撑爆内存
      const text = await res.text()
      if (text.length > 262144) {
        return { ok: false, status: 502, fallback: true, reason: 'response_too_large', error: '上游返回过大，已回退本机引擎' }
      }
      const data = JSON.parse(text)
      const content = data?.choices?.[0]?.message?.content || ''
      if (ckey) circuits.delete(ckey)
      return { ok: true, content, latencyMs, model: data?.model || target.model }
    } catch (e) {
      if (ckey) {
        const cur = circuits.get(ckey) || { fails: 0, openUntil: 0 }
        cur.fails++
        if (cur.fails >= FAIL_THRESHOLD) cur.openUntil = Date.now() + OPEN_MS
        circuits.set(ckey, cur)
      }
      return {
        ok: false,
        status: 504,
        fallback: true,
        reason: e?.name === 'TimeoutError' ? 'timeout' : 'network_error',
        error: '外部 AI 超时或不可达，已回退本机引擎',
      }
    }
  }

  return {
    resetCircuit() { circuits.clear() },
    status() {
      const sc = serverCfg()
      return {
        serverConfigured: !!(sc.baseUrl && sc.apiKey),
        defaultModel: sc.baseUrl && sc.apiKey ? sc.model : '',
        allowCustom: sc.allowCustom,
      }
    },

    async handleTask(task, body) {
      const target = await resolveTarget(body?.custom)
      if (!target.ok) return target

      if (task === 'test') {
        const r = await callChat(target, [
          { role: 'system', content: '你是折纸小助手，只回复合法 JSON：{"ok":true,"word":"千纸鹤"}' },
          { role: 'user', content: '测试连通性' },
        ], 40)
        if (!r.ok) return r
        return { ok: true, status: 200, latencyMs: r.latencyMs, model: r.model }
      }

      if (task === 'concept') {
        const word = String(body?.word || '').trim().slice(0, 18)
        if (!word) return { ok: false, status: 400, error: '请输入物象词' }
        // 缓存键纳入模型隔离，且自定义上游不读写公共缓存
        const cacheKey = crypto.createHash('sha256').update(`concept:${target.model}:${word}`).digest('hex')
        if (db && !target.isCustom && !body?.noCache) {
          const hit = db.getAiCache(cacheKey)
          if (hit) return { ok: true, status: 200, concept: hit.result, cached: true, model: hit.model }
        }
        const sys = [
          '你是折纸世界“凡几”的物象设计师。把用户输入的任意词映射为一只折纸实体，仅输出纯 JSON 对象，不要任何解释。',
          `body 必须严格从以下集合选其一：${[...VALID_BODIES].join(',')}`,
          `move 必须从以下集合选其一：${[...VALID_MOVES].join(',')}`,
          `emits 最多选 2 个，必须来自：${[...VALID_ELEMENTS].join(',')}`,
          `tags 最多选 6 个，必须来自：${[...ALLOWED_TAGS].join(',')}`,
          'look 为 {h:0-360,s:20-85,l:28-80}；size 为 0.8-2.2；reason 为 15 字内中文简述。',
        ].join('\n')
        const r = await callChat(target, [
          { role: 'system', content: sys },
          { role: 'user', content: `请为“${word}”设计折纸属性 JSON` },
        ], 260)
        if (!r.ok) return r
        const parsed = validateConceptPayload(extractJson(r.content), word)
        if (!parsed) return { ok: false, status: 502, fallback: true, reason: 'schema_invalid', error: 'AI 输出不合规范，已回退本机折法' }
        if (db && !target.isCustom) db.setAiCache(cacheKey, 'concept', parsed, r.model)
        return { ok: true, status: 200, concept: parsed, cached: false, model: r.model, latencyMs: r.latencyMs }
      }

      if (task === 'suggest') {
        const text = String(body?.text || '').trim().slice(0, 400)
        if (text.length < 2) return { ok: false, status: 400, error: '文本太短' }
        const sys = [
          '你是折纸传情应用“凡几”的灵感顾问。根据纸笺内容推荐 3 个可折成的具体物象词（2~6字中文），返回 JSON：',
          '{"suggestions":[{"phrase":"物象词","reason":"16字内理由","mood":"情绪","paper":"纸色"}]}',
          `mood 仅限：${[...VALID_MOODS].join(',')}`,
          `paper 仅限：${[...VALID_PAPERS].join(',')}`,
        ].join('\n')
        const r = await callChat(target, [
          { role: 'system', content: sys },
          { role: 'user', content: `纸笺内容：\n${text}` },
        ], 300)
        if (!r.ok) return r
        const parsed = validateSuggestPayload(extractJson(r.content))
        if (!parsed) return { ok: false, status: 502, fallback: true, reason: 'schema_invalid', error: '推荐格式不合规范' }
        return { ok: true, status: 200, ...parsed, model: r.model, latencyMs: r.latencyMs }
      }

      if (task === 'diary') {
        const events = Array.isArray(body?.events) ? body.events.map(e => String(e).slice(0, 60)).slice(0, 10) : []
        if (!events.length) return { ok: false, status: 400, error: '没有可润色的事件' }
        const sys = '你是中文短章润色者。把折纸纸庭里的一串连锁事件润色为 1~2 句鲜活克制、有人味的小日记（80字内，不要括号解释，不要鸡汤）。只输出 JSON：{"prose":"..."}'
        const r = await callChat(target, [
          { role: 'system', content: sys },
          { role: 'user', content: `事件序列：\n${events.join(' → ')}` },
        ], 200)
        if (!r.ok) return r
        const parsed = validateDiaryPayload(extractJson(r.content))
        if (!parsed) return { ok: false, status: 502, fallback: true, reason: 'schema_invalid', error: '润色格式不合规范' }
        return { ok: true, status: 200, ...parsed, model: r.model, latencyMs: r.latencyMs }
      }

      if (task === 'react') {
        const phrase = String(body?.phrase || '纸鹤').slice(0, 16)
        const text = String(body?.text || '').slice(0, 200)
        const scene = String(body?.scene || '竹溪小院').slice(0, 16)
        const sys = [
          '你是折纸世界“凡几”里一只活过来的折纸小生灵。用鲜活幽默、接地气又温柔的语气回应主人，不要说教、不要像客服。',
          '输出 JSON：{"reply":"40字内回信","bubble":"8字内头顶气泡","action":"none|heart|magic|rain|sun|confetti"}',
        ].join('\n')
        const r = await callChat(target, [
          { role: 'system', content: sys },
          { role: 'user', content: `当前纸境：${scene}；折物：${phrase}；主人说了：${text || '戳了你一下'}` },
        ], 180)
        if (!r.ok) return r
        const parsed = validateReactPayload(extractJson(r.content))
        if (!parsed) return { ok: false, status: 502, fallback: true, reason: 'schema_invalid', error: '回应格式不合规范' }
        return { ok: true, status: 200, ...parsed, model: r.model, latencyMs: r.latencyMs }
      }

      return { ok: false, status: 404, error: 'unknown ai task' }
    },
  }
}
