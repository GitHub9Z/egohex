import { loadStoredToken } from '@/lib/authStorage'
import { mockFindPeople } from '../lib/rankPeople'
import type { FindPeopleResponse, SearchContext } from '../types/person'

const preferMock = process.env.NEXT_PUBLIC_FIND_MOCK === 'true'

/** 优先走 Next API（Mongo 记录检索历史）；可设 NEXT_PUBLIC_FIND_MOCK=true 仅用本地 mock */
export async function findPeopleClient(
  query: string,
  context: SearchContext = {},
): Promise<FindPeopleResponse> {
  if (preferMock) return mockFindPeople(query, context.attachmentNames ?? [])

  const token = loadStoredToken()
  const headers: HeadersInit = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  try {
    const res = await fetch('/api/find-people', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query,
        attachmentNames: context.attachmentNames ?? [],
      }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(body.error || `检索失败 (${res.status})`)
    }
    return (await res.json()) as FindPeopleResponse
  } catch (err) {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[findPeople] API failed, using mock', err)
      return mockFindPeople(query, context.attachmentNames ?? [])
    }
    throw err
  }
}