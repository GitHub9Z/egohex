import { createHash } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { notify } from '@server/social/notifications'
import { getUserCard } from '@server/profile/cardRepository'
import { embedTexts } from './embedding'
import type { PostDoc } from '@/types/post'

type PostEmbeddingRow = { postId: string; hash: string; vector: number[]; kind?: string; updatedAt: string }
type MatchRow = { postId: string; userId: string; createdAt: string }

function postText(post: Pick<PostDoc, 'title' | 'body' | 'tags' | 'kind'>): string {
  return [
    post.kind === 'find_people' ? '找人帖' : '',
    post.title ?? '',
    post.body,
    ...(post.tags ?? []).map((t) => t.tag),
  ].filter(Boolean).join(' · ').slice(0, 1600)
}

function hashText(text: string): string {
  return createHash('sha1').update(text).digest('hex').slice(0, 16)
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
  void refreshPostEmbedding(post).catch(() => {})
}

export async function refreshPostEmbedding(post: PostDoc): Promise<void> {
  if (!mongoEnabled()) return
  const text = postText(post)
  if (!text.trim()) return
  const hash = hashText(text)
  const c = await col()
  const old = await c.findOne({ postId: post.id })
  if (old?.hash === hash) return
  const [vector] = (await embedTexts([text])) ?? []
  if (!vector) return
  await c.updateOne(
    { postId: post.id },
    { $set: { postId: post.id, hash, vector, kind: post.kind ?? 'blog', updatedAt: new Date().toISOString() } },
    { upsert: true },
  )
}

async function ensureVectors(posts: Pick<PostDoc, 'id' | 'title' | 'body' | 'tags' | 'kind'>[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>()
  if (!mongoEnabled() || !posts.length) return out
  const c = await col()
  const entries = posts.map((p) => ({ id: p.id, text: postText(p), hash: hashText(postText(p)) }))
  const rows = await c.find({ postId: { $in: entries.map((e) => e.id) } }).toArray()
  const byId = new Map(rows.map((r) => [r.postId, r]))
  const missing: typeof entries = []
  for (const e of entries) {
    const row = byId.get(e.id)
    if (row?.hash === e.hash) out.set(e.id, row.vector)
    else missing.push(e)
  }
  for (let i = 0; i < missing.length; i += 10) {
    const batch = missing.slice(i, i + 10)
    const vectors = await embedTexts(batch.map((b) => b.text))
    if (!vectors) break
    for (let j = 0; j < batch.length; j++) {
      const v = vectors[j]
      if (!v) continue
      out.set(batch[j]!.id, v)
      await c.updateOne(
        { postId: batch[j]!.id },
        { $set: { postId: batch[j]!.id, hash: batch[j]!.hash, vector: v, kind: 'blog', updatedAt: new Date().toISOString() } },
        { upsert: true },
      )
    }
  }
  return out
}

export type PostVectorHit = { postId: string; similarity: number }

/** 当前公开帖子的语义召回；无 Embedding 配置时返回空 */
export async function searchPostVectors(query: string, limit = 12): Promise<PostVectorHit[]> {
  if (!mongoEnabled()) return []
  const [q] = (await embedTexts([query])) ?? []
  if (!q) return []
  const db = await getDb()
  const posts = await db
    .collection<PostDoc>('posts')
    .find({ deletedAt: { $exists: false }, visibility: 'public' })
    .sort({ createdAt: -1 })
    .limit(300)
    .toArray()
  const vectors = await ensureVectors(posts)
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
  const profileText = [card.displayName, card.role, card.bio, ...Object.values(card.tagGroups ?? {}).flat()].filter(Boolean).join(' · ').slice(0, 1200)
  if (profileText.length < 12) return
  const [profileVec] = (await embedTexts([profileText])) ?? []
  if (!profileVec) return
  const db = await getDb()
  const posts = await db.collection<PostDoc>('posts').find({ kind: 'find_people', visibility: 'public', deletedAt: { $exists: false } }).limit(200).toArray()
  const vectors = await ensureVectors(posts)
  for (const post of posts) {
    if (post.authorId === userId) continue
    const v = vectors.get(post.id)
    if (!v || cosine(profileVec, v) < 0.55) continue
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
