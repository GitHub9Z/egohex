import { getDb } from '@server/db/mongo'
import type { UserCardDoc } from '@server/profile/cardRepository'
import type { PostDoc } from '@/types/post'

type LikeDoc = { postId: string; userId: string; createdAt: string }

type EndorseDoc = { postId: string; userId: string; createdAt: string }

export type CommentLikeDoc = { commentId: string; userId: string; createdAt: string }

export type PostViewDoc = { postId: string; userId: string | null; viewerKey: string; createdAt: string }

export type CommentDoc = {
  id: string
  postId: string
  authorId: string
  parentId?: string
  body: string
  createdAt: string
  deletedAt?: string
  likeCount?: number
}

export async function collections() {
  const db = await getDb()
  return {
    posts: db.collection<PostDoc>('posts'),
    likes: db.collection<LikeDoc>('post_likes'),
    endorsements: db.collection<EndorseDoc>('post_endorsements'),
    comments: db.collection<CommentDoc>('post_comments'),
    cards: db.collection<UserCardDoc>('user_cards'),
  }
}

export const isDup = (e: unknown) => (e as { code?: number }).code === 11000
