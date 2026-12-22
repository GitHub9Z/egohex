import { getAuthorPets } from '@server/pet/store'
import { getDb } from '@server/db/mongo'
import { listPeerIds } from '@server/network/repository'
import { resolvePeople } from '@server/network/people'
import { getUserCardsByIds } from '@server/profile/cardRepository'
import {
  requiredEndorsementsFor,
  type ClientPost,
  type GameDoc,
  type PostAuthor,
  type PostDoc,
} from '@/types/post'
import { hiddenUserIds } from '../blocks'
import { attachLinkImages, buildLinkCards } from '@server/news/linkImage'
import { buildAdjacency, loadAllConnections } from '@server/network/connectionGraph'
import { ensureFindPostMatches } from '@server/search/findPostMatches'
import { industryNode } from '@/data/industryTaxonomy'
import { attachLinkedEvents } from '@server/industry/postLinkedEvents'
import { collections } from './store'
import { claimExpired, cleanLinkCards } from './rules'
import { linkCardUrlTruncated } from '@/lib/httpUrls'

export async function authorMap(ids: string[]): Promise<Map<string, PostAuthor>> {
  const unique = [...new Set(ids.filter(Boolean))]
  const [people, cards] = await Promise.all([resolvePeople(unique), getUserCardsByIds(unique)])
  const map = new Map<string, PostAuthor>()
  for (const [id, p] of people) {
    const card = cards.get(id)
    const industryId = card?.industryId && card.industryId !== 'other' ? card.industryId : 'other'
    const industryName = industryNode(industryId)?.name
    map.set(id, {
      id, name: p.name, image: p.image, bio: p.bio,
      ...(industryName ? { industryName } : {}),
      ...(p.badges?.length ? { badges: p.badges } : {}),
    })
  }
  return map
}

function needsLinkCardHydrate(p: ClientPost): boolean {
  if (p.visibility !== 'public' || p.game || !/https?:\/\//i.test(p.body)) return false
  if (!p.linkCards?.length) return true
  return p.linkCards.some((c) => linkCardUrlTruncated(p.body, c.url))
}

/** 兼容历史博客：补齐或修复被截断的链接卡片，并写回 */
async function hydrateMissingLinkCards(items: ClientPost[]): Promise<void> {
  const targets = items.filter(needsLinkCardHydrate).slice(0, 6)
  if (!targets.length) return
  const { posts } = await collections()
  await Promise.all(
    targets.map(async (item) => {
      try {
        const cards = await buildLinkCards(item.body)
        if (!cards.length) return
        item.linkCards = cleanLinkCards(cards)
        await posts.updateOne({ id: item.id, body: item.body, visibility: 'public', deletedAt: { $exists: false } }, { $set: { linkCards: item.linkCards } })
      } catch {
        /* 单个链接失败不影响其它帖子 */
      }
    }),
  )
}

function findPeopleView(
  list: { signups: string[]; suggested: string[] } | undefined,
  authors: Map<string, PostAuthor>,
): Pick<ClientPost, 'findMatches' | 'findSignupCount'> {
  const pick = (ids: string[]) => ids.map((id) => authors.get(id)).filter((a): a is PostAuthor => Boolean(a))
  const signups = pick(list?.signups ?? [])
  return { findMatches: [...signups, ...pick(list?.suggested ?? [])], findSignupCount: signups.length }
}

export async function hydratePosts(docs: PostDoc[], viewerId: string | null): Promise<ClientPost[]> {
  if (!docs.length) return []
  const { posts, likes, endorsements } = await collections()
  const hidden = await hiddenUserIds(viewerId)
  const visible = docs.filter((d) => !hidden.has(d.authorId))
  const ids = visible.map((d) => d.id)
  const verifyIds = visible.filter((d) => d.type === 'tag_verify').map((d) => d.id)

  const findDocs = visible.filter((d) => d.kind === 'find_people')
  await ensureFindPostMatches(findDocs)
  // 有 actorId 的是用户报名/引荐，按报名先后排在前；其余是系统推荐
  const findLists = new Map<string, { signups: string[]; suggested: string[] }>()
  if (findDocs.length) {
    const db = await getDb()
    const events = await db
      .collection<{ postId: string; userId: string; actorId?: string; createdAt: string }>('find_match_events')
      .find({ postId: { $in: findDocs.map((d) => d.id) } })
      .sort({ createdAt: 1, _id: 1 })
      .toArray()
    const byPost = new Map<string, typeof events>()
    for (const event of events) byPost.set(event.postId, [...(byPost.get(event.postId) ?? []), event])
    for (const doc of findDocs) {
      const rows = byPost.get(doc.id) ?? []
      const signups = [...new Set(rows.filter((e) => e.actorId).map((e) => e.userId))]
      const signed = new Set(signups)
      const suggested = [...new Set([...(doc.findMatchIds ?? []), ...rows.filter((e) => !e.actorId).map((e) => e.userId)])]
        .filter((id) => !signed.has(id) && id !== doc.authorId)
      findLists.set(doc.id, { signups, suggested })
    }
  }
  const matchedAuthorIds = [...new Set([...findLists.values()].flatMap((p) => [...p.signups, ...p.suggested]))]
    .filter((id) => !hidden.has(id))

  const blogAuthors = visible.filter((d) => !d.kind || d.kind === 'blog').map((d) => d.authorId)
  const [authors, myLikes, myEndorse, endorseRows, friends, pets] = await Promise.all([
    authorMap([...new Set([...visible.map((d) => d.authorId), ...matchedAuthorIds])]),
    viewerId ? likes.find({ userId: viewerId, postId: { $in: ids } }).toArray() : Promise.resolve([]),
    viewerId && verifyIds.length
      ? endorsements.find({ userId: viewerId, postId: { $in: verifyIds } }).toArray()
      : Promise.resolve([]),
    verifyIds.length
      ? endorsements.find({ postId: { $in: verifyIds } }).sort({ createdAt: 1 }).limit(200).toArray()
      : Promise.resolve([]),
    viewerId ? listPeerIds(viewerId) : Promise.resolve([] as string[]),
    getAuthorPets(blogAuthors).catch(() => null),
  ])
  const likedSet = new Set(myLikes.map((l) => l.postId))
  const endorsedSet = new Set(myEndorse.map((e) => e.postId))
  const friendSet = new Set(friends)
  const endorserAuthors = await authorMap([...new Set(endorseRows.map((e) => e.userId))])

  const out: ClientPost[] = []
  for (const d of visible) {
    const author = authors.get(d.authorId)
    if (!author) continue
    const { deletedAt: _omit, game: gameDoc, publicRevisionAt: _published, industryScores: _scores,
      eventIndustryIds: _related, similarity: _similarity, industryWork, ...rest } = d
    // Earlier posts kept additional evidence hits only in eventIndustryIds.
    const inferred = [...new Set([...(d.industryIds ?? []), ...(d.eventIndustryIds ?? [])])]
    let game: Omit<GameDoc, 'answer'> | undefined
    if (gameDoc) {
      const { answer: _secret, ...publicGame } = gameDoc
      game = publicGame
      if (game.type === 'semantic_word') {
        game.title = '纯猜词挑战'
        game.prompt = '输入一个词，系统只按语义接近程度计分。没有提示，也不限次数。'
        delete game.hint
        delete game.category
      }
    }
    let tagClaim = d.tagClaim
    if (tagClaim && claimExpired(d)) {
      tagClaim = { ...tagClaim, status: 'expired' }
      void posts.updateOne({ id: d.id, 'tagClaim.status': 'pending' }, { $set: { 'tagClaim.status': 'expired' } })
    }
    const isAuthor = viewerId === d.authorId
    const authorPet = !d.kind || d.kind === 'blog' ? pets?.get(d.authorId) : undefined
    out.push({
      ...rest,
      ...(isAuthor && industryWork && ['pending','running','retry'].includes(industryWork.status) ? { industryPending: true } : {}),
      ...(inferred.length ? { industryIds: inferred } : {}),
      ...(game ? { game } : {}),
      ...(tagClaim ? { tagClaim } : {}),
      ...(d.kind === 'find_people' ? findPeopleView(findLists.get(d.id), authors) : {}),
      author,
      ...(authorPet ? { authorPet } : {}),
      ...(tagClaim
        ? {
            requiredEndorsements: requiredEndorsementsFor(tagClaim.toLevel),
            endorsers: endorseRows
              .filter((e) => e.postId === d.id)
              .map((e) => endorserAuthors.get(e.userId))
              .filter((a): a is PostAuthor => Boolean(a))
              .slice(0, 8),
          }
        : {}),
      viewer: {
        liked: likedSet.has(d.id),
        endorsed: endorsedSet.has(d.id),
        canEndorse: Boolean(
          viewerId &&
            !isAuthor &&
            tagClaim?.status === 'pending' &&
            friendSet.has(d.authorId) &&
            !endorsedSet.has(d.id),
        ),
        canContact: Boolean(
          viewerId && !isAuthor && d.service?.status === 'open' &&
            (d.type === 'service_offer' || d.type === 'service_request'),
        ),
        isAuthor,
      },
    })
  }
  const repostIds = [...new Set(visible.map((d) => d.repostOf).filter((x): x is string => Boolean(x)))]
  if (repostIds.length) {
    const originals = await posts.find({ id: { $in: repostIds }, visibility: 'public', authorId: { $nin: [...hidden] }, deletedAt: { $exists: false } }).toArray()
    const originalAuthors = await authorMap([...new Set(originals.map((d) => d.authorId))])
    const byId = new Map(originals.map((d) => [d.id, d]))
    const byPost = new Map(out.map((p) => [p.id, p]))
    for (const d of visible) {
      if (!d.repostOf) continue
      const original = byId.get(d.repostOf)
      if (!original) continue
      const item = byPost.get(d.id)
      const author = originalAuthors.get(original.authorId)
      if (!item || !author) continue
      item.repost = {
        id: original.id,
        body: original.body,
        format: original.format,
        author,
        relationDegree: await relationDegree(d.authorId, original.authorId),
      }
    }
  }
  await hydrateMissingLinkCards(out)
  await attachLinkedEvents(out)
  scheduleLinkImageBackfill(out)
  return out
}

let linkImageBackfillRunning = false

/** 旧卡片没有配图时后台补一次并写回，不阻塞本次响应 */
function scheduleLinkImageBackfill(items: ClientPost[]) {
  if (linkImageBackfillRunning) return
  const targets = items.filter((i) => i.visibility === 'public' && i.linkCards?.some((c) => !c.image)).slice(0, 12)
  if (!targets.length) return
  linkImageBackfillRunning = true
  void (async () => {
    const { posts } = await collections()
    for (const item of targets) {
      try {
        const cards = await attachLinkImages(item.linkCards ?? [])
        if (cards.some((c, idx) => c.image && !item.linkCards?.[idx]?.image)) {
          await posts.updateOne({ id: item.id, body: item.body, visibility: 'public', deletedAt: { $exists: false } }, { $set: { linkCards: cards } })
        }
      } catch {
        // 单个站点抓取失败不影响其它卡片
      }
    }
  })().finally(() => {
    linkImageBackfillRunning = false
  })
}

async function relationDegree(a: string, b: string): Promise<1 | 2 | 3 | undefined> {
  if (a === b) return undefined
  const adj = buildAdjacency(await loadAllConnections())
  const dist = new Map<string, number>([[a, 0]])
  let frontier = [a]
  for (let d = 1; d <= 3; d++) {
    const next: string[] = []
    for (const id of frontier) {
      for (const edge of adj.get(id) ?? []) {
        if (dist.has(edge.peer)) continue
        if (edge.peer === b) return d as 1 | 2 | 3
        dist.set(edge.peer, d)
        next.push(edge.peer)
      }
    }
    frontier = next
  }
  return undefined
}
