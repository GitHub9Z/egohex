import type { ClientNotification } from '@/types/notification'
import type { Person } from '@/types/person'
import type { ClientComment, ClientPost, CreatePostInput, FeedMode, PostType } from '@/types/post'
import type { MyProfileSummary, ProfileView } from '@/types/profileView'
import { api, ApiError } from './http'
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

function xhrPutToOss(url: string, blob: Blob, contentType: string, onProgress?: UploadProgress) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.timeout = 5 * 60 * 1000
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
        return
      }
      reject(new Error(`OSS 上传失败 (${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('无法直连 OSS，请检查存储桶 CORS 配置'))
    xhr.ontimeout = () => reject(new Error('OSS 上传超时'))
    xhr.send(blob)
  })
}

async function directUpload(
  blob: Blob,
  kind: 'post' | 'video',
  contentType: string,
  onProgress?: UploadProgress,
) {
  const ticket = await api<{ id: string; uploadUrl: string; contentType: string }>('/api/uploads/direct', {
    body: { kind, contentType, size: blob.size },
  })
  await xhrPutToOss(ticket.uploadUrl, blob, ticket.contentType, onProgress)
  return api<{ id: string; url: string; width?: number; height?: number }>('/api/uploads/direct/complete', {
    body: { id: ticket.id },
  })
}

function videoContentType(file: File): 'video/mp4' | 'video/webm' {
  const type = file.type.toLowerCase()
  if (type === 'video/webm' || /\.webm$/i.test(file.name)) return 'video/webm'
  return 'video/mp4'
}

/** 图片在浏览器内转成 WebP，既减少流量也顺手去掉 EXIF/GPS；失败时走旧服务端处理 */
async function normalizeImage(file: File): Promise<{ blob: Blob; contentType: string } | null> {
  if (file.type === 'image/gif') return { blob: file, contentType: 'image/gif' }
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82))
    return blob ? { blob, contentType: 'image/webp' } : null
  } catch {
    return null
  }
}

export async function uploadImage(file: File, kind: UploadKind, onProgress?: UploadProgress) {
  if (kind !== 'post') {
    try {
      return await xhrUpload(file, kind, onProgress)
    } catch {
      return fallbackUpload(file, kind)
    }
  }
  let sent = false
  try {
    const prepared = await normalizeImage(file)
    if (!prepared) return await xhrUpload(file, kind, onProgress)
    return await directUpload(prepared.blob, 'post', prepared.contentType, (progress) => {
      if (progress > 0) sent = true
      onProgress?.(progress)
    })
  } catch (e) {
    if (sent) throw e
    if (e instanceof ApiError && e.status !== 503) throw e
    try {
      return await xhrUpload(file, kind, onProgress)
    } catch {
      return fallbackUpload(file, kind)
    }
  }
}

export async function uploadVideo(file: File, onProgress?: UploadProgress) {
  let sent = false
  try {
    return await directUpload(file, 'video', videoContentType(file), (progress) => {
      if (progress > 0) sent = true
      onProgress?.(progress)
    })
  } catch (e) {
    // 直传还没开始时才回退旧链路；已经传过文件时不能重传，否则会出现第二个 100%
    if (sent) throw e
    // 认证/大小/类型等业务错误直接返回，不回退重复上传
    if (e instanceof ApiError && e.status !== 503) throw e
    try {
      return await xhrUpload(file, 'video', onProgress)
    } catch {
      return fallbackUpload(file, 'video')
    }
  }
}

export const fetchProfile = (id: string) => api<ProfileView>(`/api/users/${encodeURIComponent(id)}`)

export const fetchMyProfileSummary = () => api<MyProfileSummary>('/api/profile/summary')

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
  industryId?: string | null
}) {
  const q = new URLSearchParams({ mode: params.mode })
  if (params.author) q.set('author', params.author)
  if (params.type && params.type !== 'all') q.set('type', params.type)
  if (params.open) q.set('open', '1')
  if (params.cursor) q.set('cursor', params.cursor)
  if (params.industryId) q.set('industryId', params.industryId)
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
  api(`/api/posts/${encodeURIComponent(id)}/share`, { method: 'POST' })

export const setPostLiked = (id: string, liked: boolean) =>
  api(`/api/posts/${encodeURIComponent(id)}/like`, { method: liked ? 'POST' : 'DELETE' })

export const addFindMatches = (id: string, userIds: string[]) =>
  api<{ added: string[] }>(`/api/posts/${encodeURIComponent(id)}/find-matches`, {
    body: { userIds },
  })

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

export const markNotificationsRead = () => api('/api/notifications/read', { method: 'POST' })

export const fetchSearchHistory = () =>
  api<{ queries: string[] }>('/api/search/history').then((d) => d.queries)

export const deleteSearchHistory = (query: string) =>
  api('/api/search/history', { method: 'DELETE', body: { query } })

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

export type FeedPreferences = { industries: string[]; hiddenPosts: string[] }
export const getFeedPreferences = () => api<FeedPreferences>('/api/feed/preferences')
export const updateFeedPreferences = (industries: string[], restore: boolean, postId?: string) =>
  api<FeedPreferences>('/api/feed/preferences', { body: { industries, restore, postId } })
