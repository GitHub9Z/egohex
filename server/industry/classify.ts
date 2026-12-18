import { getDb, mongoEnabled } from '@server/db/mongo'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { embedTexts, embeddingHash, embeddingSpec } from '@server/search/embedding'
import {
  INDUSTRIES,
  POST_INDUSTRY_MAX,
  POST_INDUSTRY_MIN_SIM,
  industryPath,
  inferIndustry,
  isIndustryId,
  pickIndustryHits,
  type IndustryNode,
  type RankedIndustry,
} from '@/data/industryTaxonomy'

export { pickIndustryHits, type RankedIndustry } from '@/data/industryTaxonomy'

export type IndustrySource = 'llm+vector' | 'vector' | 'keyword'

export type IndustryClassification = {
  id: string
  confidence: number
  source: IndustrySource
  reason: string
  /** 与行业描述向量的余弦相似度；关键词回退时没有 */
  similarity?: number
}

type LlmIndustryPayload = {
  industryId?: string
  confidence?: number
  reason?: string
}

type EmbeddingDoc = { industryId: string; hash: string; vector: number[]; model?: string; version?: string; dimension?: number; updatedAt: string }

const SYSTEM = `你是 EgoHex 的行业分类器。根据用户资料或文章内容，从给定行业列表中选择一个最具体、最贴近的行业。
判断职业资料时，优先看用户的岗位/职能，不要因为公司是旅游、金融或电商公司就把工程师归到该公司的行业；例如 Frontend Engineer / 前端开发优先归到 web-frontend，算法/后端/移动端同理。
只输出 JSON：{"industryId":"候选列表里的 id","confidence":0到1,"reason":"一句中文理由，引用资料中的具体事实"}
禁止编造候选列表之外的 id；不确定时选择语义最接近的行业，不要选择 other，除非确实无法归类。`

function industryText(node: IndustryNode): string {
  return [industryPath(node.id).join(' / '), node.keywords.join('、')].filter(Boolean).join(' · ').slice(0, 500)
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    dot += a[i]! * b[i]!
    na += a[i]! * a[i]!
    nb += b[i]! * b[i]!
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

async function loadIndustryVectors(): Promise<Map<string, number[]> | null> {
  if (!mongoEnabled()) return null
  const spec = embeddingSpec()
  if (!spec) return null
  const db = await getDb()
  const col = db.collection<EmbeddingDoc>('industry_embeddings')
  const entries = INDUSTRIES.map((node) => ({
    id: node.id,
    text: industryText(node),
    hash: embeddingHash(industryText(node)),
  }))
  const rows = await col.find({ industryId: { $in: entries.map((e) => e.id) } }).toArray()
  const byId = new Map<string, EmbeddingDoc>(rows.map((r) => [r.industryId, r]))
  const missing = entries.filter((e) => byId.get(e.id)?.hash !== e.hash)
  for (let offset = 0; offset < missing.length; offset += 10) {
    const batch = missing.slice(offset, offset + 10)
    const vectors = await embedTexts(batch.map((e) => e.text), {
      purpose: 'industry_embedding_warm',
      meta: { batchSize: batch.length, offset },
    })
    if (!vectors) continue
    const now = new Date().toISOString()
    await Promise.all(
      batch.map(async (entry, index) => {
        const vector = vectors[index]
        if (!vector) return
        byId.set(entry.id, { industryId: entry.id, hash: entry.hash, vector, dimension: vector.length, model: spec.model, version: spec.version, updatedAt: now })
        await col.updateOne(
          { industryId: entry.id },
          { $set: { industryId: entry.id, hash: entry.hash, vector, dimension: vector.length, model: spec.model, version: spec.version, updatedAt: now } },
          { upsert: true },
        )
      }),
    )
  }
  const out = new Map<string, number[]>()
  for (const entry of entries) {
    const row = byId.get(entry.id)
    if (
      row?.vector?.length &&
      row.model === spec.model &&
      row.version === spec.version &&
      row.dimension === row.vector.length
    ) {
      out.set(entry.id, row.vector)
    }
  }
  return out
}

const VECTOR_TTL_MS = 30 * 60_000
let vectorCache: { key: string; at: number; promise: Promise<Map<string, number[]> | null> } | null = null

/** 行业向量常驻内存供分类和搜索复用；补算不完整时不缓存，下次重试 */
export function industryVectors(): Promise<Map<string, number[]> | null> {
  const spec = embeddingSpec()
  if (!spec || !mongoEnabled()) return Promise.resolve(null)
  const key = `${spec.model}|${spec.version}`
  if (vectorCache?.key === key && Date.now() - vectorCache.at < VECTOR_TTL_MS) return vectorCache.promise
  const promise = loadIndustryVectors().then(
    (vectors) => {
      if (!vectors || vectors.size < INDUSTRIES.length) vectorCache = null
      return vectors
    },
    (error: unknown) => {
      vectorCache = null
      throw error
    },
  )
  vectorCache = { key, at: Date.now(), promise }
  return promise
}

function candidateText(): string {
  return INDUSTRIES.map((node) => `${node.id} | ${industryPath(node.id).join(' / ')} | ${node.keywords.join('、')}`).join('\n')
}

function clampConfidence(value: number): number {
  return Math.max(0.15, Math.min(0.97, Number.isFinite(value) ? value : 0.5))
}

function inputText(input: {
  displayName?: string
  bio?: string
  location?: string
  title?: string
}): string {
  return [input.displayName, input.bio, input.location, input.title].filter(Boolean).join(' \n').slice(0, 2000)
}

async function rankByVector(
  text: string,
  options?: { purpose?: string; meta?: Record<string, string | number | boolean | null> },
): Promise<RankedIndustry[]> {
  if (!text.trim()) return []
  try {
    const [queryVec] = (await embedTexts([text], {
      purpose: options?.purpose ?? 'industry_vector_query',
      meta: options?.meta,
    })) ?? []
    const vectors = await industryVectors()
    if (!queryVec || !vectors) return []
    return [...vectors.entries()]
      .map(([id, vec]) => ({ id, similarity: cosine(queryVec, vec) }))
      .sort((a, b) => b.similarity - a.similarity)
  } catch {
    return []
  }
}

/**
 * 发帖用：只靠向量相似度判行业，可返回多个；向量不可用时回退关键词单行业。
 * 不调大模型，省掉候选行业长 prompt。
 */
export async function classifyIndustries(
  input: {
    displayName?: string
    bio?: string
    location?: string
    title?: string
    role?: string
    scene?: string
    tags?: string[]
  },
  options?: { max?: number; purpose?: string; meta?: Record<string, string | number | boolean | null> },
): Promise<IndustryClassification[]> {
  const text = inputText(input)
  const keywordBio = [input.displayName, input.bio, input.location].filter(Boolean).join(' ')
  const keyword = inferIndustry({ bio: keywordBio, role: input.role, scene: input.scene, tags: input.tags })
  if (!text.trim()) {
    return keyword.id === 'other'
      ? []
      : [{ id: keyword.id, confidence: keyword.confidence, source: 'keyword', reason: '资料内容不足' }]
  }

  const ranked = await rankByVector(text, {
    purpose: options?.purpose ?? 'post_industry_vector',
    meta: options?.meta,
  })
  const hits = pickIndustryHits(ranked, { max: options?.max ?? POST_INDUSTRY_MAX })
  if (hits.length) {
    return hits.map((hit) => ({
      id: hit.id,
      confidence: clampConfidence(0.45 + 0.55 * hit.similarity),
      source: 'vector' as const,
      reason: '正文与行业描述语义接近',
      similarity: hit.similarity,
    }))
  }
  if (keyword.id === 'other') return []
  return [{ id: keyword.id, confidence: keyword.confidence, source: 'keyword', reason: '语义判断不可用，使用关键词回退' }]
}

/** 名片等场景：LLM 给候选，向量校验；发帖请用 classifyIndustries */
export async function classifyIndustry(
  input: {
    displayName?: string
    bio?: string
    location?: string
    title?: string
    /** 兼容旧测试 / 调用方 */
    role?: string
    scene?: string
    tags?: string[]
  },
  options?: { skipLlm?: boolean; purpose?: string; meta?: Record<string, string | number | boolean | null> },
): Promise<IndustryClassification> {
  const text = inputText(input)
  const keywordBio = [input.displayName, input.bio, input.location].filter(Boolean).join(' ')
  const keyword = inferIndustry({ bio: keywordBio, role: input.role, scene: input.scene, tags: input.tags })
  if (!text.trim()) return { id: keyword.id, confidence: keyword.confidence, source: 'keyword', reason: '资料内容不足' }

  if (options?.skipLlm) {
    const [hit] = await classifyIndustries(input, { max: 1 })
    return hit ?? { id: keyword.id, confidence: keyword.confidence, source: 'keyword', reason: '语义判断不可用，使用关键词回退' }
  }

  let llm: LlmIndustryPayload | null = null
  try {
    llm = await chatJsonCompletion<LlmIndustryPayload>(
      SYSTEM,
      `资料：\n${text}\n\n候选行业：\n${candidateText()}`,
      {
        temperature: 0.1,
        maxTokens: 500,
        purpose: options?.purpose ?? 'industry_classify',
        meta: options?.meta,
      },
    )
  } catch {
    llm = null
  }

  const ranked = await rankByVector(text, {
    purpose: 'profile_industry_vector',
    meta: options?.meta,
  })
  const vectorTop = ranked[0]
  const llmId = isIndustryId(llm?.industryId) ? llm!.industryId! : null
  const chosen = llmId ?? (vectorTop && vectorTop.similarity >= POST_INDUSTRY_MIN_SIM ? vectorTop.id : null)
  if (!chosen) {
    return { id: keyword.id, confidence: keyword.confidence, source: 'keyword', reason: '语义判断不可用，使用关键词回退' }
  }

  const chosenSim = ranked.find((row) => row.id === chosen)?.similarity
  const llmConfidence = clampConfidence(Number(llm?.confidence ?? 0.7))
  const confidence = chosenSim == null
    ? llmConfidence
    : clampConfidence(llmConfidence * (0.62 + 0.38 * Math.max(0, chosenSim)))
  const source: IndustrySource = llmId ? 'llm+vector' : 'vector'
  const reason = String(llm?.reason ?? (vectorTop ? '行业描述与资料语义接近' : '')).trim().slice(0, 160) || '行业描述与资料语义接近'
  return { id: chosen, confidence, source, reason, ...(chosenSim != null ? { similarity: chosenSim } : {}) }
}