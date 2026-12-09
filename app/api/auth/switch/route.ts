import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireUser } from '@server/http'
import { switchAccount } from '@server/auth/service'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const user = await requireUser(req)
    const { accountId } = await readJson<{ accountId?: string }>(req)
    const result = await switchAccount(user.id, accountId ?? '')
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json(result)
  } catch (e) {
    return errorResponse(e)
  }
}
