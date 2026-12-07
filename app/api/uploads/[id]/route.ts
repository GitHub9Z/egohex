import { readUpload } from '@server/uploads/store'
import { mongoEnabled } from '@server/db/mongo'

export const runtime = 'nodejs'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  if (!mongoEnabled()) return new Response('Not found', { status: 404 })
  const { id } = await ctx.params
  const data = await readUpload(id)
  if (!data) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(data), {
    headers: {
      'Content-Type': 'image/webp',
      // 文件名是随机 id，内容不会变，可以长期缓存
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
