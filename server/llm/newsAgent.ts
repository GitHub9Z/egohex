import { resolveLlmConfig } from './config'
import { recordLlmCall } from './logger'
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
 * 新闻检索工具：模型最多搜 2 次，再写正文。
 * 默认关闭 thinking（DeepSeek 默认会开，成本高）；设 LLM_THINKING=1 才启用。
 * 返回正文与工具实际返回过的新闻，调用方据此做链接白名单。
 */
export async function runNewsAgent(opts: {
  system: string
  user: string
  maxTokens?: number
  maxSearches?: number
  meta?: Record<string, string | number | boolean | null>
}): Promise<{ text: string; items: NewsItem[] } | null> {
  const thinkingOn = /^(1|true|yes|on)$/i.test(process.env.LLM_THINKING ?? '')
  const { apiKey, base, model } = resolveLlmConfig()
  if (!apiKey) {
    recordLlmCall({
      purpose: 'news_agent',
      model,
      status: 'skipped',
      durationMs: 0,
      systemPrompt: opts.system,
      userPrompt: opts.user,
      error: 'missing api key',
      meta: opts.meta,
    })
    return null
  }
  let maxSearches = opts.maxSearches ?? 2
  const items: NewsItem[] = []
  const seen = new Set<string>()
  const messages: ChatMessage[] = [
    { role: 'system', content: opts.system },
    { role: 'user', content: opts.user },
  ]

  for (let turn = 0; turn < 5; turn++) {
    const snap = promptSnapshot(messages)
    const started = Date.now()
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages,
        tools: [NEWS_TOOL],
        tool_choice: 'auto',
        thinking: { type: thinkingOn ? 'enabled' : 'disabled' },
        ...(thinkingOn
          ? { reasoning_effort: process.env.LLM_REASONING_EFFORT || 'low' }
          : {}),
        max_tokens: opts.maxTokens ?? 1800,
      }),
    })
    const rawBody = await res.text().catch(() => '')
    if (!res.ok) {
      recordLlmCall({
        purpose: 'news_agent',
        model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: snap.system,
        userPrompt: snap.user,
        responseText: rawBody,
        httpStatus: res.status,
        error: `http ${res.status}`,
        meta: { ...opts.meta, turn },
      })
      console.warn('[news-agent] chat failed', res.status, rawBody.slice(0, 200))
      return null
    }
    let data: {
      choices?: {
        message?: {
          content?: string | null
          reasoning_content?: string | null
          tool_calls?: ToolCall[]
        }
      }[]
    }
    try {
      data = JSON.parse(rawBody) as typeof data
    } catch {
      recordLlmCall({
        purpose: 'news_agent',
        model,
        status: 'error',
        durationMs: Date.now() - started,
        systemPrompt: snap.system,
        userPrompt: snap.user,
        responseText: rawBody,
        httpStatus: res.status,
        error: 'invalid json envelope',
        meta: { ...opts.meta, turn },
      })
      return null
    }
    const msg = data.choices?.[0]?.message
    if (!msg) {
      recordLlmCall({
        purpose: 'news_agent',
        model,
        status: 'empty',
        durationMs: Date.now() - started,
        systemPrompt: snap.system,
        userPrompt: snap.user,
        responseText: rawBody,
        httpStatus: res.status,
        meta: { ...opts.meta, turn },
      })
      return null
    }
    if (!msg.tool_calls?.length) {
      const text = (msg.content ?? '').trim()
      recordLlmCall({
        purpose: 'news_agent',
        model,
        status: text ? 'ok' : 'empty',
        durationMs: Date.now() - started,
        systemPrompt: snap.system,
        userPrompt: snap.user,
        responseText: msg.content ?? '',
        httpStatus: res.status,
        meta: { ...opts.meta, turn, final: true },
      })
      return text ? { text, items } : null
    }

    recordLlmCall({
      purpose: 'news_agent',
      model,
      status: 'ok',
      durationMs: Date.now() - started,
      systemPrompt: snap.system,
      userPrompt: snap.user,
      responseText: JSON.stringify({
        content: msg.content,
        tool_calls: msg.tool_calls.map((c) => ({
          name: c.function.name,
          arguments: c.function.arguments,
        })),
      }),
      httpStatus: res.status,
      meta: { ...opts.meta, turn, toolCalls: msg.tool_calls.length },
    })

    messages.push({
      role: 'assistant',
      content: msg.content ?? null,
      reasoning_content: msg.reasoning_content ?? null,
      tool_calls: msg.tool_calls,
    })

    for (const call of msg.tool_calls) {
      let content = '{"error":"unknown tool"}'
      if (call.function.name === 'search_news') {
        if (maxSearches <= 0) {
          content = '{"error":"搜索次数已用完，请直接根据已有素材写正文"}'
        } else {
          let args: { query?: string; days?: number; limit?: number } = {}
          try {
            args = JSON.parse(call.function.arguments || '{}')
          } catch {
            args = {}
          }
          const query = (args.query ?? '').trim().slice(0, 40)
          if (query) {
            maxSearches -= 1
            const found =
              (await searchIndustryNews(query, {
                days: Math.min(7, Math.max(1, Number(args.days) || 3)),
                limit: Math.min(8, Math.max(1, Number(args.limit) || 5)),
              })) ?? []
            for (const it of found) {
              if (seen.has(it.url)) continue
              seen.add(it.url)
              items.push(it)
            }
            content = JSON.stringify({ results: compact(found) })
          } else {
            content = '{"error":"query 不能为空"}'
          }
        }
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content })
    }
  }
  return null
}
