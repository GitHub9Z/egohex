/** 阿里云百炼 / DashScope 文本向量；未配置时返回 null，搜索自动回退关键词 */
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
