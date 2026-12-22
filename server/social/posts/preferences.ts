import type { Filter } from 'mongodb'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { industrySubtreeIds, isIndustryId } from '@/data/industryTaxonomy'
import type { PostDoc } from '@/types/post'
import { collections } from './store'

type Preferences = { _id: string; industries?: string[]; hiddenPosts?: string[] }
async function preferences() {
  return (await getDb()).collection<Preferences>('feed_preferences')
}

export async function readPreferences(userId: string) {
  const row = await (await preferences()).findOne({ _id: userId })
  return { industries: row?.industries ?? [], hiddenPosts: row?.hiddenPosts ?? [] }
}

// Exclude matches before applying the chronological cursor and limit. The
// public tags include both the article's predictions and linked event tags.
export async function discoverFilter(userId: string): Promise<Filter<PostDoc> | null> {
  const { industries, hiddenPosts } = await readPreferences(userId)
  const ids = [...new Set(industries.flatMap(industrySubtreeIds))]
  if (!ids.length && !hiddenPosts.length) return null
  return {
    $or: [
      { authorId: userId },
      { kind: 'find_people' },
      {
        ...(ids.length ? { industryIds: { $nin: ids }, eventIndustryIds: { $nin: ids } } : {}),
        ...(hiddenPosts.length ? { id: { $nin: hiddenPosts } } : {}),
      },
    ],
  }
}

export async function changePreferences(
  userId: string,
  input: {
    postId?: unknown
    industries?: unknown
    restore?: unknown
  },
) {
  const { postId, industries, restore } = input
  if (
    typeof restore !== 'boolean' ||
    !Array.isArray(industries) ||
    industries.some(
      (id) =>
        typeof id !== 'string' ||
        !id ||
        id.length > 100 ||
        (!restore && (!isIndustryId(id) || id === 'other')),
    )
  )
    fail(400, '请选择有效行业')
  const ids = [...new Set<string>(industries)]
  const col = await preferences()
  if (!ids.length && (typeof postId !== 'string' || !postId || postId.length > 128)) fail(400, '请选择博客')
  const column = ids.length ? 'industries' : 'hiddenPosts'
  const values = ids.length ? ids : [postId as string]
  if (restore) {
    await col.updateOne({ _id: userId }, { $pull: { [column]: { $in: values } } })
  } else {
    if (typeof postId !== 'string' || !postId) fail(400, '缺少博客')
    const post = await (
      await collections()
    ).posts.findOne({
      id: postId,
      authorId: { $ne: userId },
      visibility: 'public',
      deletedAt: { $exists: false },
      kind: { $nin: ['game', 'find_people'] },
    })
    if (!post) fail(404, '博客已不可用')
    const available = new Set([...(post.industryIds ?? []), ...(post.eventIndustryIds ?? [])])
    if (ids.some((id) => !available.has(id))) fail(409, '行业已更新，请刷新后重试')
    await col.updateOne({ _id: userId }, { $addToSet: { [column]: { $each: values } } }, { upsert: true })
  }
  return readPreferences(userId)
}
