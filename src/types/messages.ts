import type { ClientNotification } from './notification'

/**
 * open：好友或已接受消息请求，可正常私信
 * none：还没有联系，可以发一条消息请求
 * outgoing_pending：我发出的请求，等对方处理
 * incoming_pending：对方发来的请求，等我接受
 * blocked：任一方屏蔽了对方
 */
export type DmAccess = 'open' | 'none' | 'outgoing_pending' | 'incoming_pending' | 'blocked'

export type DmPeer = {
  peerId: string
  name: string
  role: string
  image: string
}

export type DmThread = DmPeer & {
  lastBody: string
  lastAt: string | null
  unreadCount: number
  access: DmAccess
}

export type DmMessage = {
  id: string
  senderId: string
  body: string
  createdAt: string
  /** AI 代聊生成的回复，需要在气泡上标注 */
  ai?: boolean
}

export type InboxGroup =
  | { kind: 'notification'; unreadCount: number; latest: ClientNotification | null }
  | {
      kind: 'friend_request'
      unreadCount: number
      latest: { name: string; note: string; referral: boolean; createdAt: string } | null
    }

export type InboxThread = { kind: 'direct' } & DmThread
export type InboxItem = InboxGroup | InboxThread
export type Inbox = { items: InboxItem[]; unreadCount: number }
