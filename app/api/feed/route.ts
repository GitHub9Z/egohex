import { NextResponse } from 'next/server'
import { startIndustryWorker } from '@server/industry/ingestBlog'
import { collections } from '@server/social/posts/store'
import { hydratePosts } from '@server/social/posts/hydrate'
import { listFeed } from '@server/social/posts'
import type { FeedMode, PostType } from '@/types/post'
import { errorResponse, optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    requireMongo()
    startIndustryWorker()
    const viewer = await optionalUser(req)
    const url = new URL(req.url)
    const tracking = url.searchParams.get('processing')
    if (tracking) {
      if (!viewer) return NextResponse.json({ pending: false })
      const { posts } = await collections()
      const doc = await posts.findOne({ id: tracking, authorId: viewer.id, deletedAt: { $exists: false } })
      if (!doc) return NextResponse.json({ pending: false })
      if (doc.industryWork && ['pending', 'running', 'retry'].includes(doc.industryWork.status)) {
        return NextResponse.json({ pending: true })
      }
      const [post] = await hydratePosts([doc], viewer.id)
      return NextResponse.json({ pending: false, post })
    }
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
