import { loadStoredToken } from '@/lib/authStorage'
import type { FindPeopleResponse, SearchContext, SearchTurn } from '../types/person'

export async function findPeopleClient(
  query: string,
  context: SearchContext = {},
  history: SearchTurn[] = [],
): Promise<FindPeopleResponse> {
  const token = loadStoredToken()
  const headers: HeadersInit = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch('/api/find-people', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      query,
      attachmentNames: context.attachmentNames ?? [],
      history,
    }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `检索失败 (${res.status})`)
  }
  return (await res.json()) as FindPeopleResponse
}