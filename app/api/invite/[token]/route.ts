import { NextResponse } from 'next/server'
import { getInvite } from '@server/invite/repository'

export const runtime = 'nodejs'

type Params = { params: Promise<{ token: string }> }

export async function GET(_req: Request, { params }: Params) {
  const { token } = await params
  const invite = await getInvite(token)
  if (!invite) return NextResponse.json({ error: '邀请无效' }, { status: 404 })
  return NextResponse.json({
    inviterName: invite.inviterName,
    token: invite.token,
  })
}