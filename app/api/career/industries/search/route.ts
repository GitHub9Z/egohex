import { NextResponse } from 'next/server'
import { clientIp, optionalUser } from '@server/http'
import { INDUSTRY_QUERY_MAX, semanticIndustrySearch } from '@server/industry/search'
import { rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, INDUSTRY_QUERY_MAX)
  if (!q) return NextResponse.json({ mode: 'keyword', hits: [] })
  try {
    const viewer = await optionalUser(req).catch(() => null)
    if (!(await rateLimit(`industry-search:${viewer?.id ?? clientIp(req)}`, 60, 60_000))) {
      return NextResponse.json({ mode: 'keyword', hits: [] }, { status: 429 })
    }
    const hits = await semanticIndustrySearch(q)
    return NextResponse.json(hits ? { mode: 'semantic', hits } : { mode: 'keyword', hits: [] })
  } catch {
    return NextResponse.json({ mode: 'keyword', hits: [] })
  }
}
