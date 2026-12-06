import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { draftAiMessage, generateAiPersonaReply } from '@server/messages/aiDmReply'
import {
  getPeerSummary,
  insertDirectMessage,
  listThreadMessages,
  markThreadRead,
  sendDirectMessage,
} from '@server/messages/repository'
import { getUserCard } from '@server/profile/cardRepository'
import { notifyUserDmPush } from '@server/push/send'
import { toClientDmPeer } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ peerId: string }> }

export async function GET(req: Request, ctx: RouteContext) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const { peerId } = await ctx.params
  try {
    const peer = await getPeerSummary(user.id, peerId)
    if (!peer) {
      return NextResponse.json(
        { error: '对方还不是你的直接好友，请先解锁引荐或邀请成为好友后再私信' },
        { status: 403 },
      )
    }

    const messages = await listThreadMessages(user.id, peerId)
    await markThreadRead(user.id, peerId)
    return NextResponse.json({ peer: toClientDmPeer(peer), messages })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载对话失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(req: Request, ctx: RouteContext) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const { peerId } = await ctx.params
  const body = (await req.json().catch(() => ({}))) as { body?: string }

  try {
    const message = await sendDirectMessage(user.id, peerId, body.body ?? '')
    const [peerCard, senderCard] = await Promise.all([getUserCard(peerId), getUserCard(user.id)])
    const senderName =
      (senderCard?.displayName || user.displayName || '用户').trim() || '用户'
    void notifyUserDmPush(peerId, {
      fromName: senderName,
      body: message.body,
      peerId: user.id,
    })

    let reply = null as Awaited<ReturnType<typeof insertDirectMessage>> | null
    if (peerCard?.isAiPersona) {
      const text = await generateAiPersonaReply(user.id, peerId, message.body)
      if (text) {
        const low = user.id < peerId ? user.id : peerId
        const high = user.id < peerId ? peerId : user.id
        reply = await insertDirectMessage(draftAiMessage(peerId, { userLow: low, userHigh: high }, text))
        const aiName = (peerCard.displayName || '对方').trim() || '对方'
        void notifyUserDmPush(user.id, {
          fromName: aiName,
          body: text,
          peerId,
        })
      }
    }
    return NextResponse.json({ message, reply })
  } catch (e) {
    const message = e instanceof Error ? e.message : '发送失败'
    const status = message.includes('直接好友') ? 403 : 400
    return NextResponse.json({ error: message }, { status })
  }
}