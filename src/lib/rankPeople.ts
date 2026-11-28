import { MOCK_PEOPLE } from '../data/people'
import { parseFindIntentLocal } from './findIntent'
import { mockReachForPerson } from './mockReach'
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
]

function hashQuery(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

function buildReason(labels: string[], score: number, degree: 1 | 2 | 3) {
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
) {
  const hay = `${person.name} ${person.role} ${person.bio}`.toLowerCase()
  let score = 38

  for (const t of intentTags) {
    if (hay.includes(t.toLowerCase())) score += 6
    if (person.role.includes(t) || person.bio.includes(t)) {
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
  return Math.min(97, score)
}

function mockWebExtras(query: string, count = 2): Person[] {
  const h = hashQuery(query)
  return Array.from({ length: count }, (_, i) => {
    const id = `web-mock-${h}-${i}`
    const name = i === 0 ? '公开线索 · 沈予川' : '公开线索 · Mira Okada'
    return {
      id,
      name,
      role: '公开资料（演示）',
      bio: `来自网络检索的演示条目，与「${query.slice(0, 20)}${query.length > 20 ? '…' : ''}」语义相关。`,
      image: `https://api.dicebear.com/9.x/notionists/png?seed=${encodeURIComponent(id)}&size=128&backgroundColor=f5f5f7`,
      url: `https://example.com/profile/${id}`,
      source: 'mock' as const,
    }
  })
}

/** 全流程 mock：意图 → 人脉度数与路径 → 打分排序 → 球面高亮（理念同 egomax，无真实外网） */
export function mockFindPeople(query: string, attachmentNames: string[] = []): FindPeopleResponse {
  const trimmed = query.trim()
  const intent = parseFindIntentLocal(trimmed)
  const intentHay = [...intent.keywords, ...intent.tags, ...intent.cities, ...intent.occupations]

  const pool = [...MOCK_PEOPLE, ...mockWebExtras(trimmed, /全网|公开|linkedin/i.test(trimmed) ? 2 : 0)]

  const scored = pool.map((p) => {
    const labels: string[] = []
    const reach = mockReachForPerson(p.id, p.name, trimmed, intent.maxDegree)
    if (reach.degree > intent.maxDegree) {
      return {
        ...p,
        source: 'mock' as const,
        matchScore: 0,
        degree: reach.degree,
        pathNames: reach.pathNames,
        matchReason: '',
      }
    }
    const raw = scorePerson(p, trimmed, intentHay, labels, reach.degree)
    const jitter = (hashQuery(p.id + trimmed) % 9) - 4
    const matchScore = Math.max(0, Math.min(97, raw + jitter))
    return {
      ...p,
      source: 'mock' as const,
      matchScore,
      degree: reach.degree,
      pathNames: reach.pathNames,
      matchReason: matchScore > 0 ? buildReason(labels, matchScore, reach.degree) : '',
    }
  }).sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))

  let matches = scored.filter((p) => (p.matchScore ?? 0) >= 58 && (p.degree ?? 3) <= intent.maxDegree)
  if (matches.length === 0) {
    matches = scored
      .filter((p) => (p.degree ?? 3) <= intent.maxDegree)
      .slice(0, 5)
      .map((p, i) => ({
        ...p,
        matchScore: 72 - i * 4,
        matchReason: buildReason(intent.tags.slice(0, 1), 72 - i * 4, p.degree ?? 2),
      }))
  } else {
    matches = matches.slice(0, 10)
  }

  const matchedIds = matches.map((p) => p.id)
  const rest = scored.filter((p) => !matchedIds.includes(p.id))
  const people = [...matches, ...rest].map(withPersonValue)

  const attachNote =
    attachmentNames.length > 0
      ? `已参考附件 ${attachmentNames.slice(0, 2).join('、')}${attachmentNames.length > 2 ? ' 等' : ''}。`
      : ''

  const intentLine =
    attachmentNames.length > 0
      ? `${intent.summary}（${attachNote.slice(0, -1)}）`
      : intent.summary

  return {
    people,
    matchedIds,
    query: trimmed,
    source: 'mock',
    intent: intentLine,
    summary: `${attachNote}在 ${intent.maxDegree} 度人脉内找到 ${matches.length} 位匹配（演示数据）。仅显示关系层数，同意后可见引荐路径。`,
    message: `匹配完成 · ${matches.length} 位 · ${intent.maxDegree} 度内`,
  }
}

export function attachScores(people: Person[], query: string): Person[] {
  const intent = parseFindIntentLocal(query)
  const intentHay = [...intent.keywords, ...intent.tags]
  return people.map((p, i) => {
    if (p.matchScore != null) return p
    const labels: string[] = []
    const reach = mockReachForPerson(p.id, p.name, query, intent.maxDegree)
    const matchScore = Math.max(55, Math.min(92, scorePerson(p, query, intentHay, labels, reach.degree) - i))
    return withPersonValue({
      ...p,
      matchScore,
      degree: reach.degree,
      pathNames: reach.pathNames,
      matchReason: buildReason(labels, matchScore, reach.degree),
    })
  })
}