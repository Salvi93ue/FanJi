// 凡几 v5 · 外部 AI 增强客户端（灵思）
// 原则：未开启或任何异常/超时均 100% 静默回退到本地确定性纸性引擎，绝不阻塞使用。
import { compose, suggestFromNote } from './engine/compose'
import type { Concept } from './engine/types'
import { apiBase } from './sync'
import { getAuthToken } from './store'

export interface AiConfig {
  enabled: boolean
  mode: 'server' | 'custom'
  baseUrl: string
  apiKey: string
  model: string
  enhanceConcept: boolean
  enhanceDiary: boolean
}

const CFG_KEY = 'fanji.ai.cfg'
const CONCEPT_CACHE_KEY = 'fanji.ai.concepts'

const DEFAULT_CFG: AiConfig = {
  enabled: false,
  mode: 'server',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  enhanceConcept: true,
  enhanceDiary: true,
}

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

export async function fetchAiStatus(): Promise<{ serverConfigured: boolean; defaultModel: string }> {
  try {
    const r = await fetch(`${apiBase()}/api/ai/status`, { cache: 'no-store', signal: AbortSignal.timeout(3500) })
    if (!r.ok) return { serverConfigured: false, defaultModel: '' }
    return await r.json()
  } catch {
    return { serverConfigured: false, defaultModel: '' }
  }
}

export async function testAiConnection(cfg: AiConfig = getAiConfig()): Promise<{ ok: boolean; latencyMs?: number; model?: string; error?: string }> {
  try {
    const r = await fetch(`${apiBase()}/api/ai/test`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(8000),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok || !d.ok) return { ok: false, error: d.error || `请求失败（${r.status}）` }
    return { ok: true, latencyMs: d.latencyMs, model: d.model }
  } catch {
    return { ok: false, error: '连接超时或信使服务未响应' }
  }
}

/**
 * 智能造物：本地词典命中直接秒出；若为生僻词且开启了灵思，调用外部 AI 推理合规属性并缓存，失败无缝回退本地。
 */
export async function aiCompose(word: string): Promise<{ concept: Concept; fromAi: boolean; fallback?: boolean }> {
  const local = compose(word)
  const cfg = getAiConfig()
  const isUnknown = !!local.origin && local.origin.includes('神秘纸团')
  if (!cfg.enabled || !cfg.enhanceConcept || !isUnknown) {
    return { concept: local, fromAi: false }
  }
  const w = word.trim()
  const cached = loadConceptCache()[w]
  if (cached) return { concept: { ...cached, tags: [...cached.tags], eats: [...cached.eats], emits: [...cached.emits], look: { ...cached.look } }, fromAi: true }

  try {
    const r = await fetch(`${apiBase()}/api/ai/concept`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ word: w, custom: customPayload(cfg) }),
      signal: AbortSignal.timeout(7000),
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
