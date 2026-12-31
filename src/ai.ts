// 凡几 v5 · 外部 AI 增强客户端（灵思）
// 原则：未开启或任何异常/超时均 100% 静默回退到本地确定性纸性引擎，绝不阻塞使用。
// 支持「浏览器直连（密钥不出设备、零服务端 SSRF 风险）」与「服务端硬化代理」双通道。
import { compose, suggestFromNote } from './engine/compose'
import { sanitizeCustomPolys } from './engine/polySanitize'
import type { Concept, Element, Move } from './engine/types'
import { apiBase } from './sync'
import { getAuthToken } from './store'

export interface AiPreset {
  id: string
  label: string
  baseUrl: string
  model: string
  hint: string
}

export const AI_PRESETS: AiPreset[] = [
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', hint: '性价比高、中文理解好' },
  { id: 'siliconflow', label: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'Qwen/Qwen2.5-7B-Instruct', hint: '开源模型丰富，带免费额度' },
  { id: 'moonshot', label: 'Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k', hint: '中文文案润色细腻' },
  { id: 'dashscope', label: '通义千问', baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', hint: '阿里云兼容 OpenAI 接口' },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', hint: '官方 OpenAI 接口' },
  { id: 'custom', label: '自定义网站', baseUrl: '', model: '', hint: '填写任意 OpenAI 兼容 HTTPS 地址' },
]

export interface AiConfig {
  enabled: boolean
  mode: 'server' | 'custom'
  transport: 'auto' | 'direct' | 'proxy'
  preset?: string
  baseUrl: string
  apiKey: string
  model: string
  enhanceConcept: boolean
  enhanceDiary: boolean
}

export interface AiGalleryItem {
  word: string
  concept: Concept
  createdAt: number
  reason?: string
}

const CFG_KEY = 'fanji.ai.cfg'
const CONCEPT_CACHE_KEY = 'fanji.ai.concepts'
const GALLERY_KEY = 'fanji.ai.gallery'

const DEFAULT_CFG: AiConfig = {
  enabled: false,
  mode: 'custom',
  transport: 'auto',
  preset: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  enhanceConcept: true,
  enhanceDiary: true,
}

const VALID_MOVES = new Set<Move>(['walk', 'hop', 'fly', 'swim', 'amphi', 'float', 'static', 'crawl', 'drift'])
const VALID_ELEMENTS = new Set<Element>(['rain', 'snow', 'heat', 'cold', 'light', 'wind', 'sound', 'scent', 'heart', 'spark', 'steam', 'magic', 'pollen', 'ash', 'petal', 'bubble', 'gloom'])

export function getAiConfig(): AiConfig {
  try {
    const raw = JSON.parse(localStorage.getItem(CFG_KEY) || 'null')
    if (raw && typeof raw === 'object') return { ...DEFAULT_CFG, ...raw }
  } catch {}
  return { ...DEFAULT_CFG }
}

export function setAiConfig(patch: Partial<AiConfig>): AiConfig {
  const next = { ...getAiConfig(), ...patch }
  try { localStorage.setItem(CFG_KEY, JSON.stringify(next)) } catch {}
  return next
}

export function loadAiGallery(): AiGalleryItem[] {
  try {
    const raw = JSON.parse(localStorage.getItem(GALLERY_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter(x => x && typeof x.word === 'string' && x.concept?.look?.customPolys?.length >= 2) : []
  } catch { return [] }
}

export function saveAiGalleryItem(word: string, concept: Concept, reason = '') {
  try {
    const list = loadAiGallery().filter(x => x.word !== word)
    list.unshift({ word, concept, createdAt: Date.now(), reason })
    localStorage.setItem(GALLERY_KEY, JSON.stringify(list.slice(0, 36)))
  } catch {}
}

export function removeAiGalleryItem(word: string) {
  try {
    const list = loadAiGallery().filter(x => x.word !== word)
    localStorage.setItem(GALLERY_KEY, JSON.stringify(list))
  } catch {}
}

function authHeaders(): Record<string, string> {
  const tok = getAuthToken()
  return {
    'content-type': 'application/json',
    ...(tok ? { authorization: `Bearer ${tok}` } : {}),
  }
}

function customPayload(cfg: AiConfig) {
  if (cfg.mode !== 'custom') return undefined
  if (!cfg.baseUrl.trim() || !cfg.apiKey.trim()) return undefined
  return { baseUrl: cfg.baseUrl.trim(), apiKey: cfg.apiKey.trim(), model: cfg.model.trim() || 'gpt-4o-mini' }
}

function normalizeDirectUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim())
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1'
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null
    const base = u.toString().replace(/\/+$/, '')
    return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`
  } catch { return null }
}

function extractJson(text: string): Record<string, unknown> | null {
  if (!text) return null
  const stripped = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim()
  try { return JSON.parse(stripped) } catch {}
  const m = stripped.match(/\{[\s\S]*\}/)
  if (!m) return null
  try { return JSON.parse(m[0]) } catch { return null }
}

async function directChat(
  cfg: AiConfig,
  messages: { role: 'system' | 'user'; content: string }[],
  maxTokens = 320,
  timeoutMs = 12000,
): Promise<{ ok: true; content: string; latencyMs: number; model: string } | { ok: false; error: string; corsOrNetwork?: boolean }> {
  const endpoint = normalizeDirectUrl(cfg.baseUrl)
  if (!endpoint) return { ok: false, error: '接口地址需以 https:// 开头' }
  const apiKey = cfg.apiKey.trim()
  if (!apiKey) return { ok: false, error: '请先填写 API 密钥' }
  const model = cfg.model.trim() || 'gpt-4o-mini'
  const t0 = Date.now()
  try {
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, messages, temperature: 0.55, max_tokens: maxTokens }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const latencyMs = Date.now() - t0
    const txt = await r.text()
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) return { ok: false, error: `密钥无效或无权限（HTTP ${r.status}）` }
      if (r.status === 402) return { ok: false, error: '账号余额不足（HTTP 402）' }
      if (r.status === 404) return { ok: false, error: '接口路径或模型名不存在（HTTP 404）' }
      if (r.status === 429) return { ok: false, error: '请求过于频繁或触发限流（HTTP 429）' }
      return { ok: false, error: `上游返回 HTTP ${r.status}` }
    }
    const data = JSON.parse(txt)
    const content = String(data?.choices?.[0]?.message?.content || '')
    return { ok: true, content, latencyMs, model: String(data?.model || model) }
  } catch (e) {
    if (e instanceof Error && e.name === 'TimeoutError') return { ok: false, error: '连接超时，请检查网络或接口地址' }
    return { ok: false, corsOrNetwork: true, error: '浏览器直连被跨域策略拦住或网络不可达' }
  }
}

function sanitizeClientConcept(raw: Record<string, unknown> | null, word: string, requirePolys = false): { concept: Concept; reason: string } | null {
  if (!raw) return null
  const lookRaw = raw.look && typeof raw.look === 'object' ? (raw.look as Record<string, unknown>) : {}
  const clamp = (v: unknown, lo: number, hi: number, fb: number) => {
    const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fb
  }
  const polys = sanitizeCustomPolys(raw.polys ?? lookRaw.customPolys)
  if (requirePolys && !polys) return null
  const body = typeof raw.body === 'string' && /^[a-z0-9_]{2,20}$/.test(raw.body) ? raw.body : 'blob'
  const move: Move = typeof raw.move === 'string' && VALID_MOVES.has(raw.move as Move) ? (raw.move as Move) : 'walk'
  const emits = Array.isArray(raw.emits)
    ? raw.emits.filter((e): e is Element => typeof e === 'string' && VALID_ELEMENTS.has(e as Element)).slice(0, 2)
    : []
  const tags = Array.isArray(raw.tags)
    ? raw.tags.filter((t): t is string => typeof t === 'string' && /^[a-z_]{2,16}$/.test(t)).slice(0, 6)
    : []
  const customId = polys ? 'ai_' + Math.abs(JSON.stringify(polys).split('').reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)).toString(36) : undefined
  const concept: Concept = {
    key: 'ai_' + word.slice(0, 8),
    name: String(raw.name || word).trim().slice(0, 14) || word,
    body,
    look: {
      h: Math.round(clamp(lookRaw.h, 0, 360, 35)),
      s: Math.round(clamp(lookRaw.s, 18, 90, 56)),
      l: Math.round(clamp(lookRaw.l, 26, 84, 62)),
      ...(lookRaw.rainbow === true ? { rainbow: true } : {}),
      ...(lookRaw.ghost === true ? { ghost: true } : {}),
      ...(lookRaw.gold === true ? { gold: true } : {}),
      ...(polys ? { customPolys: polys, customId } : {}),
    },
    move,
    size: clamp(raw.size, 0.75, 2.2, 1.1),
    tags,
    eats: [],
    emits,
    origin: polys ? '✦ 灵思造纸' : '✦ 灵思所折',
  }
  return { concept, reason: typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 36) : '' }
}

function loadConceptCache(): Record<string, Concept> {
  try {
    const o = JSON.parse(localStorage.getItem(CONCEPT_CACHE_KEY) || '{}')
    return o && typeof o === 'object' ? o : {}
  } catch { return {} }
}
function saveConceptCache(word: string, c: Concept) {
  try {
    const o = loadConceptCache()
    o[word] = c
    const keys = Object.keys(o)
    if (keys.length > 120) delete o[keys[0]]
    localStorage.setItem(CONCEPT_CACHE_KEY, JSON.stringify(o))
  } catch {}
}

export async function fetchAiStatus(): Promise<{ serverConfigured: boolean; defaultModel: string; allowCustom?: boolean }> {
  try {
    const r = await fetch(`${apiBase()}/api/ai/status`, { cache: 'no-store', signal: AbortSignal.timeout(3500) })
    if (!r.ok) return { serverConfigured: false, defaultModel: '', allowCustom: false }
    return await r.json()
  } catch {
    return { serverConfigured: false, defaultModel: '', allowCustom: false }
  }
}

export async function testAiConnection(cfg: AiConfig = getAiConfig()): Promise<{ ok: boolean; latencyMs?: number; model?: string; via?: 'direct' | 'proxy'; error?: string }> {
  if (cfg.mode === 'custom' && cfg.transport !== 'proxy') {
    const direct = await directChat(cfg, [
      { role: 'system', content: '你是折纸助手，只回复合法 JSON：{"ok":true,"word":"千纸鹤"}' },
      { role: 'user', content: '测试连通性' },
    ], 40, 10000)
    if (direct.ok) return { ok: true, latencyMs: direct.latencyMs, model: direct.model, via: 'direct' }
    if (!direct.corsOrNetwork || cfg.transport === 'direct') return { ok: false, error: direct.error }
  }
  try {
    const r = await fetch(`${apiBase()}/api/ai/test`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(10000),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.ok) return { ok: false, error: d.error || `请求失败（${r.status}）` }
    return { ok: true, latencyMs: d.latencyMs, model: d.model, via: 'proxy' }
  } catch {
    return { ok: false, error: '连接超时或信使服务未响应' }
  }
}

/**
 * AI 参数化造新折纸：直接生成 4~10 个 2D 多边形折面，归一化后写入个人「AI 造物图鉴」。
 */
export async function aiCraftOrigami(word: string, cfg: AiConfig = getAiConfig()): Promise<{ concept: Concept; reason: string; fromAi: boolean; error?: string }> {
  const w = word.trim().slice(0, 18)
  const fallback = compose(w)
  if (!cfg.enabled || !w) return { concept: fallback, reason: '', fromAi: false, error: '请先在设置里开启并配置灵思 AI' }

  const sys = [
    '你是折纸几何设计师。为任意词语创作一只全新 2D 多边形折纸，仅输出纯 JSON，不要任何解释或 Markdown。',
    '坐标系：脚底在 y=0，向上为负，x 范围 -40..40，y 范围 -75..0。',
    'polys 为 4~10 个折面多边形数组，每项为 {"role":"m|a|d|l|w|k|o|y|r|g|b|sky|pink|gray|glow","pts":[x1,y1,x2,y2,x3,y3,...],"part":"head|wing|tail|leg|eye(可选)","flat":false}，每个多边形 3~7 个顶点，尽量有层次和辨识度。',
    '同时返回：{"name":"短名","body":"blob","move":"walk|hop|fly|swim|float|static|drift","size":1.1,"look":{"h":0-360,"s":30-80,"l":35-75},"tags":["cute"],"emits":["light"],"reason":"15字内设计说明","polys":[...]}',
  ].join('\n')

  if (cfg.mode === 'custom' && cfg.transport !== 'proxy') {
    const direct = await directChat(cfg, [
      { role: 'system', content: sys },
      { role: 'user', content: `请为“${w}”设计全新折纸多边形 JSON` },
    ], 700, 15000)
    if (direct.ok) {
      const parsed = sanitizeClientConcept(extractJson(direct.content), w, true)
      if (parsed) {
        saveConceptCache(w, parsed.concept)
        saveAiGalleryItem(w, parsed.concept, parsed.reason)
        return { concept: parsed.concept, reason: parsed.reason, fromAi: true }
      }
      return { concept: fallback, reason: '', fromAi: false, error: '模型返回的折面几何不规范，已回退本地折法' }
    }
    if (!direct.corsOrNetwork || cfg.transport === 'direct') {
      return { concept: fallback, reason: '', fromAi: false, error: direct.error }
    }
  }

  try {
    const r = await fetch(`${apiBase()}/api/ai/craft`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ word: w, custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(15000),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok && d.ok && d.concept) {
      saveConceptCache(w, d.concept)
      saveAiGalleryItem(w, d.concept, d.concept.reason || '')
      return { concept: d.concept as Concept, reason: d.concept.reason || '', fromAi: true }
    }
    return { concept: fallback, reason: '', fromAi: false, error: d.error || '造纸失败，已回退本地折法' }
  } catch {
    return { concept: fallback, reason: '', fromAi: false, error: '请求超时，已回退本地折法' }
  }
}

/**
 * 智能造物：本地词典命中直接秒出；若为生僻词且开启了灵思，调用外部 AI 推理合规属性并缓存，失败无缝回退本地。
 */
export async function aiCompose(word: string): Promise<{ concept: Concept; fromAi: boolean; fallback?: boolean }> {
  const local = compose(word)
  const cfg = getAiConfig()
  const isUnknown = !!local.origin && local.origin.includes('神秘纸团')
  const w = word.trim()
  const cached = loadConceptCache()[w]
  if (cached) return { concept: { ...cached, tags: [...cached.tags], eats: [...cached.eats], emits: [...cached.emits], look: { ...cached.look } }, fromAi: true }
  if (!cfg.enabled || !cfg.enhanceConcept || !isUnknown) {
    return { concept: local, fromAi: false }
  }

  if (cfg.mode === 'custom' && cfg.transport !== 'proxy') {
    const crafted = await aiCraftOrigami(w, cfg)
    if (crafted.fromAi) return { concept: crafted.concept, fromAi: true }
  }

  try {
    const r = await fetch(`${apiBase()}/api/ai/concept`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ word: w, custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(8000),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok && d.ok && d.concept) {
      saveConceptCache(w, d.concept)
      return { concept: d.concept as Concept, fromAi: true }
    }
  } catch {}
  return { concept: local, fromAi: false, fallback: true }
}

/** 智能折法推荐（失败无缝回退本地 suggestFromNote） */
export async function aiSuggest(text: string): Promise<{ items: { phrase: string; reason: string; mood?: string; paper?: string }[]; fromAi: boolean }> {
  const local = suggestFromNote(text).map(x => ({ phrase: x.phrase, reason: x.reason }))
  const cfg = getAiConfig()
  if (!cfg.enabled || text.trim().length < 4) return { items: local, fromAi: false }
  if (cfg.mode === 'custom' && cfg.transport !== 'proxy') {
    const sys = '你是折纸传情应用“凡几”的灵感顾问。根据纸笺内容推荐 3 个可折成的具体物象词（2~6字中文），仅输出 JSON：{"suggestions":[{"phrase":"物象词","reason":"16字内理由"}]}'
    const direct = await directChat(cfg, [{ role: 'system', content: sys }, { role: 'user', content: `纸笺内容：\n${text.slice(0, 400)}` }], 260, 9000)
    if (direct.ok) {
      const obj = extractJson(direct.content)
      if (obj && Array.isArray(obj.suggestions)) {
        const items = obj.suggestions
          .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof (x as Record<string, unknown>).phrase === 'string')
          .map(x => ({ phrase: String(x.phrase).trim().slice(0, 14), reason: String(x.reason || '贴合此刻心情').trim().slice(0, 30) }))
          .filter(x => x.phrase)
          .slice(0, 3)
        if (items.length) return { items, fromAi: true }
      }
    }
  }
  try {
    const r = await fetch(`${apiBase()}/api/ai/suggest`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ text: text.slice(0, 400), custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(7000),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok && d.ok && Array.isArray(d.suggestions) && d.suggestions.length) {
      return { items: d.suggestions, fromAi: true }
    }
  } catch {}
  return { items: local, fromAi: false }
}

/** 纸庭多米诺日记润色 */
export async function aiPolishDiary(events: string[]): Promise<string | null> {
  const cfg = getAiConfig()
  if (!cfg.enabled || !cfg.enhanceDiary || !events.length) return null
  if (cfg.mode === 'custom' && cfg.transport !== 'proxy') {
    const sys = '你是中文短章润色者。把折纸纸庭里的一串连锁事件润色为 1~2 句鲜活克制、有人味的小日记（80字内，不要括号解释）。只输出 JSON：{"prose":"..."}'
    const direct = await directChat(cfg, [{ role: 'system', content: sys }, { role: 'user', content: `事件序列：\n${events.slice(0, 10).join(' → ')}` }], 180, 9000)
    if (direct.ok) {
      const obj = extractJson(direct.content)
      if (obj && typeof obj.prose === 'string' && obj.prose.trim().length >= 6) return obj.prose.trim().slice(0, 120)
    }
  }
  try {
    const r = await fetch(`${apiBase()}/api/ai/diary`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ events: events.slice(0, 10), custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(7000),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok && d.ok && typeof d.prose === 'string') return d.prose
  } catch {}
  return null
}

/** 纸庭折物互动 / 示例回信演绎 */
export async function aiReact(params: { phrase: string; text?: string; scene?: string }): Promise<{ reply: string; bubble: string; action: string } | null> {
  const cfg = getAiConfig()
  if (!cfg.enabled) return null
  try {
    const r = await fetch(`${apiBase()}/api/ai/react`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ ...params, custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(7000),
    })
    const d = await r.json().catch(() => ({}))
    if (r.ok && d.ok && typeof d.reply === 'string') {
      return { reply: d.reply, bubble: d.bubble || '', action: d.action || 'none' }
    }
  } catch {}
  return null
}
