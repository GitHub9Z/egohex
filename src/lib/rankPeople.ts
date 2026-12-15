import { parseFindIntentLocal, type FindIntent } from './findIntent'
import { inSearchScope } from './searchScope'
import { withPersonValue } from './personValue'
import type { FindPeopleResponse, Person } from '../types/person'

const ROLE_HINTS: { pattern: RegExp; boost: number; label: string }[] = [
  { pattern: /产品|pm|product/i, boost: 3, label: '产品方向' },
  { pattern: /设计|ui|ux/i, boost: 3, label: '设计经验' },
  { pattern: /工程|开发|全栈|前端|后端|rust|typescript/i, boost: 3, label: '工程背景' },
  { pattern: /算法|ai|大模型|ml|研究/i, boost: 3, label: 'AI/算法' },
  { pattern: /增长|运营|市场|出海|海外|go.?global/i, boost: 3, label: '增长与出海' },
  { pattern: /创始|创业|ceo|cto|联创/i, boost: 2, label: '创业/负责人' },
  { pattern: /投资|fa|战略/i, boost: 2, label: '投资战略' },
  { pattern: /银行|金融|对公|信贷|授信|保险|证券|基金/i, boost: 3, label: '金融/银行业' },
]

function hashQuery(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function buildReason(
  labels: string[],
  score: number,
  degree: 1 | 2 | 3,
  isPublic: boolean,
) {
  if (isPublic) {
    const hit = labels[0] ?? '履历标签'
    if (score >= 85) return `公开账户 · 与「${hit}」高度吻合。`
    if (score >= 70) return `公开账户 · ${hit}与需求较一致。`
    return '公开账户 · 可被全网发现。'
  }
  const hit = labels[0] ?? '履历标签'
  const layer = `${degree} 层关系`
  const closeness = degree === 1 ? '可直接触达' : degree === 2 ? '需经一层引荐' : '需经两层引荐'
  if (score >= 85) return `${closeness}（${layer}）。与「${hit}」高度吻合。`
  if (score >= 70) return `${closeness}（${layer}）。${hit}与需求较一致。`
  return `${layer}，建议申请引荐后查看具体路径。`
}

function scorePerson(
  person: Person,
  query: string,
  intentTags: string[],
  labels: string[],
  degree: number,
): { score: number; hits: number } {
  const hay = `${person.name} ${person.role} ${person.bio} ${person.location ?? ''} ${(person.highlights ?? []).join(' ')}`.toLowerCase()
  let score = 38
  let hits = 0

  for (const t of intentTags) {
    const needle = t.toLowerCase()
    if (hay.includes(needle)) {
      score += 10
      hits += 1
      if (person.role.toLowerCase().includes(needle) || person.bio.toLowerCase().includes(needle)) score += 4
      if (!labels.includes(t)) labels.push(t)
    }
  }

  for (const hint of ROLE_HINTS) {
    if (hint.pattern.test(query) && (hint.pattern.test(hay) || hint.pattern.test(person.role))) {
      score += hint.boost * 8
      if (!labels.includes(hint.label)) labels.push(hint.label)
    }
  }

  score += Math.max(0, 4 - degree)
  return { score: Math.min(97, score), hits }
}

function reachOf(person: Person): { degree: 1 | 2 | 3; pathNames: string[]; isPublic: boolean } {
  if (person.visibility === 'public' && person.degree == null) {
    return { degree: 2, pathNames: ['全网', person.name], isPublic: true }
  }
  if (person.degree === 1) {
    const pathNames = person.pathNames?.length ? person.pathNames : ['你', person.name]
    return { degree: 1, pathNames, isPublic: false }
  }
  if (person.degree === 2 || person.degree === 3) {
    const pathNames = person.pathNames?.length ? person.pathNames : ['你', '…', person.name]
    return { degree: person.degree, pathNames, isPublic: false }
  }
  const pathNames = person.pathNames?.length ? person.pathNames : ['你', '…', person.name]
  return { degree: 2, pathNames, isPublic: false }
}

/** 在真实人脉池中按意图打分排序 */
export function rankPeopleInPool(
  pool: Person[],
  query: string,
  attachmentNames: string[] = [],
  intentOverride?: FindIntent,
): FindPeopleResponse {
  const trimmed = query.trim()
  const intent = intentOverride ?? parseFindIntentLocal(trimmed)
  const intentHay = [...intent.keywords, ...intent.tags, ...intent.cities, ...intent.occupations]

  if (pool.length === 0) {
    const attachNote =
      attachmentNames.length > 0
        ? `已参考文件名 ${attachmentNames.slice(0, 2).join('、')}${attachmentNames.length > 2 ? ' 等' : ''}。`
        : ''
    return {
      people: [],
      matchedIds: [],
      query: trimmed,
      source: 'local',
      intent: intent.summary,
      summary: `${attachNote}人脉为空，邀请好友加入后即可检索。`,
      message: '暂无人脉可检索',
    }
  }

  const scored = pool
    .map((p) => {
      const labels: string[] = []
      const reach = reachOf(p)
      if (!reach.isPublic && reach.degree > intent.maxDegree) {
        return {
          ...p,
          source: 'local' as const,
          matchScore: 0,
          _hits: 0,
          degree: reach.isPublic ? undefined : reach.degree,
          pathNames: reach.pathNames,
          visibility: p.visibility,
          matchReason: '',
        }
      }
      const raw = scorePerson(p, trimmed, intentHay, labels, reach.degree)
      const jitter = (hashQuery(p.id + trimmed) % 9) - 4
      const matchScore = Math.max(0, Math.min(97, raw.score + jitter))
      return {
        _hits: raw.hits,
        ...p,
        source: 'local' as const,
        matchScore,
        degree: reach.isPublic ? undefined : reach.degree,
        pathNames: reach.pathNames,
        matchReason:
          matchScore > 0 ? buildReason(labels, matchScore, reach.degree, reach.isPublic) : '',
        visibility: p.visibility,
      }
    })
    .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))

  const inReach = (p: Person) => inSearchScope(p, intent.maxDegree)

  let matches = scored.filter((p) => (p.matchScore ?? 0) >= 58 && inReach(p) && p._hits > 0)
  if (matches.length === 0) {
    // 没有真实相关的人时不再用无关账户凑数，避免「搜农行出来一堆买手/程序员」
    matches = scored
      .filter((p) => inReach(p) && p._hits > 0)
      .slice(0, 5)
      .map((p, i) => ({
        ...p,
        matchScore: Math.max(40, 70 - i * 4),
        matchReason: buildReason(
          intent.tags.slice(0, 1),
          70 - i * 4,
          p.degree ?? 2,
          p.visibility === 'public',
        ),
      }))
  } else {
    matches = matches.slice(0, 10)
  }

  const matchedIds = matches.map((p) => p.id)
  const rest = scored.filter((p) => !matchedIds.includes(p.id))
  const people = [...matches, ...rest].map(({ _hits: _hits, ...p }) => withPersonValue(p))

  const attachNote =
    attachmentNames.length > 0
      ? `已参考文件名 ${attachmentNames.slice(0, 2).join('、')}${attachmentNames.length > 2 ? ' 等' : ''}。`
      : ''

  const intentLine =
    attachmentNames.length > 0
      ? `${intent.summary}（${attachNote.slice(0, -1)}）`
      : intent.summary

  return {
    people,
    matchedIds,
    query: trimmed,
    source: 'local',
    intent: intentLine,
    summary: `${attachNote}在人脉 ${intent.maxDegree} 度内及公开账户中找到 ${matches.length} 位匹配。`,
    message: `匹配完成 · ${matches.length} 位 · ${intent.maxDegree} 度内`,
  }
}

export function attachScores(people: Person[], query: string): Person[] {
  const intent = parseFindIntentLocal(query)
  const intentHay = [...intent.keywords, ...intent.tags]
  return people.map((p, i) => {
    if (p.matchScore != null) return p
    const labels: string[] = []
    const reach = reachOf(p)
    const matchScore = Math.max(
      55,
      Math.min(92, scorePerson(p, query, intentHay, labels, reach.degree).score - i),
    )
    return withPersonValue({
      ...p,
      matchScore,
      degree: reach.isPublic ? undefined : reach.degree,
      pathNames: reach.pathNames,
      matchReason: buildReason(labels, matchScore, reach.degree, reach.isPublic),
    })
  })
}
