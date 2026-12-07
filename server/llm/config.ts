/** OpenAI 兼容接口；密钥仅来自环境变量（见 .env.example） */
const DEFAULT_LLM_API_KEY = ''
const DEFAULT_LLM_BASE_URL = 'https://api.deepseek.com/v1'
/** deepseek-chat / deepseek-reasoner 旧名已于 2026-07 停用，统一用 deepseek-flash */
const DEFAULT_LLM_MODEL = 'deepseek-flash'

export type LlmConfig = {
  apiKey: string
  base: string
  model: string
}

export function resolveLlmConfig(): LlmConfig {
  const apiKey = (
    process.env.DM_LLM_API_KEY ||
    process.env.PROFILE_LLM_API_KEY ||
    process.env.OPENAI_API_KEY ||
    DEFAULT_LLM_API_KEY
  ).trim()
  const base = (
    process.env.DM_LLM_BASE_URL ||
    process.env.PROFILE_LLM_BASE_URL ||
    process.env.OPENAI_BASE_URL ||
    DEFAULT_LLM_BASE_URL
  ).replace(/\/$/, '')
  const model =
    process.env.DM_LLM_MODEL || process.env.PROFILE_LLM_MODEL || process.env.OPENAI_MODEL || DEFAULT_LLM_MODEL
  return { apiKey, base, model }
}

export type NewsProvider = 'deepseek' | 'mock' | 'off'

export type NewsConfig = {
  provider: NewsProvider
  apiKey: string
  /** 不带 /v1 的根地址，便于拼 /v1/tools/search */
  root: string
}

/**
 * 日报的新闻来源。默认只在「有 key 且指向 DeepSeek」时开启：
 * 搜索是 DeepSeek 自研引擎的接口，其他 OpenAI 兼容服务没有这个端点。
 */
export function resolveNewsConfig(): NewsConfig {
  const raw = (process.env.NEWS_PROVIDER || '').trim().toLowerCase()
  const { apiKey, base } = resolveLlmConfig()
  const root = base.replace(/\/v1$/, '')
  const isDeepSeek = /(^|\.)deepseek\.com$/i.test(safeHost(root))

  if (raw === 'mock') return { provider: 'mock', apiKey, root }
  if (raw === 'off') return { provider: 'off', apiKey, root }
  if (raw === 'deepseek') return { provider: apiKey && isDeepSeek ? 'deepseek' : 'off', apiKey, root }
  return { provider: apiKey && isDeepSeek ? 'deepseek' : 'off', apiKey, root }
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
