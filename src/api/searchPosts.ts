import type { ClientPost } from '@/types/post'
import { api } from './http'

export const searchPostsClient = (query: string) =>
  api<{ posts: ClientPost[] }>('/api/search/posts', { body: { query } }).then((d) => d.posts)
