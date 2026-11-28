import { mockFindPeople } from '@/lib/rankPeople'
import type { FindPeopleResponse } from '@/types/person'
import { MOCK_PEOPLE } from '@/data/people'

/** 演示环境：API 与前端一致，全部为 mock（含「全网检索」阶段文案） */
export async function findPeople(
  query: string,
  attachmentNames: string[] = [],
): Promise<FindPeopleResponse> {
  const trimmed = query.trim()
  if (!trimmed) {
    return {
      people: MOCK_PEOPLE.map((p) => ({ ...p, source: 'mock' as const })),
      matchedIds: [],
      query: trimmed,
      source: 'mock',
      message: '请输入检索描述',
    }
  }

  await new Promise((r) => setTimeout(r, 280))
  return mockFindPeople(trimmed, attachmentNames)
}