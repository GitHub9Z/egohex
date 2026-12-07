import { resolveNewsConfig } from '@server/llm/config'

export type NewsItem = {
  title: string
  url: string
  snippet: string
  site: string
  /** 发布日期（ISO），未知为 null */
  date: string | null
  score: number
}

const SEARCH_TIMEOUT_MS = 12_000

/**
 * 调 DeepSeek 自研搜索：POST /v1/tools/search。
 * 返回结构化结果，正文默认不取（need_content=false），省流量也省 token。
 */
async function searchDeepSeek(query: string, count: number): Promise<NewsItem[] | null> {
  const { apiKey, root } = resolveNewsConfig()
  if (!apiKey) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS)
  try {
    const res = await fetch(`${root}/v1/tools/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, count, need_content: false }),
      signal: controller.signal,
    })
    if (!res.ok) {
      console.warn('[news] search failed', res.status)
      return null
    }
    const data = (await res.json()) as {
      results?: Array<{
        title?: string
        url?: string
        snippet?: string
        summary?: string
        site_name?: string | null
        date?: string | null
        rerank_score?: number
      }>
    }
    const items: NewsItem[] = []
    for (const r of data.results ?? []) {
      const url = (r.url ?? '').trim()
      const title = (r.title ?? '').trim()
      if (!url || !title) continue
      if (!/^https?:\/\//i.test(url)) continue
      items.push({
        title,
        url,
        snippet: (r.snippet || r.summary || '').trim().slice(0, 240),
        site: (r.site_name || new URL(url).hostname).trim(),
        date: r.date ?? null,
        score: typeof r.rerank_score === 'number' ? r.rerank_score : 0,
      })
    }
    return items
  } catch (e) {
    console.warn('[news] search error', e instanceof Error ? e.message : e)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** 仅用于本地演示与冒烟测试：不联网，内容明显标注「演示」 */
function mockNews(query: string): NewsItem[] {
  const industry = query.replace(/\s*(行业)?新闻.*$/, '').trim() || '行业'
  const now = new Date().toISOString()
  return [
    {
      title: `${industry}：本周发布三项新规范（演示）`,
      url: 'https://example.com/demo-1',
      snippet: '用于本地演示的占位新闻，接入 DeepSeek 搜索后会替换为真实链接。',
      site: 'EgoHex 演示',
      date: now,
      score: 2,
    },
    {
      title: `${industry}：一家头部公司公布季度数据（演示）`,
      url: 'https://example.com/demo-2',
      snippet: '用于本地演示的占位新闻。',
      site: 'EgoHex 演示',
      date: now,
      score: 1.8,
    },
    {
      title: `${industry}：新工具进入测试阶段（演示）`,
      url: 'https://example.com/demo-3',
      snippet: '用于本地演示的占位新闻。',
      site: 'EgoHex 演示',
      date: now,
      score: 1.6,
    },
  ]
}

/**
 * 搜索某行业最近几天的新闻。
 * 用 after: 限定时间范围；结果按 rerank_score 过滤后再按标题去重。
 */
export async function searchIndustryNews(industry: string, opts: { days?: number; limit?: number } = {}) {
  const cfg = resolveNewsConfig()
  if (cfg.provider === 'off') return null
  const days = Math.max(1, Math.min(7, opts.days ?? 3))
  const limit = Math.max(3, Math.min(20, opts.limit ?? 8))
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
  const query = `${industry} 行业新闻 after:${since}`

  const raw = cfg.provider === 'mock' ? mockNews(query) : await searchDeepSeek(query, limit)
  if (!raw) return null

  const seen = new Set<string>()
  return raw
    .filter((it) => it.score >= 1.2 || cfg.provider === 'mock')
    .filter((it) => {
      const key = it.title.replace(/\s+/g, '')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 4)
}
