import { NextResponse } from 'next/server'
import { errorResponse, requireUser } from '@server/http'
import { listMyAccounts } from '@server/auth/service'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    const user = await requireUser(req)
    return NextResponse.json({ accounts: await listMyAccounts(user.id), currentId: user.id })
  } catch (e) {
    return errorResponse(e)
  }
}
