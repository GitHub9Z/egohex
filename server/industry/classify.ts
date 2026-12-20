import { getDb, mongoEnabled } from '@server/db/mongo'
import { embedTexts, embeddingHash, embeddingSpec } from '@server/search/embedding'
import {
  INDUSTRIES,
  POST_INDUSTRY_MAX,
  industryPath,
  pickIndustryHits,
  type IndustryNode,
  type RankedIndustry,
} from '@/data/industryTaxonomy'

export { pickIndustryHits, type RankedIndustry } from '@/data/industryTaxonomy'

export type IndustrySource = 'vector'

export type IndustryClassification = {
  id: string
  confidence: number
  source: IndustrySource
  reason: string
  /** 与行业描述向量的余弦相似度 */
  similarity?: number
}

type EmbeddingDoc = { industryId: string; hash: string; vector: number[]; model?: string; version?: string; dimension?: number; updatedAt: string }

function validVector(v: number[] | undefined): v is number[] {
  return Array.isArray(v) && v.length > 0 && v.every(Number.isFinite) && v.some(n => n !== 0)
}

function industryText(node: IndustryNode): string {
  return [industryPath(node.id).join(' / '), node.keywords.join('、')].filter(Boolean).join(' · ').slice(0, 500)
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0
  let na = 0
  let nb = 0
  if (a.length !== b.length) return 0
  const n = a.length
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
  const missing = entries.filter(e => {
    const row = byId.get(e.id)
    return row?.hash !== e.hash || row.model !== spec.model || row.version !== spec.version ||
      !validVector(row.vector) || row.dimension !== row.vector.length
  })
  for (let offset = 0; offset < missing.length; offset += 10) {
    const batch = missing.slice(offset, offset + 10)
    const vectors = await embedTexts(batch.map((e) => e.text), {
      purpose: 'industry_embedding_warm',
      meta: { batchSize: batch.length, offset },
    })
    if (!vectors || vectors.length !== batch.length) return null
    const now = new Date().toISOString()
    await Promise.all(
      batch.map(async (entry, index) => {
        const vector = vectors[index]
        if (!validVector(vector)) return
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
      row && validVector(row.vector) && row.hash === entry.hash &&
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

function clampConfidence(value: number): number {
  return Math.max(0.15, Math.min(0.97, Number.isFinite(value) ? value : 0.5))
}

function inputText(input: {
  displayName?: string
  bio?: string
  location?: string
  title?: string
  role?: string
  scene?: string
  tags?: string[]
}): string {
  return [
    input.displayName,
    input.role,
    input.title,
    input.bio,
    input.location,
    input.scene,
    ...(input.tags ?? []),
  ]
    .filter(Boolean)
    .join(' \n')
    .slice(0, 2000)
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
    if (!validVector(queryVec) || !vectors || vectors.size !== INDUSTRIES.length ||
        [...vectors.values()].some(v => v.length !== queryVec.length)) throw new Error('industry vectors unavailable')
    return [...vectors.entries()]
      .map(([id, vec]) => ({ id, similarity: cosine(queryVec, vec) }))
      .sort((a, b) => b.similarity - a.similarity)
  } catch {
    throw new Error('industry vectors unavailable')
  }
}

/**
 * 短文本和名片使用单段分类，博客分段归类见 matching.ts。两者复用行业库和 pickIndustryHits。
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
  if (!text.trim()) return []

  const ranked = await rankByVector(text, {
    purpose: options?.purpose ?? 'post_industry_vector',
    meta: options?.meta,
  })
  const hits = pickIndustryHits(ranked, { max: options?.max ?? POST_INDUSTRY_MAX })
  return hits.map((hit) => ({
    id: hit.id,
    confidence: clampConfidence(0.45 + 0.55 * hit.similarity),
    source: 'vector' as const,
    reason: '正文与行业描述语义接近',
    similarity: hit.similarity,
  }))
}

/** 名片等单行业场景：同向量路径，取最高分一条 */
export async function classifyIndustry(
  input: {
    displayName?: string
    bio?: string
    location?: string
    title?: string
    role?: string
    scene?: string
    tags?: string[]
  },
  options?: { purpose?: string; meta?: Record<string, string | number | boolean | null> },
): Promise<IndustryClassification> {
  const [hit] = await classifyIndustries(input, {
    max: 1,
    purpose: options?.purpose ?? 'profile_industry_vector',
    meta: options?.meta,
  })
  return (
    hit ?? {
      id: 'other',
      confidence: 0.2,
      source: 'vector',
      reason: '未匹配到细分行业',
    }
  )
}
