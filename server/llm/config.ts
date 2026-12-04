/** OpenAI 兼容接口；密钥仅来自环境变量（见 .env.example） */
const DEFAULT_LLM_API_KEY = ''
const DEFAULT_LLM_BASE_URL = 'https://api.deepseek.com/v1'
const DEFAULT_LLM_MODEL = 'deepseek-chat'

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