import type { DmIncomingRequest } from '@/types/messages'
import type { ClientNotification } from '@/types/notification'
import type { Person } from '@/types/person'
import type { ClientComment, ClientPost, CreatePostInput, FeedMode, PostType } from '@/types/post'
import type { LedgerItem, ProfileView } from '@/types/profileView'
import { api } from './http'
import { loadStoredToken } from '@/lib/authStorage'

export type UploadKind = 'avatar' | 'cover' | 'post' | 'video'

export type UploadProgress = (percent: number) => void

function xhrUpload(file: File, kind: UploadKind, onProgress?: UploadProgress) {
  return new Promise<{ id: string; url: string; width?: number; height?: number }>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/uploads')
    const token = loadStoredToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress?.(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      let data: { id?: string; url?: string; width?: number; height?: number; error?: string } = {}
      try {
        data = JSON.parse(xhr.responseText) as typeof data
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) {
        onProgress?.(100)
        resolve({ id: data.id ?? '', url: data.url, width: data.width, height: data.height })
      } else {
        reject(new Error(data.error || `上传失败 (${xhr.status})`))
      }
    }
    xhr.onerror = () => reject(new Error('网络中断，上传失败'))
    xhr.timeout = 5 * 60 * 1000
    xhr.ontimeout = () => reject(new Error('上传超时，请检查网络后重试'))
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    xhr.send(form)
  })
}

function fallbackUpload(file: File, kind: UploadKind) {
  const form = new FormData()
  form.append('file', file)
  form.append('kind', kind)
  return api<{ id: string; url: string; width?: number; height?: number }>('/api/uploads', { form })
}

export async function uploadImage(file: File, kind: UploadKind, onProgress?: UploadProgress) {
  try {
    return await xhrUpload(file, kind, onProgress)
  } catch {
    // 某些 WKWebView/代理对 XHR 的 multipart 上传不兼容，回退到 fetch
    return fallbackUpload(file, kind)
  }
}

export async function uploadVideo(file: File, onProgress?: UploadProgress) {
  let uploaded = false
  try {
    return await xhrUpload(file, 'video', (progress) => {
      if (progress >= 100) uploaded = true
      onProgress?.(progress)
    })
  } catch (e) {
    // 文件已经传完却失败，通常是服务端处理/代理超时；不要用 fetch 再传一遍
    if (uploaded) throw e
    return fallbackUpload(file, 'video')
  }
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

export type PrecheckResult = {
  level: 'none' | 'low' | 'medium' | 'high'
  similarity: number
  postId?: string
}

export const precheckPost = (body: string) =>
  api<PrecheckResult>('/api/posts/precheck', { body: { body } })

export const fetchPost = (id: string) =>
  api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}`).then((d) => d.post)

export const updatePostRemote = (
  id: string,
  input: { body: string; format: 'text' | 'markdown' | 'html'; images?: string[]; visibility?: 'public' | 'friends' },
) => api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })

export const repostPost = (id: string, body: string) => api<{ post: ClientPost }>(`/api/posts/${encodeURIComponent(id)}/repost`, { body: { body } })

export const deletePost = (id: string) => api(`/api/posts/${encodeURIComponent(id)}`, { method: 'DELETE' })

export const recordPostShare = (id: string) =>
  api<{ influence: number }>(`/api/posts/${encodeURIComponent(id)}/share`, { method: 'POST' })

export const setPostLiked = (id: string, liked: boolean) =>
  api<{ influence?: number }>(`/api/posts/${encodeURIComponent(id)}/like`, { method: liked ? 'POST' : 'DELETE' })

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
