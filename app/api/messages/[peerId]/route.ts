import { NextResponse } from 'next/server'
import { draftAiMessage, generateAiPersonaReply } from '@server/messages/aiDmReply'
import { getAgentConfig, isAgentPaused, pauseAgentForPeer } from '@server/agent/config'
import { cozeReply } from '@server/agent/coze'
import {
  getThreadPeer,
  insertDirectMessage,
  listThreadMessages,
  markThreadRead,
  sendDirectMessage,
} from '@server/messages/repository'
import { notifyDmRequest } from '@server/messages/requests'
import { getUserCard } from '@server/profile/cardRepository'
import { notifyUserDmPush } from '@server/push/send'
import { toClientDmPeer } from '@server/sanitize/clientFacing'
import { errorResponse, fail, readJson, requireUser } from '@server/http'

export const runtime = 'nodejs'

type RouteContext = { params: Promise<{ peerId: string }> }

export async function GET(req: Request, ctx: RouteContext) {
  try {
    const user = await requireUser(req)
    const { peerId } = await ctx.params
    const thread = await getThreadPeer(user.id, peerId)
    if (!thread) fail(404, '用户不存在')
    if (thread.access === 'blocked') {
      return NextResponse.json({ peer: toClientDmPeer(thread.peer), messages: [], access: 'blocked' })
    }
    const messages = await listThreadMessages(user.id, peerId)
    if (messages.length) await markThreadRead(user.id, peerId)
    return NextResponse.json({ peer: toClientDmPeer(thread.peer), messages, access: thread.access })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request, ctx: RouteContext) {
  try {
    const user = await requireUser(req)
    const { peerId } = await ctx.params
    const body = await readJson<{ body: string }>(req)
    const { message, isNewRequest } = await sendDirectMessage(user.id, peerId, String(body.body ?? ''))

    const [peerCard, senderCard] = await Promise.all([getUserCard(peerId), getUserCard(user.id)])
    const senderName = (senderCard?.displayName || user.displayName || '用户').trim() || '用户'
    if (isNewRequest) {
      void notifyDmRequest(user.id, peerId, message.body)
    } else {
      void notifyUserDmPush(peerId, { fromName: senderName, body: message.body, peerId: user.id })
    }

    // AI 人设只在已建立联系（好友 / 已接受请求）后回复
    let reply = null as Awaited<ReturnType<typeof insertDirectMessage>> | null
    if (peerCard?.isAiPersona && !isNewRequest) {
      const text = await generateAiPersonaReply(user.id, peerId, message.body)
      if (text) {
        const low = user.id < peerId ? user.id : peerId
        const high = user.id < peerId ? peerId : user.id
        reply = await insertDirectMessage(draftAiMessage(peerId, { userLow: low, userHigh: high }, text))
        const aiName = (peerCard.displayName || '对方').trim() || '对方'
        void notifyUserDmPush(user.id, { fromName: aiName, body: text, peerId })
      }
    }
    // 主人手动回复后，这个会话暂停 AI 代聊
    void pauseAgentForPeer(user.id, peerId).catch(() => {})

    let agentReply = null as Awaited<ReturnType<typeof insertDirectMessage>> | null
    if (!peerCard?.isAiPersona && !isNewRequest && !message.ai) {
      const [recipientAgent, senderAgent] = await Promise.all([
        getAgentConfig(peerId),
        getAgentConfig(user.id),
      ])
      // 双方都开 Agent 时不互相触发，避免机器人对刷
      if (recipientAgent?.enabled && !senderAgent?.enabled && !(await isAgentPaused(peerId, user.id))) {
        const history = await listThreadMessages(peerId, user.id, 10)
        const text = await cozeReply({
          botId: recipientAgent.botId,
          apiKey: recipientAgent.apiKey,
          userId: user.id,
          messages: history.map((m) => ({
            role: m.senderId === peerId ? ('assistant' as const) : ('user' as const),
            content: m.body,
          })),
        })
        if (text) {
          const low = user.id < peerId ? user.id : peerId
          const high = user.id < peerId ? peerId : user.id
          agentReply = await insertDirectMessage({
            ...draftAiMessage(peerId, { userLow: low, userHigh: high }, text),
            ai: true,
          })
          const ownerCard = await getUserCard(peerId)
          void notifyUserDmPush(user.id, {
            fromName: (ownerCard?.displayName || '对方').trim() || '对方',
            body: text,
            peerId,
          })
        }
      }
    }

    return NextResponse.json({
      message,
      reply: reply ?? agentReply,
      access: isNewRequest ? 'outgoing_pending' : 'open',
    })
  } catch (e) {
    return errorResponse(e)
  }
}
