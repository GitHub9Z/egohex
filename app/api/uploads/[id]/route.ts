import { NextResponse } from 'next/server'
import { readUpload } from '@server/uploads/store'
import { mongoEnabled } from '@server/db/mongo'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  if (!mongoEnabled()) return new Response('Not found', { status: 404 })
  const { id } = await ctx.params
  const source = await readUpload(id)
  if (!source) return new Response('Not found', { status: 404 })
  if (source.redirect) {
    return NextResponse.redirect(source.redirect, {
      status: 302,
      headers: { 'Cache-Control': 'public, max-age=86400' },
    })
  }
  return new Response(new Uint8Array(source.data ?? Buffer.alloc(0)), {
    headers: {
      'Content-Type': 'image/webp',
      // 文件名是随机 id，内容不会变，可以长期缓存
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
