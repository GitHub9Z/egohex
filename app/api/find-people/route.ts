import { NextResponse } from 'next/server'
import { userSearchHistory } from '@server/findPeople/conditions'
import { findPeople } from '@server/findPeople'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { saveSearch } from '@server/search/repository'
import { toClientPeople } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      query?: string
      history?: { role?: string; text?: string }[]
    }
    const token = bearerTokenFromRequest(req)
    const user = token ? await getUserByToken(token) : null
    const history = userSearchHistory(body.history)
    const query = typeof body.query === 'string' ? body.query.trim() : ''
    if (query.length > 2000) return NextResponse.json({ error: '搜索内容过长，请精简条件' }, { status: 400 })
    const result = await findPeople(query, user?.id ?? null, history)

    void saveSearch({
      userId: user?.id ?? null,
      query: history.length && result.conditions ? result.conditions.join('，') : result.query,
      matchedIds: result.matchedIds,
      intent: result.intent,
      summary: result.summary,
    })

    return NextResponse.json({ ...result, people: toClientPeople(result.people) })
  } catch (err) {
    const message = err instanceof Error ? err.message : '检索失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
