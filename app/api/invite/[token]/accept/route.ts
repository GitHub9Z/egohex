import { NextResponse } from 'next/server'
import { getInvite } from '@server/invite/repository'
import { areDirectFriends } from '@server/messages/requests'
import { connectUsers } from '@server/network/repository'
import { recordCareerEvent } from '@server/career'
import { listNetworkPeople } from '@server/network/people'
import { toClientPeople } from '@server/sanitize/clientFacing'
import { isBlockedEitherWay } from '@server/social/blocks'
import { notify } from '@server/social/notifications'
import { errorResponse, fail, requireUser } from '@server/http'

export const runtime = 'nodejs'

type Params = { params: Promise<{ token: string }> }

export async function POST(req: Request, { params }: Params) {
  try {
    const user = await requireUser(req)
    const { token: inviteToken } = await params
    const invite = await getInvite(inviteToken)
    if (!invite) fail(404, '邀请无效')
    if (invite.inviterUserId === user.id) fail(400, '这是你自己的邀请链接', { selfInvite: true })
    if (await isBlockedEitherWay(user.id, invite.inviterUserId)) fail(403, '当前无法建立联系')

    const alreadyFriends = await areDirectFriends(invite.inviterUserId, user.id)
    await connectUsers(invite.inviterUserId, user.id, invite.token)
    void recordCareerEvent(invite.inviterUserId, 'invite', invite.token).catch(() => {})
    if (!alreadyFriends) {
      void notify({
        userId: invite.inviterUserId,
        type: 'invite_joined',
        actorId: user.id,
        link: `/u/${encodeURIComponent(user.id)}`,
      })
    }
    const people = await listNetworkPeople(user.id)
    return NextResponse.json({
      ok: true,
      alreadyFriends,
      inviterUserId: invite.inviterUserId,
      inviterName: invite.inviterName,
      people: toClientPeople(people),
    })
  } catch (e) {
    return errorResponse(e)
  }
}
