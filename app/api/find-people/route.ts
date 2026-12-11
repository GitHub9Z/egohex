import { NextResponse } from 'next/server'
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
      attachmentNames?: string[]
      history?: { role?: string; text?: string }[]
    }
    const token = bearerTokenFromRequest(req)
    const user = token ? await getUserByToken(token) : null
    const history = Array.isArray(body.history)
      ? body.history
          .filter((t) => t && (t.role === 'user' || t.role === 'assistant') && typeof t.text === 'string')
          .slice(-8)
          .map((t) => ({ role: t.role as 'user' | 'assistant', text: t.text!.slice(0, 500) }))
      : []
    const result = await findPeople(body.query ?? '', body.attachmentNames ?? [], user?.id ?? null, history)

    void saveSearch({
      userId: user?.id ?? null,
      query: result.query,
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