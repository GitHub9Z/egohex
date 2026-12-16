import { NextResponse } from 'next/server'
import { userByApiKey } from '@server/apiKeys/store'
import { createPost, parsePostCreatedAt } from '@server/social/posts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bearer(req: Request): string {
  const auth = req.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') ?? '').trim()
}

export async function POST(req: Request) {
  const auth = await userByApiKey(bearer(req))
  if (!auth) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as {
    title?: string
    body?: string
    visibility?: 'public' | 'friends'
    format?: 'text' | 'markdown' | 'html'
    source?: string
    images?: string[]
    video?: { url?: string }
    /** ISO 8601，指定发帖时间（造数回填）；也可用 publishedAt */
    createdAt?: string
    publishedAt?: string
  }
  const text = String(body.body ?? '').trim()
  const source = String(body.source ?? '').trim().slice(0, 40)
  const format = body.format === 'markdown' || body.format === 'html' ? body.format : body.format === 'text' ? 'text' : null
  if (!text) return NextResponse.json({ error: 'body 不能为空' }, { status: 400 })
  if (!['WORKBUDDY', 'DOUBAO', 'CLAUDE_CODE', 'CHATGPT', 'CURSOR'].includes(source)) {
    return NextResponse.json({ error: 'source 必须为 WORKBUDDY / DOUBAO / CLAUDE_CODE / CHATGPT / CURSOR' }, { status: 400 })
  }
  if (!format) return NextResponse.json({ error: 'format 必填：text / markdown / html' }, { status: 400 })

  const rawAt = body.createdAt ?? body.publishedAt
  let createdAt: string | undefined
  if (rawAt != null && String(rawAt).trim()) {
    const parsed = parsePostCreatedAt(rawAt)
    if (!parsed) {
      return NextResponse.json(
        { error: 'createdAt/publishedAt 须为 ISO 时间，且在 2000-01-01 至现在+1小时之间' },
        { status: 400 },
      )
    }
    createdAt = parsed
  }

  try {
    const post = await createPost(auth.userId, {
      type: 'note',
      title: String(body.title ?? '').trim().slice(0, 80),
      body: text,
      format,
      images: Array.isArray(body.images) ? body.images : [],
      ...(body.video?.url ? { video: { url: String(body.video.url) } } : {}),
      visibility: body.visibility === 'friends' ? 'friends' : 'public',
    }, { automation: { kind: 'api', source }, allowExternalImages: true, ...(createdAt ? { createdAt } : {}) })
    return NextResponse.json({ id: post.id, url: `/p/${post.id}`, createdAt: post.createdAt })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : '发布失败' }, { status: 400 })
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, X-API-Key, Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    },
  })
}
