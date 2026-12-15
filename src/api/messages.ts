import type { DmAccess, DmMessage, DmPeer, Inbox } from '@/types/messages'
import { api } from './http'

export const fetchInbox = () => api<Inbox>('/api/messages?view=inbox')

export const fetchInboxUnread = () =>
  api<{ unreadCount: number }>('/api/messages?count=1').then((data) => data.unreadCount)

export async function fetchDmThread(
  peerId: string,
): Promise<{ peer: DmPeer; messages: DmMessage[]; access: DmAccess }> {
  return api(`/api/messages/${encodeURIComponent(peerId)}`)
}

export async function sendDmMessage(
  peerId: string,
  body: string,
): Promise<{ message: DmMessage; reply: DmMessage | null; access: DmAccess }> {
  const data = await api<{ message: DmMessage; reply?: DmMessage | null; access: DmAccess }>(
    `/api/messages/${encodeURIComponent(peerId)}`,
    { body: { body } },
  )
  return { message: data.message, reply: data.reply ?? null, access: data.access }
}
