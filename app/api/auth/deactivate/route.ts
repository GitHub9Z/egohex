import { NextResponse } from 'next/server'
import { errorResponse, requireUser } from '@server/http'
import { deactivateAccount } from '@server/auth/service'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const user = await requireUser(req)
    await deactivateAccount(user.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
