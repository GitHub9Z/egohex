/** 阿里云百炼 / DashScope 文本向量；未配置时返回 null，搜索自动回退关键词 */
import { createHash } from 'node:crypto'
import { recordLlmCall } from '@server/llm/logger'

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

export type EmbedOptions = {
  purpose?: string
  meta?: Record<string, string | number | boolean | null>
}

export async function embedTexts(texts: string[], options?: EmbedOptions): Promise<number[][] | null> {
  const purpose = options?.purpose ?? 'embedding'
  const c = cfg()
  if (!c || !texts.length) {
    recordLlmCall({
      purpose,
      model: c?.model ?? 'unconfigured',
      status: 'skipped',
      durationMs: 0,
      systemPrompt: 'embedding',
      userPrompt: '[embedding input omitted]',
      error: !c ? 'missing embedding config' : 'empty texts',
      meta: { ...options?.meta, textCount: texts.length },
    })
    return null
  }
  const started = Date.now()
  const preview = '[embedding input omitted]'
  try {
    const res = await fetch(`${c.base}/services/embeddings/text-embedding/text-embedding`, {
      method: 'POST',
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${c.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: c.model, input: { texts } }),
    })
    const rawBody = await res.text().catch(() => '')
    if (!res.ok) {
      console.error('[embedding] http', res.status)
      recordLlmCall({
        purpose,
        model: c.model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: 'embedding',
        userPrompt: preview,
        responseText: '[embedding response omitted]',
        httpStatus: res.status,
        error: `http ${res.status}`,
        meta: { ...options?.meta, textCount: texts.length },
      })
      return null
    }
    let data: {
      output?: { embeddings?: { text_index: number; embedding: number[] }[] }
    }
    try {
      data = JSON.parse(rawBody) as typeof data
    } catch {
      recordLlmCall({
        purpose,
        model: c.model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: 'embedding',
        userPrompt: preview,
        responseText: '[embedding response omitted]',
        httpStatus: res.status,
        error: 'invalid json envelope',
        meta: { ...options?.meta, textCount: texts.length },
      })
      return null
    }
    const rows = data.output?.embeddings
    if (!rows?.length) {
      recordLlmCall({
        purpose,
        model: c.model,
        status: 'empty',
        durationMs: Date.now() - started,
        systemPrompt: 'embedding',
        userPrompt: preview,
        responseText: '[embedding response omitted]',
        httpStatus: res.status,
        meta: { ...options?.meta, textCount: texts.length },
      })
      return null
    }
    const vectors = rows.sort((a, b) => a.text_index - b.text_index).map((r) => r.embedding)
    recordLlmCall({
      purpose,
      model: c.model,
      status: 'ok',
      durationMs: Date.now() - started,
      systemPrompt: 'embedding',
      userPrompt: preview,
      responseText: `vectors=${vectors.length} dims=${vectors[0]?.length ?? 0}`,
      httpStatus: res.status,
      meta: {
        ...options?.meta,
        textCount: texts.length,
        vectorCount: vectors.length,
        dims: vectors[0]?.length ?? 0,
      },
    })
    return vectors
  } catch (e) {
    console.error('[embedding] failed', e)
    recordLlmCall({
      purpose,
      model: c.model,
      status: 'error',
      durationMs: Date.now() - started,
      systemPrompt: 'embedding',
      userPrompt: preview,
      error: e instanceof Error ? e.message : 'request failed',
      meta: { ...options?.meta, textCount: texts.length },
    })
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
