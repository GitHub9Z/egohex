import { findUserById } from '@server/auth/store'
import { dmAccess, areDirectFriends } from '@server/messages/requests'
import { hasPendingFriendRequest } from '@server/network/friendRequests'
import { resolvePeople, resolvePersonById } from '@server/network/people'
import { getUserCard } from '@server/profile/cardRepository'
import { ensureUserCard } from '@server/profile/ensureCard'
import { toClientPerson } from '@server/sanitize/clientFacing'
import { loadAllConnections } from '@server/network/connectionGraph'
import { findBestNetworkPath } from '@server/network/pathfind'
import { pickProfileExtras } from '@/lib/profileExtras'
import { computeAccountHolderValue, withPersonValue } from '@/lib/personValue'
import type { ProfileView } from '@/types/profileView'
import { blockState } from './blocks'
import { followStats, isFollowing } from './follows'
import { countUserPosts } from './posts'
import { careerForCard, publicInfluenceFor } from '@server/career'
import { cardIndustryText } from '@/lib/cardIndustryText'
import { industryNode, inferIndustry, isIndustryId } from '@/data/industryTaxonomy'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** 被对方屏蔽时按「用户不存在」处理，不暴露屏蔽关系 */
export async function getProfileView(targetId: string, viewerId: string | null): Promise<ProfileView | null> {
  if (!UUID_RE.test(targetId)) return null
  const user = await findUserById(targetId)
  if (!user) return null
  const card = await getUserCard(targetId) ?? (viewerId === targetId ? await ensureUserCard(user) : null)
  if (!card) return null

  const isSelf = viewerId === targetId
  const industryId = isIndustryId(card.industryId)
    ? card.industryId
    : inferIndustry({ bio: cardIndustryText(card).bio }).id
  const blocks = viewerId && !isSelf ? await blockState(viewerId, targetId) : { blockedByMe: false, blockedMe: false }
  if (blocks.blockedMe) return null

  const person = await resolvePersonById(targetId)
  if (!person) return null

  let degree: 1 | 2 | 3 | undefined
  let pathNames: string[] | undefined
  let pathNodes: { id?: string; name: string; image?: string }[] | undefined
  if (viewerId && viewerId !== targetId) {
    const records = await loadAllConnections()
    const path = findBestNetworkPath(viewerId, targetId, records)
    if (path) {
      const hops = path.userIds.length - 1
      degree = Math.min(3, hops) as 1 | 2 | 3
      const people = await resolvePeople(path.userIds)
      pathNodes = path.userIds.map((id, index) => {
        if (index === 0) return { name: '你' }
        const hop = people.get(id)
        return { id, name: hop?.name ?? '…', image: hop?.image }
      })
      pathNames = pathNodes.map((n) => n.name)
    }
  }

  const followStatsVisible = isSelf || !card.hideFollowStats
  const [stats, posts, following, friend, access, career, influence, friendRequested] = await Promise.all([
    followStatsVisible ? followStats(targetId) : Promise.resolve({ followers: 0, following: 0 }),
    countUserPosts(targetId, viewerId),
    viewerId && !isSelf ? isFollowing(viewerId, targetId) : Promise.resolve(false),
    viewerId && !isSelf ? areDirectFriends(viewerId, targetId) : Promise.resolve(false),
    viewerId && !isSelf ? dmAccess(viewerId, targetId) : Promise.resolve('none' as const),
    isSelf ? careerForCard(card).catch(() => null) : Promise.resolve(null),
    publicInfluenceFor(targetId).catch(() => null),
    viewerId && !isSelf ? hasPendingFriendRequest(viewerId, targetId).catch(() => false) : Promise.resolve(false),
  ])

  return {
    person: toClientPerson({
      ...withPersonValue({ ...person, canDm: friend }),
      ...(degree ? { degree } : {}),
      ...(pathNames ? { pathNames } : {}),
      ...(pathNodes ? { pathNodes } : {}),
      value: computeAccountHolderValue(targetId, user.createdAt, card.bio),
    }),
    extras: pickProfileExtras(card),
    isPublicAccount: Boolean(card.isPublicAccount),
    joinedAt: user.createdAt,
    stats: { ...stats, posts },
    followStatsVisible,
    career,
    influence,
    industryName: industryNode(industryId)?.name ?? null,
    industryId: industryNode(industryId) ? industryId : null,
    viewer: {
      isSelf,
      signedIn: Boolean(viewerId),
      following,
      friend,
      friendRequested: !friend && friendRequested,
      blockedByMe: blocks.blockedByMe,
      dmAccess: access,
    },
  }
}
