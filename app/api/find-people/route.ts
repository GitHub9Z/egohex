import { NextResponse } from 'next/server'
import { findPeople } from '@server/findPeople'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      query?: string
      attachmentNames?: string[]
    }
    const result = await findPeople(body.query ?? '', body.attachmentNames ?? [])
    return NextResponse.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : '检索失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}