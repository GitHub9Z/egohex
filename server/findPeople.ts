import { mongoEnabled } from '@server/db/mongo'
import { listNetworkPeople } from '@server/network/people'
import { listAllDiscoverablePeople } from '@server/network/publicDirectory'
import { buildAdjacency, loadAllConnections } from '@server/network/connectionGraph'
import { listPeerIds } from '@server/network/repository'
import { hiddenUserIds } from '@server/social/blocks'
import { searchOpenServicePosts } from '@server/social/posts'
import { parseFindIntentLocal, type FindIntent } from '@/lib/findIntent'
import { matchesConditions, resolveConditions } from './findPeople/conditions'
import { withPersonValue } from '@/lib/personValue'
import type { FindPeopleResponse, Person, SearchTurn } from '@/types/person'
import { PERSON_VECTOR_MIN_SIM, semanticMatches } from './search/personEmbeddings'

const MATCH_LIMIT = 10

type ConnectionRecords = Awaited<ReturnType<typeof loadAllConnections>>

async function annotateDegrees(
  people: Person[],
  userId: string | null,
  records?: ConnectionRecords,
): Promise<Person[]> {
  if (!userId || !people.length) return people
  const adj = buildAdjacency(records ?? (await loadAllConnections()))
  const dist = new Map<string, number>([[userId, 0]])
  let frontier = [userId]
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
  return people.map((p) => {
    const d = dist.get(p.id)
    return d && d <= 3 ? { ...p, degree: d as 1 | 2 | 3 } : p
  })
}

function annotateCanDm(people: Person[], peerIds: Set<string>): Person[] {
  return people.map((p) => ({ ...p, canDm: peerIds.has(p.id) }))
}

function similarityToScore(similarity: number): number {
  return Math.min(96, Math.round(58 + similarity * 38))
}

/** 中文没有空格分词：除了意图里的关键词，再补上查询里的连续两字片段 */
function serviceSearchTerms(query: string, intent: FindIntent): string[] {
  const han = query.replace(/[^\u3400-\u9fff]/g, '')
  const bigrams: string[] = []
  for (let i = 0; i + 2 <= han.length; i++) bigrams.push(han.slice(i, i + 2))
  const latin = query.toLowerCase().match(/[a-z0-9+#.]{2,}/g) ?? []
  return [...intent.keywords, ...intent.tags, ...intent.occupations, ...latin, ...bigrams]
}

/**
 * 服务帖只给「已经向量命中」的人提分/改理由，不再靠关键词把新人塞进 matchedIds。
 */
async function boostMatchedServiceAuthors(
  result: FindPeopleResponse,
  query: string,
  intent: FindIntent,
  userId: string | null,
): Promise<FindPeopleResponse> {
  if (!mongoEnabled() || !result.matchedIds.length) return result
  const matched = new Set(result.matchedIds)
  const hits = (await searchOpenServicePosts(serviceSearchTerms(query, intent)))
    .filter((h) => h.authorId !== userId && matched.has(h.authorId))
    .slice(0, 6)
  if (!hits.length) return result
  const hidden = await hiddenUserIds(userId)
  const visible = hits.filter((h) => !hidden.has(h.authorId))
  if (!visible.length) return result

  const byId = new Map(result.people.map((p) => [p.id, p]))
  for (const h of visible) {
    const existing = byId.get(h.authorId)
    if (!existing) continue
    const score = Math.max(existing.matchScore ?? 0, Math.min(92, 70 + h.score * 3))
    byId.set(h.authorId, {
      ...existing,
      matchScore: score,
      matchReason: `正在提供服务：${h.post.title ?? ''}`,
    })
  }

  const people = [...byId.values()]
  const scoreOf = (id: string) => byId.get(id)?.matchScore ?? 0
  const matchedIds = [...result.matchedIds].sort((a, b) => scoreOf(b) - scoreOf(a))
  return { ...result, people, matchedIds }
}

/**
 * 在登录用户的人脉 + 公开池中检索。
 * 先合并多轮条件，按名片城市和关系过滤。职业、技能等描述再走向量检索。
 */
export async function findPeople(
  query: string,
  userId: string | null = null,
  history: SearchTurn[] = [],
): Promise<FindPeopleResponse> {
  const trimmed = query.trim()
  const [network, publicPeople, records] = await Promise.all([
    userId ? listNetworkPeople(userId) : Promise.resolve([]),
    listAllDiscoverablePeople(userId),
    userId ? loadAllConnections() : Promise.resolve([]),
  ])
  const networkIds = new Set(network.map((p) => p.id))
  const extraPublic = publicPeople.filter((p) => !networkIds.has(p.id))
  const pool = await annotateDegrees([...network, ...extraPublic], userId, records)
  const peerIds = userId ? new Set(await listPeerIds(userId)) : new Set<string>()

  if (!trimmed) {
    const networkCount = network.length
    const publicCount = extraPublic.length
    let summary = '暂无人脉与公开账户可检索，可邀请好友或解锁公开账户'
    if (pool.length) {
      if (networkCount && publicCount) {
        summary = `全网可检索 ${networkCount + publicCount} 人，其中你的直接人脉 ${networkCount} 人`
      } else if (networkCount) {
        summary = `当前人脉 ${networkCount} 人`
      } else {
        summary = `全网可检索 ${publicCount} 人`
      }
    }
    return {
      people: annotateCanDm(pool, peerIds),
      matchedIds: [],
      query: trimmed,
      source: 'local',
      message: '请输入检索描述',
      summary,
    }
  }

  const { conditions, searchText, filters, hasTopic } = resolveConditions(trimmed, history)
  const candidatesInScope = pool.filter(p => matchesConditions(p, filters))
  const semantic = hasTopic
    ? (await semanticMatches(candidatesInScope, searchText))
        .filter(h => h.similarity >= PERSON_VECTOR_MIN_SIM)
        .slice(0, MATCH_LIMIT)
    : []
  const scoreById = new Map(semantic.map(h => [h.id, similarityToScore(h.similarity)]))
  // Only hard filters remain after a removal. Never embed a control like “只看二度”.
  const matchedIds = hasTopic ? semantic.map(h => h.id)
    : conditions.length ? candidatesInScope.slice(0, MATCH_LIMIT).map(p => p.id) : []
  const matchedSet = new Set(matchedIds)

  const scoredPeople = candidatesInScope
    .map((p) => {
      const score = scoreById.get(p.id)
      if (score == null) {
        return withPersonValue({
          ...p,
          source: 'local' as const,
          matchScore: undefined,
          matchReason: matchedSet.has(p.id) ? '符合筛选条件。' : '',
        })
      }
      return withPersonValue({
        ...p,
        source: 'local' as const,
        matchScore: score,
        matchReason: '与你的描述语义接近。',
      })
    })
    .sort((a, b) => {
      const aHit = matchedSet.has(a.id) ? 1 : 0
      const bHit = matchedSet.has(b.id) ? 1 : 0
      if (aHit !== bHit) return bHit - aHit
      return (b.matchScore ?? 0) - (a.matchScore ?? 0)
    })

  const result: FindPeopleResponse = {
    people: annotateCanDm(scoredPeople, peerIds),
    matchedIds,
    query: trimmed,
    conditions,
    searchText,
    source: 'local',
    intent: conditions.join(' · '),
    summary: matchedIds.length
      ? `在${filters.scope ?? '全网'}中找到 ${matchedIds.length} 位匹配。`
      : '没有找到高相关度的人脉，试试换一种描述或放宽条件。',
    message: matchedIds.length
      ? `${hasTopic ? '语义匹配' : '条件匹配'} · ${matchedIds.length} 位 · ${filters.scope ?? '全网'}`
      : '暂无高相关度结果',
  }

  return hasTopic
    ? boostMatchedServiceAuthors(result, searchText, parseFindIntentLocal(searchText), userId)
    : result
}
