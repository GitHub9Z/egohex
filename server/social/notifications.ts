import { MESSAGE_COLLECTION } from '@server/db/messageStore'
import { randomUUID } from 'node:crypto'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { getUserCardsByIds } from '@server/profile/cardRepository'
import { findUserById } from '@server/auth/store'
import { sendPushToUser } from '@server/push/send'
import type { ClientNotification, NotificationType } from '@/types/notification'

type NotificationDoc = {
  kind: 'notification'
  id: string
  userId: string
  type: NotificationType
  actorId?: string
  /** 标签名、博客标题等简短上下文 */
  text?: string
  amount?: number
  link?: string
  readAt?: string
  createdAt: string
}

async function col() {
  const db = await getDb()
  return db.collection<NotificationDoc>(MESSAGE_COLLECTION)
}

async function actorName(actorId?: string): Promise<string> {
  if (!actorId) return ''
  const map = await getUserCardsByIds([actorId])
  const card = map.get(actorId)
  if (card?.displayName?.trim()) return card.displayName.trim()
  return (await findUserById(actorId))?.displayName?.trim() || '有人'
}

/** 推送只发需要及时处理的事件；点赞、关注只进站内通知，避免打扰 */
function pushCopy(type: NotificationType, name: string, n: Omit<NotificationDoc, 'kind' | 'id' | 'createdAt'>) {
  switch (type) {
    case 'friend_request':
      return { title: name, body: n.text || '想加你为好友' }
    case 'friend_accepted':
      return { title: name, body: n.text || '通过了你的好友申请' }
    case 'unlock':
      return { title: '有人解锁了与你的联系', body: `${name} 已成为你的直接好友，可以私信了` }
    case 'income':
      return { title: 'EHC 到账', body: `你获得了 ${n.amount ?? 0} EHC 分成` }
    case 'invite_joined':
      return { title: '邀请成功', body: `${name} 通过你的邀请加入了 EgoHex` }
    case 'tag_upgraded':
      return { title: '标签认证通过', body: `你的「${n.text ?? ''}」已升级` }
    case 'post_comment':
      return { title: `${name} 评论了你`, body: n.text ?? '' }
    case 'dm_request':
      return { title: `${name} 想和你聊聊`, body: n.text ?? '你收到一条消息请求' }
    default:
      return null
  }
}

/** 通知是附带效果，失败只记日志，绝不影响主流程 */
export async function notify(n: Omit<NotificationDoc, 'kind' | 'id' | 'createdAt'>): Promise<void> {
  if (!mongoEnabled() || !n.userId || n.userId === n.actorId) return
  try {
    // Requests already have a message of their own. Only deliver their push.
    if (n.type !== 'friend_request' && n.type !== 'dm_request') {
      await (await col()).insertOne({ ...n, kind: 'notification', id: randomUUID(), createdAt: new Date().toISOString() })
    }
    const copy = pushCopy(n.type, await actorName(n.actorId), n)
    if (copy) {
      await sendPushToUser(n.userId, {
        ...copy,
        url: n.link || '/notifications',
        tag: `n-${n.type}-${n.actorId ?? ''}`,
      })
    }
  } catch (e) {
    console.warn('[notify] failed', n.type, e)
  }
}

export async function listNotifications(userId: string, limit = 50): Promise<ClientNotification[]> {
  const rows = await (await col()).find({ kind: 'notification', userId }).sort({ createdAt: -1 }).limit(limit).toArray()
  const actorIds = [...new Set(rows.map((r) => r.actorId).filter((x): x is string => Boolean(x)))]
  const cards = await getUserCardsByIds(actorIds)
  return rows.map((r) => {
    const card = r.actorId ? cards.get(r.actorId) : undefined
    return {
      id: r.id,
      type: r.type,
      actor: r.actorId
        ? { id: r.actorId, name: card?.displayName?.trim() || '用户', image: card?.image ?? '' }
        : null,
      text: r.text ?? '',
      amount: r.amount ?? null,
      link: r.link ?? null,
      read: Boolean(r.readAt),
      createdAt: r.createdAt,
    }
  })
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  return (await col()).countDocuments({ kind: 'notification', userId, readAt: { $exists: false } })
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  await (await col()).updateMany(
    { kind: 'notification', userId, readAt: { $exists: false } },
    { $set: { readAt: new Date().toISOString() } },
  )
}
