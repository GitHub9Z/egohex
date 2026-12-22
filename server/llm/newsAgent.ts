import { resolveLlmConfig } from './config'
import { callProvider, type Completion } from './provider'
import { searchIndustryNews, type NewsItem } from '@server/news/search'

type ToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } }
type AssistantMessage = {
  role: 'assistant'
  content: string | null
  reasoning_content?: string | null
  tool_calls?: ToolCall[]
}
type ToolMessage = { role: 'tool'; tool_call_id: string; content: string }
type ChatMessage = { role: 'system' | 'user'; content: string } | AssistantMessage | ToolMessage

const NEWS_TOOL = {
  type: 'function' as const,
  function: {
    name: 'search_news',
    description: '搜索最近几天的行业新闻，返回标题、站点、链接和摘要。需要引用真实新闻时使用。',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '搜索词，具体到行业/公司/事件，不超过 40 字' },
        days: { type: 'integer', description: '最近几天，1-7，默认 3' },
        limit: { type: 'integer', description: '返回条数，1-8，默认 5' },
      },
      required: ['query'],
    },
  },
}

function compact(items: NewsItem[]) {
  return items.map((it) => ({
    title: it.title,
    site: it.site,
    url: it.url,
    snippet: it.snippet.slice(0, 160),
    date: it.date,
  }))
}

function promptSnapshot(messages: ChatMessage[]): { system: string; user: string } {
  const system = messages.find((m) => m.role === 'system')
  const userParts = messages
    .filter((m) => m.role !== 'system')
    .map((m) => {
      if (m.role === 'tool') return `[tool ${m.tool_call_id}] ${m.content}`
      if (m.role === 'assistant') {
        const tools = m.tool_calls?.map((c) => c.function.name).join(',') ?? ''
        return `[assistant${tools ? ` tools=${tools}` : ''}] ${m.content ?? ''}`
      }
      return `[user] ${m.content}`
    })
  return {
    system: system && 'content' in system ? String(system.content) : '',
    user: userParts.join('\n\n').slice(0, 24_000),
  }
}

/**
 * 思考模式 + 新闻检索工具：模型最多搜 2 次，再写正文。
 * 返回正文与工具实际返回过的新闻，调用方据此做链接白名单。
 */
export async function runNewsAgent(opts: {
  system: string
  user: string
  maxTokens?: number
  maxSearches?: number
  meta?: Record<string, string | number | boolean | null>
}): Promise<{ text: string; items: NewsItem[] } | null> {
  const { apiKey, base, model } = resolveLlmConfig()
  const maxSearches = Math.min(2, Math.max(0, opts.maxSearches ?? 2))
  const queries = new Set<string>()
  const items: NewsItem[] = []
  const seen = new Set<string>()
  const messages: ChatMessage[] = [
    { role: 'system', content: opts.system },
    { role: 'user', content: opts.user },
  ]

  for (let turn = 0; turn <= maxSearches; turn++) {
    const snap = promptSnapshot(messages)
    const msg = await callProvider<Completion<AssistantMessage>, AssistantMessage>(
      {
        url: base + '/chat/completions',
        apiKey,
        model,
        timeoutMs: 60_000,
        purpose: 'news_agent',
        systemPrompt: snap.system,
        userPrompt: snap.user,
        meta: { ...opts.meta, turn },
        body: {
          model,
          messages,
          ...(queries.size < maxSearches ? { tools: [NEWS_TOOL], tool_choice: 'auto' } : {}),
          thinking: { type: 'enabled' },
          reasoning_effort: process.env.LLM_REASONING_EFFORT || 'low',
          max_tokens: opts.maxTokens ?? 1800,
        },
      },
      (data, meta) => {
        const message = data?.choices?.[0]?.message
        if (!message?.tool_calls?.length) {
          meta.final = true
          return { value: message?.content?.trim() ? message : null, text: message?.content ?? '' }
        }
        meta.toolCalls = message.tool_calls.length
        return {
          value: message,
          text: JSON.stringify({
            content: message.content,
            tool_calls: message.tool_calls.map((c) => ({
              name: c.function.name,
              arguments: c.function.arguments,
            })),
          }),
        }
      },
    )
    if (!msg) return null
    if (!msg.tool_calls?.length) return { text: msg.content!.trim(), items }

    messages.push({
      role: 'assistant',
      content: msg.content ?? null,
      reasoning_content: msg.reasoning_content ?? null,
      tool_calls: msg.tool_calls,
    })

    // 工具失败即结束。只有成功取得新素材才继续生成。
    if (msg.tool_calls.length > maxSearches - queries.size) return null
    for (const call of msg.tool_calls) {
      if (call.function.name !== 'search_news') return null
      let args: { query?: string; days?: number; limit?: number }
      try {
        args = JSON.parse(call.function.arguments)
      } catch {
        return null
      }
      if (typeof args?.query !== 'string') return null
      const query = args.query.trim().slice(0, 40)
      const key = query.toLowerCase().replace(/\s+/g, '')
      if (!key || queries.has(key)) return null
      queries.add(key)
      const found = await searchIndustryNews(query, {
        meta: { ...opts.meta, turn },
        days: Math.min(7, Math.max(1, Number(args.days) || 3)),
        limit: Math.min(8, Math.max(1, Number(args.limit) || 5)),
      })
      if (!found?.length) return null
      for (const it of found) {
        if (seen.has(it.url)) continue
        seen.add(it.url)
        items.push(it)
      }
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify({ results: compact(found) }),
      })
    }
  }
  return null
}
