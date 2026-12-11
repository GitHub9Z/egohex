import { getUserCard, upsertUserCard, type UserCardDoc } from './cardRepository'
import type { AccountUser } from '@server/auth/types'
import { defaultAvatar } from '@server/defaultAvatar'
import { EMPTY_PROFILE_EXTRAS } from '@/types/profileExtras'
import { matchProfileToFindPosts } from '@server/search/postEmbeddings'

/** 新账号首次登录/首次访问主页时补一张最小名片，避免主页 404 */
export async function ensureUserCard(user: Pick<AccountUser, 'id' | 'displayName'>): Promise<UserCardDoc> {
  const existing = await getUserCard(user.id)
  if (existing) return existing
  const now = new Date().toISOString()
  const card: UserCardDoc = {
    userId: user.id,
    displayName: user.displayName.trim() || '新用户',
    role: '',
    bio: '',
    tagGroups: { career: [], skill: [], hobby: [] },
    country: '中国',
    province: '',
    location: '',
    scene: '',
    image: defaultAvatar(`${user.id}-${user.displayName}`),
    discoverable: true,
    isPublicAccount: true,
    ...EMPTY_PROFILE_EXTRAS,
    updatedAt: now,
  }
  const saved = await upsertUserCard(card)
  void matchProfileToFindPosts(user.id).catch(() => {})
  return saved
}
