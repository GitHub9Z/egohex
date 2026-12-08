import { getDb, mongoEnabled } from '@server/db/mongo'
import { getValidAccessToken } from './oauth'

export type FeishuSpace = { spaceId: string; name: string }
export type FeishuChunkDoc = {
  userId: string
  spaceId: string
  docId: string
  title: string
  url: string
  content: string
  updatedAt: string
}

const API = 'https://open.feishu.cn/open-apis'

async function feishuGet<T>(path: string, accessToken: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  })
  const body = (await res.json().catch(() => ({}))) as { code?: number; msg?: string; data?: T }
  if (!res.ok || (body.code && body.code !== 0)) {
    throw new Error(body.msg || `飞书接口 HTTP ${res.status}`)
  }
  return body.data as T
}

async function chunksCol() {
  const db = await getDb()
  return db.collection<FeishuChunkDoc>('feishu_chunks')
}

export async function listSpaces(userId: string): Promise<FeishuSpace[]> {
  const token = await getValidAccessToken(userId)
  if (!token) throw new Error('飞书授权已失效，请重新连接')
  const data = await feishuGet<{ items?: { space_id: string; name: string }[] }>(
    '/wiki/v2/spaces?page_size=50',
    token.accessToken,
  )
  return (data?.items ?? []).map((s) => ({ spaceId: s.space_id, name: s.name }))
}

type WikiNode = { node_token: string; obj_token: string; obj_type: string; title: string }

async function listNodes(spaceId: string, accessToken: string, pageToken?: string): Promise<{ items: WikiNode[]; next?: string }> {
  const q = new URLSearchParams({ page_size: '50' })
  if (pageToken) q.set('page_token', pageToken)
  const data = await feishuGet<{ items?: WikiNode[]; has_more?: boolean; page_token?: string }>(
    `/wiki/v2/spaces/${encodeURIComponent(spaceId)}/nodes?${q}`,
    accessToken,
  )
  return { items: data?.items ?? [], next: data?.has_more ? data.page_token : undefined }
}

async function fetchDocText(token: string, objType: string, accessToken: string): Promise<string> {
  try {
    if (objType === 'docx') {
      const data = await feishuGet<{ content?: string }>(
        `/docx/v1/documents/${encodeURIComponent(token)}/raw_content`,
        accessToken,
      )
      return data?.content ?? ''
    }
    if (objType === 'doc') {
      const data = await feishuGet<{ content?: string }>(
        `/doc/v2/${encodeURIComponent(token)}/raw_content`,
        accessToken,
      )
      return data?.content ?? ''
    }
  } catch {
    return ''
  }
  return ''
}

function splitChunks(text: string, size = 700): string[] {
  const clean = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
  if (!clean) return []
  const out: string[] = []
  for (let i = 0; i < clean.length; i += size) out.push(clean.slice(i, i + size))
  return out
}

/** 同步一个 Wiki 空间到本地片段表；返回文档数与片段数 */
export async function syncSpace(userId: string, spaceId: string, spaceName: string): Promise<{ docs: number; chunks: number }> {
  if (!mongoEnabled()) throw new Error('未启用数据库')
  const token = await getValidAccessToken(userId)
  if (!token) throw new Error('飞书授权已失效，请重新连接')
  const col = await chunksCol()
  await col.deleteMany({ userId, spaceId })

  let docs = 0
  let chunks = 0
  let pageToken: string | undefined
  do {
    const page = await listNodes(spaceId, token.accessToken, pageToken)
    for (const node of page.items) {
      if (node.obj_type !== 'docx' && node.obj_type !== 'doc') continue
      const text = await fetchDocText(node.obj_token, node.obj_type, token.accessToken)
      if (!text.trim()) continue
      docs += 1
      const rows = splitChunks(text).map((content) => ({
        userId,
        spaceId,
        docId: node.obj_token,
        title: node.title || '未命名文档',
        url: `https://feishu.cn/wiki/${node.node_token}`,
        content,
        updatedAt: new Date().toISOString(),
      }))
      if (rows.length) {
        await col.insertMany(rows)
        chunks += rows.length
      }
    }
    pageToken = page.next
  } while (pageToken)

  const db = await getDb()
  await db.collection('feishu_grants').updateOne(
    { userId },
    { $set: { spaceId, spaceName, syncedAt: new Date().toISOString() } },
  )
  return { docs, chunks }
}

/** 极简检索：关键词命中计分，取前 N 个片段 */
export async function searchChunks(userId: string, query: string, limit = 5): Promise<FeishuChunkDoc[]> {
  if (!mongoEnabled()) return []
  const col = await chunksCol()
  const rows = await col.find({ userId }).sort({ updatedAt: -1 }).limit(400).toArray()
  if (!rows.length) return []
  const words = query
    .toLowerCase()
    .split(/[\s,，。！？!?、；;:：/\\|]+/)
    .filter((w) => w.length >= 2)
    .slice(0, 8)
  if (!words.length) return rows.slice(0, limit)
  const scored = rows
    .map((row) => {
      const text = `${row.title}\n${row.content}`.toLowerCase()
      const score = words.reduce((sum, w) => sum + (text.includes(w) ? 1 : 0), 0)
      return { row, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((x) => x.row)
}

export async function countChunks(userId: string): Promise<number> {
  if (!mongoEnabled()) return 0
  return (await chunksCol()).countDocuments({ userId })
}
