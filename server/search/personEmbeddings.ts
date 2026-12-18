import { getDb, mongoEnabled } from '@server/db/mongo'
import type { Person } from '@/types/person'
import { embedTexts, embeddingHash, embeddingSpec } from './embedding'
import { upsertPersonVector } from './ossVectors'

/** 找人正向检索与资料反匹共用同一相似度门槛 */
export const PERSON_VECTOR_MIN_SIM = 0.45

type Row = {
  userId: string
  hash: string
  vector: number[]
  model?: string
  version?: string
  dimension?: number
  updatedAt: string
}

/** 名片嵌入文案：正向检索与反匹找人帖统一口径 */
export function personEmbedText(input: {
  name?: string
  displayName?: string
  bio?: string
  location?: string
  province?: string
  country?: string
}): string {
  return [
    input.displayName ?? input.name,
    input.bio,
    input.location,
    input.province,
    input.country,
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 1200)
}

function personText(p: Person): string {
  return personEmbedText(p)
}

function cosine(a: number[], b: number[]): number {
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

async function col() {
  const db = await getDb()
  return db.collection<Row>('person_embeddings')
}

/** 按名片内容缓存向量；内容变化（hash 变化）才重新算 */
async function ensureVectors(people: Person[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>()
  if (!mongoEnabled() || !people.length) return out
  const spec = embeddingSpec()
  if (!spec) return out
  const c = await col()
  const entries = people.map((p) => ({ id: p.id, text: personText(p), hash: embeddingHash(personText(p)) }))
  const rows = await c.find({ userId: { $in: entries.map((e) => e.id) } }).toArray()
  const byId = new Map(rows.map((r) => [r.userId, r]))
  const missing: typeof entries = []
  for (const e of entries) {
    const row = byId.get(e.id)
    if (
      row &&
      row.hash === e.hash &&
      row.model === spec.model &&
      row.version === spec.version &&
      row.dimension === row.vector.length
    ) {
      out.set(e.id, row.vector)
    }
    else missing.push(e)
  }
  for (let i = 0; i < missing.length; i += 10) {
    const batch = missing.slice(i, i + 10)
    const vectors = await embedTexts(batch.map((b) => b.text), {
      purpose: 'person_embedding_warm',
      meta: { batchSize: batch.length },
    })
    if (!vectors) break
    const now = new Date().toISOString()
    for (let j = 0; j < batch.length; j++) {
      const v = vectors[j]
      if (!v) continue
      out.set(batch[j]!.id, v)
      void c.updateOne(
        { userId: batch[j]!.id },
        { $set: { userId: batch[j]!.id, hash: batch[j]!.hash, vector: v, dimension: v.length, model: spec.model, version: spec.version, updatedAt: now } },
        { upsert: true },
      )
      void upsertPersonVector(batch[j]!.id, v, { name: '' }).catch(() => {})
    }
  }
  return out
}

/** 账号停用/删除时清理画像向量 */
export async function deletePersonEmbedding(userId: string): Promise<void> {
  if (!mongoEnabled()) return
  await (await col()).deleteOne({ userId }).catch(() => {})
}

export type SemanticHit = { id: string; similarity: number }

/** 查询向量 vs 名片向量，返回相似度降序命中 */
export async function semanticMatches(people: Person[], query: string): Promise<SemanticHit[]> {
  if (!people.length) return []
  const [queryVec] = (await embedTexts([query], { purpose: 'person_vector_search' })) ?? []
  if (!queryVec) return []
  const vectors = await ensureVectors(people)
  const hits: SemanticHit[] = []
  for (const p of people) {
    const v = vectors.get(p.id)
    if (!v) continue
    hits.push({ id: p.id, similarity: cosine(queryVec, v) })
  }
  return hits.sort((a, b) => b.similarity - a.similarity)
}
