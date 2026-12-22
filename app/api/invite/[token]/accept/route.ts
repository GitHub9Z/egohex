import { awardConnection, awardInvite } from '@server/pet/rewards'
import { NextResponse } from 'next/server'
import { getInvite } from '@server/invite/repository'
import { areDirectFriends } from '@server/messages/requests'
import { settlePendingFriendRequestsBetween } from '@server/network/friendRequests'
import { connectUsers } from '@server/network/repository'
import { recordCareerEvent } from '@server/career'
import { listNetworkPeople } from '@server/network/people'
import { toClientPeople } from '@server/sanitize/clientFacing'
import { isBlockedEitherWay } from '@server/social/blocks'
import { followUser } from '@server/social/follows'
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
    await awardConnection(invite.inviterUserId, user.id)

    if (!alreadyFriends) {
      await awardInvite(invite.inviterUserId, user.id).catch(e => console.error('[star] invite', e))
      // 与好友申请通过一致：直接好友 + 双向关注
      await Promise.all([
        followUser(invite.inviterUserId, user.id, { silent: true }).catch(() => {}),
        followUser(user.id, invite.inviterUserId, { silent: true }).catch(() => {}),
      ])
      void settlePendingFriendRequestsBetween(invite.inviterUserId, user.id).catch(() => {})
      void recordCareerEvent(invite.inviterUserId, 'invite', invite.token).catch(() => {})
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
