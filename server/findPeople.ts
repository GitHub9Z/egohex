import { mongoEnabled } from '@server/db/mongo'
import { listNetworkPeople, resolvePeople } from '@server/network/people'
import { listAllDiscoverablePeople } from '@server/network/publicDirectory'
import { buildAdjacency, loadAllConnections } from '@server/network/connectionGraph'
import { listPeerIds } from '@server/network/repository'
import { hiddenUserIds } from '@server/social/blocks'
import { searchOpenServicePosts } from '@server/social/posts'
import type { FindIntent } from '@/lib/findIntent'
import { rankPeopleInPool } from '@/lib/rankPeople'
import type { FindPeopleResponse, Person } from '@/types/person'
import { resolveFindIntent } from './findPeople/llmIntent'
import { rerankFindCandidates } from './findPeople/llmRerank'
import { spawnSyntheticPersonaIfNeeded } from './findPeople/syntheticPersona'
import { semanticMatches } from './search/personEmbeddings'

async function annotateDegrees(people: Person[], userId: string | null): Promise<Person[]> {
  if (!userId || !people.length) return people
  const records = await loadAllConnections()
  const adj = buildAdjacency(records)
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

/** 中文没有空格分词：除了意图里的关键词，再补上查询里的连续两字片段 */
function serviceSearchTerms(query: string, intent: FindIntent): string[] {
  const han = query.replace(/[^\u3400-\u9fff]/g, '')
  const bigrams: string[] = []
  for (let i = 0; i + 2 <= han.length; i++) bigrams.push(han.slice(i, i + 2))
  const latin = query.toLowerCase().match(/[a-z0-9+#.]{2,}/g) ?? []
  return [...intent.keywords, ...intent.tags, ...intent.occupations, ...latin, ...bigrams]
}

/** 把「正在接单」的服务博客作者并入检索结果：已在结果里的提分，不在的补进来 */
async function mergeServiceMatches(
  result: FindPeopleResponse,
  query: string,
  intent: FindIntent,
  userId: string | null,
  peerIds: Set<string>,
): Promise<FindPeopleResponse> {
  if (!mongoEnabled()) return result
  const hits = (await searchOpenServicePosts(serviceSearchTerms(query, intent)))
    .filter((h) => h.authorId !== userId)
    .slice(0, 6)
  if (!hits.length) return result
  const hidden = await hiddenUserIds(userId)
  const visible = hits.filter((h) => !hidden.has(h.authorId))
  const resolved = await resolvePeople(visible.map((h) => h.authorId))

  const byId = new Map(result.people.map((p) => [p.id, p]))
  for (const h of visible) {
    const score = Math.min(92, 70 + h.score * 3)
    const reason = `正在提供服务：${h.post.title ?? ''}`
    const existing = byId.get(h.authorId)
    if (existing) {
      if ((existing.matchScore ?? 0) < score) {
        byId.set(h.authorId, { ...existing, matchScore: score, matchReason: reason })
      }
      continue
    }
    const person = resolved.get(h.authorId)
    if (!person) continue
    byId.set(h.authorId, {
      ...person,
      visibility: peerIds.has(h.authorId) ? undefined : 'public',
      canDm: peerIds.has(h.authorId),
      matchScore: score,
      matchReason: reason,
      url: `/u/${h.authorId}`,
      source: 'local',
    })
  }

  const people = [...byId.values()]
  const scoreOf = (id: string) => byId.get(id)?.matchScore ?? 0
  const matchedIds = [...new Set([...visible.map((h) => h.authorId), ...result.matchedIds])]
    .sort((a, b) => scoreOf(b) - scoreOf(a))
    .slice(0, 10)
  return { ...result, people, matchedIds }
}

function applyRerank(base: FindPeopleResponse, rerank: Map<string, { score: number; reason: string }>): FindPeopleResponse {
  const orderedIds = [...rerank.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .filter(([, v]) => v.score >= 55)
    .map(([id]) => id)
    .filter((id) => base.matchedIds.includes(id) || base.people.some((p) => p.id === id))

  const topIds = orderedIds.slice(0, 10)
  const restMatched = base.matchedIds.filter(
    (id) => !topIds.includes(id) && (rerank.get(id)?.score ?? 0) >= 55,
  )
  const matchedIds = [...topIds, ...restMatched].slice(0, 10)

  const people = base.people.map((p) => {
    const hit = rerank.get(p.id)
    if (!hit) return p
    return { ...p, matchScore: hit.score, matchReason: hit.reason }
  })

  return {
    ...base,
    people,
    matchedIds,
    source: 'llm',
    message: `LLM 精排 · ${matchedIds.length} 位`,
  }
}

/** 在登录用户的人脉 + 公开池中检索；支持 LLM 意图与精排，失败时回退规则 */
export async function findPeople(
  query: string,
  attachmentNames: string[] = [],
  userId: string | null = null,
): Promise<FindPeopleResponse> {
  const trimmed = query.trim()
  const network = userId ? await listNetworkPeople(userId) : []
  const publicPeople = await listAllDiscoverablePeople(userId)
  const networkIds = new Set(network.map((p) => p.id))
  const extraPublic = publicPeople.filter((p) => !networkIds.has(p.id))
  const pool = await annotateDegrees([...network, ...extraPublic], userId)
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

  const { intent, llmUsed } = await resolveFindIntent(trimmed, attachmentNames)
  const ranked = rankPeopleInPool(pool, trimmed, attachmentNames, intent)
  let result: FindPeopleResponse = {
    ...ranked,
    people: annotateCanDm(ranked.people, peerIds),
    source: llmUsed ? 'llm' : ranked.source,
  }

  // 语义召回：关键词搜不到（如「农业银行」vs「农行」）时补齐
  const semantic = (await semanticMatches(pool, trimmed)).filter((h) => h.similarity >= 0.45).slice(0, 10)
  if (semantic.length) {
    const semScore = new Map(semantic.map((h) => [h.id, Math.round(58 + h.similarity * 38)]))
    const people = result.people.map((p) => {
      const score = semScore.get(p.id)
      if (!score || score <= (p.matchScore ?? 0)) return p
      return { ...p, matchScore: Math.min(96, score), matchReason: '与你的描述语义接近。' }
    })
    const byId = new Map(people.map((p) => [p.id, p]))
    const ids = [...new Set([...semantic.map((h) => h.id), ...result.matchedIds])]
      .sort((a, b) => (byId.get(b)?.matchScore ?? 0) - (byId.get(a)?.matchScore ?? 0))
      .filter((id) => (byId.get(id)?.matchScore ?? 0) >= 58)
      .slice(0, 10)
    result = { ...result, people, matchedIds: ids }
  }

  if (llmUsed && result.matchedIds.length > 0) {
    const byId = new Map(result.people.map((p) => [p.id, p]))
    const candidates = result.matchedIds
      .slice(0, 20)
      .map((id) => byId.get(id))
      .filter((p): p is Person => Boolean(p))
    const rerank = await rerankFindCandidates(trimmed, intent.summary, candidates)
    if (rerank) result = applyRerank(result, rerank)
  }

  result = await mergeServiceMatches(result, trimmed, intent, userId, peerIds)
  result = { ...result, people: await annotateDegrees(result.people, userId) }

  const synthetic = await spawnSyntheticPersonaIfNeeded(
    trimmed,
    intent,
    userId,
    result.people,
    result.matchedIds,
  )
  if (synthetic) {
    const matchedIds = [synthetic.id, ...result.matchedIds.filter((id) => id !== synthetic.id)].slice(0, 10)
    const restPeople = result.people.filter((p) => p.id !== synthetic.id)
    result = {
      ...result,
      people: [synthetic, ...restPeople],
      matchedIds,
      summary: `${result.summary} 已有一位更贴近你描述的人选可供结识。`,
      message: result.message ? `${result.message} · 已补充推荐` : '已补充一位更贴近描述的推荐',
    }
  }

  return result
}