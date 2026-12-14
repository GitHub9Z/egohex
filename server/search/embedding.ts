/** 阿里云百炼 / DashScope 文本向量；未配置时返回 null，搜索自动回退关键词 */
import { createHash } from 'node:crypto'

function cfg() {
  const base = (process.env.EMBEDDING_BASE_URL ?? '').trim().replace(/\/+$/, '')
  const key = (process.env.EMBEDDING_API_KEY ?? '').trim()
  const model = (process.env.EMBEDDING_MODEL ?? 'qwen3.7-text-embedding').trim()
  if (!base || !key) return null
  return { base, key, model }
}

export function embeddingConfigured(): boolean {
  return cfg() !== null
}

export async function embedTexts(texts: string[]): Promise<number[][] | null> {
  const c = cfg()
  if (!c || !texts.length) return null
  try {
    const res = await fetch(`${c.base}/services/embeddings/text-embedding/text-embedding`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${c.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: c.model, input: { texts } }),
    })
    if (!res.ok) {
      console.error('[embedding] http', res.status, (await res.text().catch(() => '')).slice(0, 200))
      return null
    }
    const data = (await res.json()) as {
      output?: { embeddings?: { text_index: number; embedding: number[] }[] }
    }
    const rows = data.output?.embeddings
    if (!rows?.length) return null
    return rows.sort((a, b) => a.text_index - b.text_index).map((r) => r.embedding)
  } catch (e) {
    console.error('[embedding] failed', e)
    return null
  }
}


/** 向量索引版本：换模型或重建索引时显式提升，避免新旧向量混用 */
export function embeddingSpec(): { model: string; version: string } | null {
  const c = cfg()
  if (!c) return null
  const version = (process.env.EMBEDDING_INDEX_VERSION ?? 'v1').trim() || 'v1'
  return { model: c.model, version }
}

export function embeddingHash(text: string): string {
  const c = cfg()
  const version = (process.env.EMBEDDING_INDEX_VERSION ?? 'v1').trim() || 'v1'
  return createHash('sha1').update(`${c?.model ?? 'unconfigured'}|${version}|${text}`).digest('hex').slice(0, 24)
}
