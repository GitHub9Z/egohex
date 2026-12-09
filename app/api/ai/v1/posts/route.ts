import { NextResponse } from 'next/server'
import { userByApiKey } from '@server/apiKeys/store'
import { createPost } from '@server/social/posts'
import { clientIp } from '@server/http'
import { MINUTE, rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bearer(req: Request): string {
  const auth = req.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') ?? '').trim()
}

export async function POST(req: Request) {
  if (!(await rateLimit(`ai-post:${clientIp(req)}`, 30, MINUTE))) {
    return NextResponse.json({ error: '请求过于频繁' }, { status: 429 })
  }
  const auth = await userByApiKey(bearer(req))
  if (!auth) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as {
    title?: string
    body?: string
    visibility?: 'public' | 'friends'
    tags?: { category?: string; tag?: string }[]
  }
  const text = String(body.body ?? '').trim()
  if (!text) return NextResponse.json({ error: 'body 不能为空' }, { status: 400 })

  try {
    const post = await createPost(auth.userId, {
      type: 'note',
      title: String(body.title ?? '').trim().slice(0, 80),
      body: text,
      visibility: body.visibility === 'friends' ? 'friends' : 'public',
      tags: body.tags as never,
    })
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
