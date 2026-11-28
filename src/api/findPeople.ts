import { mockFindPeople } from '../lib/rankPeople'
import type { FindPeopleResponse, SearchContext } from '../types/person'

/** 演示环境：意图解析、人脉度数、引荐路径、打分均为 mock（理念参考 egomax） */
export async function findPeopleClient(
  query: string,
  context: SearchContext = {},
): Promise<FindPeopleResponse> {
  return mockFindPeople(query, context.attachmentNames ?? [])
}