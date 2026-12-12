import type { DmIncomingRequest } from '@/types/messages'
import type { ClientNotification } from '@/types/notification'
import type { Person } from '@/types/person'
import type { ClientComment, ClientPost, CreatePostInput, FeedMode, PostType } from '@/types/post'
import type { LedgerItem, ProfileView } from '@/types/profileView'
import { api } from './http'

export type UploadKind = 'avatar' | 'cover' | 'post' | 'video'

export function uploadImage(file: File, kind: UploadKind) {
  const form = new FormData()
  form.append('file', file)
  form.append('kind', kind)
  return api<{ id: string; url: string; width: number; height: number }>('/api/uploads', { form })
}

export function uploadVideo(file: File) {
  const form = new FormData()
  form.append('file', file)
  form.append('kind', 'video')
  return api<{ id: string; url: string }>('/api/uploads', { form })
}

export const fetchProfile = (id: string) => api<ProfileView>(`/api/users/${encodeURIComponent(id)}`)

export const followUser = (id: string, follow: boolean) =>
  api(`/api/users/${encodeURIComponent(id)}/follow`, { method: follow ? 'POST' : 'DELETE' })

export const fetchFollowList = (id: string, kind: 'followers' | 'following') =>
  api<{ people: Person[] }>(`/api/users/${encodeURIComponent(id)}/${kind}`).then((d) => d.people)

export const removeFriend = (id: string) =>
  api(`/api/users/${encodeURIComponent(id)}/connection`, { method: 'DELETE' })

export const setBlocked = (id: string, blocked: boolean) =>
  api(`/api/users/${encodeURIComponent(id)}/block`, { method: blocked ? 'POST' : 'DELETE' })

export const fetchBlockedPeople = () => api<{ people: Person[] }>('/api/blocks').then((d) => d.people)

export function fetchFeed(params: {
  mode: FeedMode
  author?: string
  type?: PostType | 'all'
  open?: boolean
  cursor?: string | null
}) {
  const q = new URLSearchParams({ mode: params.mode })
  if (params.author) q.set('author', params.author)
  if (params.type && params.type !== 'all') q.set('type', params.type)
  if (params.open) q.set('open', '1')
  if (params.cursor) q.set('cursor', params.cursor)
  return api<{ posts: ClientPost[]; nextCursor: string | null }>(`/api/feed?${q}`)
}

export const createPost = (input: CreatePostInput) =>
  api<{ post: ClientPost }>('/api/posts', { body: input }).then((d) => d.post)

export const fetchPost = (id: string) =>
  api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}`).then((d) => d.post)

export const updatePostRemote = (
  id: string,
  input: { body: string; format: 'text' | 'markdown' | 'html'; images?: string[]; visibility?: 'public' | 'friends' },
) => api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })

export const repostPost = (id: string, body: string) => api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}/repost`, { body: { body } })

export const deletePost = (id: string) => api(`/api/posts/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const setPostLiked = (id: string, liked: boolean) =>
  api(`/api/posts/${encodeURIComponent(id)}/like`, { method: liked ? 'POST' : 'DELETE' })

export const endorsePost = (id: string) =>
  api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}/endorse`, { method: 'POST' }).then(
    (d) => d.post,
  )

export const setServiceStatus = (id: string, status: 'open' | 'closed') =>
  api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}/service`, { body: { status } }).then(
    (d) => d.post,
  )

export const fetchComments = (postId: string) =>
  api<{ comments: ClientComment[] }>(`/api/posts/${encodeURIComponent(postId)}/comments`).then(
    (d) => d.comments,
  )

export const addComment = (postId: string, body: string, parentId?: string) =>
  api<{ comment: ClientComment }>(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    body: { body, parentId },
  }).then((d) => d.comment)

export const deleteComment = (postId: string, commentId: string) =>
  api(`/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
  })

export const fetchNotifications = () =>
  api<{ notifications: ClientNotification[] }>('/api/notifications').then((d) => d.notifications)

export const fetchUnreadCount = () =>
  api<{ unread: number }>('/api/notifications?count=1').then((d) => d.unread)

export const markNotificationsRead = () => api('/api/notifications/read', { method: 'POST' })

export const fetchLedger = () => api<{ balance: number; items: LedgerItem[] }>('/api/wallet/ledger')

export const fetchSearchHistory = () =>
  api<{ queries: string[] }>('/api/search/history').then((d) => d.queries)

export const deleteSearchHistory = (query: string) =>
  api('/api/search/history', { method: 'DELETE', body: { query } })

export const fetchDmRequests = () =>
  api<{ requests: DmIncomingRequest[] }>('/api/messages/requests').then((d) => d.requests)

export const respondDmRequest = (peerId: string, action: 'accept' | 'ignore') =>
  api(`/api/messages/requests/${encodeURIComponent(peerId)}`, { body: { action } })

export type PostReader = { id: string; name: string; image: string; role: string; readAt: string }

export const fetchPostReaders = (id: string) =>
  api<{ readers: PostReader[] }>(`/api/posts/${encodeURIComponent(id)}/readers`).then((d) => d.readers)

export const setCommentLiked = (postId: string, commentId: string) =>
  api<{ liked: boolean; likeCount: number }>(
    `/api/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/like`,
    { method: 'POST' },
  )
