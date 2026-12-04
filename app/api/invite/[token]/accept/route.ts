import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { getInvite } from '@server/invite/repository'
import { connectUsers } from '@server/network/repository'
import { listNetworkPeople } from '@server/network/people'
import { toClientPeople } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

type Params = { params: Promise<{ token: string }> }

export async function POST(req: Request, { params }: Params) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const { token: inviteToken } = await params
  const invite = await getInvite(inviteToken)
  if (!invite) return NextResponse.json({ error: '邀请无效' }, { status: 404 })
  if (invite.inviterUserId === user.id) {
    return NextResponse.json({ error: '不能接受自己的邀请' }, { status: 400 })
  }

  try {
    await connectUsers(invite.inviterUserId, user.id, invite.token)
    const people = await listNetworkPeople(user.id)
    return NextResponse.json({
      ok: true,
      inviterUserId: invite.inviterUserId,
      inviterName: invite.inviterName,
      people: toClientPeople(people),
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : '建立人脉失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
