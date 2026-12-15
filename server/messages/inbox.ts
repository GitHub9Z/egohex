import type { Inbox, InboxItem } from '@/types/messages'
import { mongoEnabled } from '@server/db/mongo'
import { latestPendingFriend, pendingFriendCount } from '@server/network/friendRequests'
import { toClientDmThread } from '@server/sanitize/clientFacing'
import { listNotifications, unreadNotificationCount } from '@server/social/notifications'
import { listInboxThreads, unreadDmCount } from './repository'

export async function getInboxUnreadCount(userId: string) {
  const [direct, notifications, friends] = await Promise.all([
    unreadDmCount(userId), unreadNotificationCount(userId), pendingFriendCount(userId),
  ])
  return direct + notifications + friends
}

export async function getInbox(userId: string): Promise<Inbox> {
  const [threads, notices, notifications, latest, friends] = await Promise.all([
    listInboxThreads(userId),
    mongoEnabled() ? listNotifications(userId, 1) : [],
    unreadNotificationCount(userId),
    latestPendingFriend(userId),
    pendingFriendCount(userId),
  ])
  const items: InboxItem[] = [
    { kind: 'notification', latest: notices[0] ?? null, unreadCount: notifications },
    { kind: 'friend_request', latest, unreadCount: friends },
    ...threads.map((thread) => ({ kind: 'direct' as const, ...toClientDmThread(thread) })),
  ]
  return { items, unreadCount: items.reduce((total, item) => total + item.unreadCount, 0) }
}
