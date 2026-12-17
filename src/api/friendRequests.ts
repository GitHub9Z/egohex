import { api } from './http'

export type FriendRequestItem = {
  id: string
  note: string
  status: 'pending' | 'accepted' | 'rejected' | 'expired'
  createdAt: string
  direction: 'incoming' | 'outgoing'
  referral?: boolean
  referralPath?: { id: string; name: string; image: string }[]
  referralApprovedIds?: string[]
  referralWaitingId?: string
  person: { id: string; name: string; image: string; role: string }
}

export const fetchFriendRequests = () =>
  api<{ requests: FriendRequestItem[] }>('/api/friend-requests').then((d) => d.requests)

export const sendFriendRequest = (toUserId: string, note?: string) =>
  api('/api/friend-requests', { body: { toUserId, note } })

export const respondFriendRequest = (id: string, action: 'accept' | 'reject') =>
  api(`/api/friend-requests/${encodeURIComponent(id)}`, { body: { action } })

export const withdrawFriendRequest = (id: string) =>
  api(`/api/friend-requests/${encodeURIComponent(id)}`, { method: 'DELETE' })
