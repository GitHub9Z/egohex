import { listNetworkPeople } from '@server/network/people'
import { rankPeopleInPool } from '@/lib/rankPeople'
import type { FindPeopleResponse } from '@/types/person'

/** 在登录用户的真实人脉中检索；未登录或无人脉时返回空结果 */
export async function findPeople(
  query: string,
  attachmentNames: string[] = [],
  userId: string | null = null,
): Promise<FindPeopleResponse> {
  const trimmed = query.trim()
  const pool = userId ? await listNetworkPeople(userId) : []

  if (!trimmed) {
    return {
      people: pool,
      matchedIds: [],
      query: trimmed,
      source: 'local',
      message: '请输入检索描述',
      summary: pool.length ? `当前人脉 ${pool.length} 人` : '暂无人脉，可先邀请好友加入',
    }
  }

  await new Promise((r) => setTimeout(r, 180))
  return rankPeopleInPool(pool, trimmed, attachmentNames)
}
