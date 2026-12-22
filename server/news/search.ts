import { resolveNewsConfig } from '@server/llm/config'
import { callProvider } from '@server/llm/provider'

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
type SearchMeta = Record<string, string | number | boolean | null>
type SearchResponse = {
  results?: Array<{
    title?: string
    url?: string
    snippet?: string
    summary?: string
    site_name?: string
    date?: string | null
    rerank_score?: number
  }>
}
async function searchDeepSeek(query: string, count: number, meta?: SearchMeta): Promise<NewsItem[] | null> {
  const { apiKey, root } = resolveNewsConfig()
  return callProvider<SearchResponse, NewsItem[]>(
    {
      url: root + '/v1/tools/search',
      apiKey,
      model: 'tool-search',
      timeoutMs: SEARCH_TIMEOUT_MS,
      purpose: 'news_search',
      systemPrompt: 'DeepSeek /v1/tools/search',
      userPrompt: query,
      meta: { ...meta, count },
      body: { query, count, need_content: false },
    },
    (data, info) => {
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
      info.results = items.length
      return { value: items, text: JSON.stringify(compactSearchLog(items)) }
    },
  )
}

function compactSearchLog(items: NewsItem[]) {
  return items.slice(0, 8).map((it) => ({ title: it.title, url: it.url, site: it.site }))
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
export async function searchIndustryNews(
  industry: string,
  opts: { days?: number; limit?: number; meta?: SearchMeta } = {},
) {
  const cfg = resolveNewsConfig()
  if (cfg.provider === 'off') return null
  const days = Math.max(1, Math.min(7, opts.days ?? 3))
  const limit = Math.max(3, Math.min(20, opts.limit ?? 8))
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10)
  const query = `${industry} 行业新闻 after:${since}`

  const raw = cfg.provider === 'mock' ? mockNews(query) : await searchDeepSeek(query, limit, opts.meta)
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
