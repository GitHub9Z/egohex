import type { FindIntent } from '@/lib/findIntent'

export type LlmFindIntentPayload = {
  maxDegree?: number
  keywords?: string[]
  tags?: string[]
  cities?: string[]
  occupations?: string[]
  summary?: string
}

function uniq(items: string[]) {
  return [...new Set(items.map((s) => s.trim()).filter(Boolean))]
}

function clampDegree(n: unknown): 1 | 2 | 3 | null {
  if (n === 1 || n === 2 || n === 3) return n
  return null
}

/** 合并离线规则与 LLM 意图，LLM 优先摘要与检索词 */
export function mergeFindIntent(local: FindIntent, llm: LlmFindIntentPayload): FindIntent {
  const maxDegree = clampDegree(llm.maxDegree) ?? local.maxDegree
  return {
    ...local,
    maxDegree,
    keywords: uniq([...local.keywords, ...(llm.keywords ?? [])]),
    tags: uniq([...local.tags, ...(llm.tags ?? [])]),
    cities: uniq([...local.cities, ...(llm.cities ?? [])]),
    occupations: uniq([...local.occupations, ...(llm.occupations ?? [])]),
    summary: llm.summary?.trim() || local.summary,
  }
}