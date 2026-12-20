import { MongoClient, type Db } from 'mongodb'
import { getDb, mongoEnabled } from '@server/db/mongo'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { industryNode } from '@/data/industryTaxonomy'
import type { ClientPost, PostDoc } from '@/types/post'
import PetPreview from './PetPreview'

export const dynamic = 'force-dynamic'

const viewer = { isAuthor: false, liked: false, endorsed: false, canEndorse: false, canContact: false }

// Limit the preview to public notes. No post views, feed backfills or user data writes.
async function readExamples(db: Db): Promise<ClientPost[]> {
  const rows = await db.collection<PostDoc>('posts').find({
    visibility: 'public', type: 'note', deletedAt: { $exists: false },
    kind: { $nin: ['game', 'find_people'] }, repostOf: { $exists: false },
    body: { $type: 'string', $regex: /[\s\S]{30}/ },
  }, { projection: {
    _id: 0, id: 1, authorId: 1, body: 1, format: 1, createdAt: 1, updatedAt: 1,
    images: 1, likeCount: 1, commentCount: 1, industryIds: 1, linkCards: 1,
  } }).sort({ createdAt: -1 }).limit(6).toArray()
  if (!rows.length) return []
  const cards = await db.collection<UserCardDoc>('user_cards').find(
    { userId: { $in: rows.map(row => row.authorId) } },
    { projection: { userId: 1, displayName: 1, image: 1, bio: 1, industryId: 1 } },
  ).toArray()
  const authors = new Map(cards.map(card => [card.userId, card]))
  return rows.flatMap((row): ClientPost[] => {
    const card = authors.get(row.authorId)
    if (!card) return []
    return [{
      id: row.id, authorId: row.authorId, type: 'note', kind: 'blog', visibility: 'public',
      author: {
        id: row.authorId, name: card.displayName, image: card.image, bio: card.bio,
        industryName: industryNode(card.industryId ?? 'other')?.name,
      },
      body: row.body, format: row.format, images: row.images ?? [], tags: [],
      likeCount: row.likeCount ?? 0, commentCount: row.commentCount ?? 0, industryIds: row.industryIds,
      linkCards: row.linkCards, createdAt: row.createdAt, updatedAt: row.updatedAt, viewer,
    }]
  })
}

async function previewPosts() {
  // A standalone local preview can read an existing database without enabling
  // account services, migrations or background tasks for the application.
  const uri = process.env.PET_PREVIEW_MONGODB_URI
  if (!uri) return mongoEnabled() ? readExamples(await getDb()) : []
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 2500 })
  try {
    return await readExamples(client.db())
  } finally {
    await client.close()
  }
}

export default async function PetPreviewPage() {
  const posts = await previewPosts().catch(() => [])
  return <PetPreview posts={posts} />
}
