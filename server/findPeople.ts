import { listNetworkPeople } from '@server/network/people'
import { listPublicDiscoverablePeople } from '@server/network/publicDirectory'
import { listPeerIds } from '@server/network/repository'
import { rankPeopleInPool } from '@/lib/rankPeople'
import type { FindPeopleResponse, Person } from '@/types/person'
import { resolveFindIntent } from './findPeople/llmIntent'
import { rerankFindCandidates } from './findPeople/llmRerank'
import { spawnSyntheticPersonaIfNeeded } from './findPeople/syntheticPersona'

function annotateCanDm(people: Person[], peerIds: Set<string>): Person[] {
  return people.map((p) => ({ ...p, canDm: peerIds.has(p.id) }))
}

function applyRerank(base: FindPeopleResponse, rerank: Map<string, { score: number; reason: string }>): FindPeopleResponse {
  const orderedIds = [...rerank.entries()]
    .sort((a, b) => b[1].score - a[1].score)
    .map(([id]) => id)
    .filter((id) => base.matchedIds.includes(id) || base.people.some((p) => p.id === id))

  const topIds = orderedIds.slice(0, 10)
  const restMatched = base.matchedIds.filter((id) => !topIds.includes(id))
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
  const publicPeople = await listPublicDiscoverablePeople(userId)
  const networkIds = new Set(network.map((p) => p.id))
  const extraPublic = publicPeople.filter((p) => !networkIds.has(p.id))
  const pool = [...network, ...extraPublic]
  const peerIds = userId ? new Set(await listPeerIds(userId)) : new Set<string>()

  if (!trimmed) {
    const networkCount = network.length
    const publicCount = extraPublic.length
    let summary = '暂无人脉与公开账户可检索，可邀请好友或解锁公开账户'
    if (pool.length) {
      if (networkCount && publicCount) {
        summary = `人脉 ${networkCount} 人，另有 ${publicCount} 位公开账户可被全站搜到`
      } else if (networkCount) {
        summary = `当前人脉 ${networkCount} 人`
      } else {
        summary = `${publicCount} 位公开账户可被全站检索`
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

  if (llmUsed && result.matchedIds.length > 0) {
    const byId = new Map(result.people.map((p) => [p.id, p]))
    const candidates = result.matchedIds
      .slice(0, 20)
      .map((id) => byId.get(id))
      .filter((p): p is Person => Boolean(p))
    const rerank = await rerankFindCandidates(trimmed, intent.summary, candidates)
    if (rerank) result = applyRerank(result, rerank)
  }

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