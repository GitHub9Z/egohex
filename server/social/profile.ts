import { findUserById } from '@server/auth/store'
import { dmAccess, areDirectFriends } from '@server/messages/requests'
import { resolvePersonById } from '@server/network/people'
import { getUserCard } from '@server/profile/cardRepository'
import { ensureUserCard } from '@server/profile/ensureCard'
import { toClientPerson } from '@server/sanitize/clientFacing'
import { buildAdjacency, loadAllConnections } from '@server/network/connectionGraph'
import { pickProfileExtras } from '@/lib/profileExtras'
import { computeAccountHolderValue, withPersonValue } from '@/lib/personValue'
import type { ProfileView } from '@/types/profileView'
import { blockState } from './blocks'
import { followStats, isFollowing } from './follows'
import { countUserPosts } from './posts'
import { careerForCard } from '@server/career'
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
    : inferIndustry({
        role: card.role,
        bio: card.bio,
        scene: card.scene,
        tags: Object.values(card.tagGroups ?? {}).flat(),
      }).id
  const blocks = viewerId && !isSelf ? await blockState(viewerId, targetId) : { blockedByMe: false, blockedMe: false }
  if (blocks.blockedMe) return null

  const person = await resolvePersonById(targetId)
  if (!person) return null

  let degree: 1 | 2 | 3 | undefined
  if (viewerId && viewerId !== targetId) {
    const adj = buildAdjacency(await loadAllConnections())
    const dist = new Map<string, number>([[viewerId, 0]])
    let frontier = [viewerId]
    for (let d = 1; d <= 3; d++) {
      const next: string[] = []
      for (const id of frontier) {
        for (const edge of adj.get(id) ?? []) {
          if (dist.has(edge.peer)) continue
          dist.set(edge.peer, d)
          next.push(edge.peer)
        }
      }
      frontier = next
    }
    const d = dist.get(targetId)
    if (d && d <= 3) degree = d as 1 | 2 | 3
  }

  const [stats, posts, following, friend, access, career] = await Promise.all([
    followStats(targetId),
    countUserPosts(targetId, viewerId),
    viewerId && !isSelf ? isFollowing(viewerId, targetId) : Promise.resolve(false),
    viewerId && !isSelf ? areDirectFriends(viewerId, targetId) : Promise.resolve(false),
    viewerId && !isSelf ? dmAccess(viewerId, targetId) : Promise.resolve('none' as const),
    isSelf ? careerForCard(card).catch(() => null) : Promise.resolve(null),
  ])

  return {
    person: toClientPerson({
      ...withPersonValue({ ...person, canDm: friend }),
      ...(degree ? { degree } : {}),
      value: computeAccountHolderValue(targetId, user.createdAt, card.tagMeta),
    }),
    extras: pickProfileExtras(card),
    isPublicAccount: Boolean(card.isPublicAccount),
    joinedAt: user.createdAt,
    stats: { ...stats, posts },
    career,
    industryName: industryNode(industryId)?.name ?? null,
    viewer: {
      isSelf,
      signedIn: Boolean(viewerId),
      following,
      friend,
      blockedByMe: blocks.blockedByMe,
      dmAccess: access,
    },
  }
}
