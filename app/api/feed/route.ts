import { NextResponse } from 'next/server'
import { listFeed } from '@server/social/posts'
import type { FeedMode, PostType } from '@/types/post'
import { errorResponse, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const url = new URL(req.url)
    const modeRaw = url.searchParams.get('mode')
    const mode: FeedMode = modeRaw === 'following' || modeRaw === 'author' || modeRaw === 'industry' ? modeRaw : 'discover'
    const result = await listFeed({
      viewerId: viewer?.id ?? null,
      mode,
      authorId: url.searchParams.get('author') ?? undefined,
      type: (url.searchParams.get('type') as PostType | null) ?? undefined,
      serviceOpenOnly: url.searchParams.get('open') === '1',
      cursor: url.searchParams.get('cursor') ?? undefined,
      limit: Number(url.searchParams.get('limit')) || undefined,
      industryId: url.searchParams.get('industryId') ?? undefined,
    })
    return NextResponse.json(result)
  } catch (e) {
    return errorResponse(e)
  }
}
