import { getDb, mongoEnabled } from '@server/db/mongo'
import { notify } from '@server/social/notifications'
import { getUserCard } from '@server/profile/cardRepository'
import { embedTexts, embeddingHash, embeddingSpec } from './embedding'
import { ossVectorsReadEnabled, queryPostVectors, removePostVector, upsertPostVector } from './ossVectors'
import { PERSON_VECTOR_MIN_SIM, personEmbedText } from './personEmbeddings'
import type { PostDoc } from '@/types/post'

type PostEmbeddingRow = {
  postId: string
  hash: string
  vector: number[]
  kind?: string
  model?: string
  version?: string
  dimension?: number
  updatedAt: string
}
type MatchRow = { postId: string; userId: string; createdAt: string }

function postText(post: Pick<PostDoc, 'title' | 'body' | 'tags' | 'kind'>): string {
  return [
    post.kind === 'find_people' ? '找人帖' : '',
    post.title ?? '',
    post.body,
    ...(post.tags ?? []).map((t) => t.tag),
  ].filter(Boolean).join(' · ').slice(0, 1600)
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
  return db.collection<PostEmbeddingRow>('post_embeddings')
}

/** 发布/修改帖子后异步刷新向量，不阻塞发布 */
export function schedulePostEmbedding(post: PostDoc): void {
  if (!mongoEnabled()) return
  if (post.visibility !== 'public' || post.deletedAt) {
    void deletePostEmbedding(post.id).catch(() => {})
    return
  }
  void refreshPostEmbedding(post).catch(() => {})
}

export async function refreshPostEmbedding(post: PostDoc): Promise<void> {
  if (!mongoEnabled() || post.visibility !== 'public' || post.deletedAt) return
  const text = postText(post)
  if (!text.trim()) return
  const spec = embeddingSpec()
  if (!spec) return
  const hash = embeddingHash(text)
  const c = await col()
  const old = await c.findOne({ postId: post.id })
  if (old?.hash === hash && old.model === spec.model && old.version === spec.version && old.dimension === old.vector.length) return
  const [vector] = (await embedTexts([text], {
    purpose: 'post_embedding',
    meta: { postId: post.id, userId: post.authorId, kind: post.kind ?? 'blog' },
  })) ?? []
  if (!vector) return
  if (!await (await getDb()).collection('posts').findOne(
    { id: post.id, visibility: 'public', deletedAt: { $exists: false }, body: post.body }, { projection: { _id: 1 } },
  )) return
  await c.updateOne(
    { postId: post.id },
    {
      $set: {
        postId: post.id,
        hash,
        vector,
        dimension: vector.length,
        model: spec.model,
        version: spec.version,
        kind: post.kind ?? 'blog',
        updatedAt: new Date().toISOString(),
      },
    },
    { upsert: true },
  )
  void upsertPostVector(post.id, vector, { postId: post.id, authorId: post.authorId, visibility: post.visibility, kind: post.kind ?? 'blog', industryId: post.industryIds?.[0] ?? '', title: (post.title ?? '').slice(0, 200), createdAt: Date.parse(post.createdAt) || 0 }).catch(() => {})
}

/** 删除帖子时同步移除向量，避免孤儿向量进入召回 */
export async function deletePostEmbedding(postId: string): Promise<void> {
  if (!mongoEnabled()) return
  await Promise.all([(await col()).deleteOne({ postId }), removePostVector(postId)])
}

async function ensureVectors(posts: Pick<PostDoc, 'id' | 'authorId' | 'title' | 'body' | 'tags' | 'kind' | 'visibility' | 'industryIds' | 'createdAt'>[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>()
  posts = posts.filter(p => p.visibility === 'public')
  if (!mongoEnabled() || !posts.length) return out
  const spec = embeddingSpec()
  if (!spec) return out
  const c = await col()
  const entries = posts.map((p) => ({ id: p.id, text: postText(p), hash: embeddingHash(postText(p)), meta: { postId: p.id, authorId: p.authorId, visibility: p.visibility, kind: p.kind ?? 'blog', industryId: p.industryIds?.[0] ?? '', title: (p.title ?? '').slice(0, 200), createdAt: Date.parse(p.createdAt) || 0 } }))
  const rows = await c.find({ postId: { $in: entries.map((e) => e.id) } }).toArray()
  const byId = new Map(rows.map((r) => [r.postId, r]))
  const missing: typeof entries = []
  for (const e of entries) {
    const row = byId.get(e.id)
    if (
      row?.hash === e.hash &&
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
      purpose: 'post_embedding_backfill',
      meta: { batchSize: batch.length },
    })
    if (!vectors) break
    for (let j = 0; j < batch.length; j++) {
      const v = vectors[j]
      if (!v) continue
      out.set(batch[j]!.id, v)
      await c.updateOne(
        { postId: batch[j]!.id },
        {
          $set: {
            postId: batch[j]!.id,
            hash: batch[j]!.hash,
            vector: v,
            dimension: v.length,
            model: spec.model,
            version: spec.version,
            kind: 'blog',
            updatedAt: new Date().toISOString(),
          },
        },
        { upsert: true },
      )
    }
  }
  return out
}

export type PostVectorHit = { postId: string; similarity: number }

/** 当前公开帖子的语义召回；无 Embedding 配置时返回空 */
export async function searchPostVectors(query: string, limit = 12, recentOnly = false): Promise<PostVectorHit[]> {
  if (!mongoEnabled()) return []
  const [q] = (await embedTexts([query], { purpose: 'post_vector_search' })) ?? []
  if (!q) return []
  if (ossVectorsReadEnabled()) {
    const ossHits = await queryPostVectors(q, limit, { visibility: 'public' }).catch(() => [])
    if (ossHits.length) {
      const current = await (await getDb()).collection<PostDoc>('posts').distinct('id', {
        id: { $in: ossHits.map(h => h.id) }, visibility: 'public', deletedAt: { $exists: false },
      })
      return ossHits.filter(hit => current.includes(hit.id) && hit.similarity >= 0.36)
        .map(hit => ({ postId: hit.id, similarity: hit.similarity }))
    }
  }
  const db = await getDb()
  const posts = await db
    .collection<PostDoc>('posts')
    .find({ deletedAt: { $exists: false }, visibility: 'public' }, recentOnly ? { projection: { id: 1 } } : {})
    .sort({ createdAt: -1 })
    .limit(recentOnly ? 200 : 0)
    .toArray()
  // 发帖查重只用现成索引，不能在用户请求里触发全站补向量。
  const spec = embeddingSpec()
  if (!spec) return []
  const vectors = recentOnly ? new Map((await (await col()).find({
    postId: { $in: posts.map(p => p.id) }, model: spec.model, version: spec.version, dimension: q.length,
  }).toArray()).map(row => [row.postId, row.vector])) : await ensureVectors(posts)
  return posts
    .map((p) => ({ postId: p.id, similarity: vectors.has(p.id) ? cosine(q, vectors.get(p.id)!) : 0 }))
    .filter((h) => h.similarity >= 0.36)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit)
}

/** 资料变更时，把用户画像和所有公开找人帖做语义匹配，命中后通知发帖人 */
export async function matchProfileToFindPosts(userId: string): Promise<void> {
  if (!mongoEnabled()) return
  const card = await getUserCard(userId)
  if (!card) return
  const profileText = personEmbedText({
    displayName: card.displayName,
    bio: card.bio,
    location: card.location,
    province: card.province,
    country: card.country,
  })
  if (profileText.length < 12) return
  const [profileVec] = (await embedTexts([profileText], {
    purpose: 'find_people_profile_embed',
    meta: { userId },
  })) ?? []
  if (!profileVec) return
  const db = await getDb()
  const posts = await db.collection<PostDoc>('posts').find({ kind: 'find_people', visibility: 'public', deletedAt: { $exists: false } }).toArray()
  const vectors = await ensureVectors(posts)
  for (const post of posts) {
    if (post.authorId === userId) continue
    const v = vectors.get(post.id)
    if (!v || cosine(profileVec, v) < PERSON_VECTOR_MIN_SIM) continue
    try {
      await db.collection<MatchRow>('find_match_events').insertOne({ postId: post.id, userId, createdAt: new Date().toISOString() })
    } catch (e) {
      if ((e as { code?: number }).code === 11000) continue
      throw e
    }
    await db.collection<PostDoc>('posts').updateOne(
      { id: post.id },
      {
        $addToSet: { findMatchIds: userId },
        $set: { findMatchesAt: new Date().toISOString() },
      },
    )
    await notify({
      userId: post.authorId,
      type: 'find_match',
      actorId: userId,
      text: `有人符合你的找人帖：${post.title || post.body.slice(0, 40)}`,
      link: `/p/${post.id}`,
    })
  }
}
