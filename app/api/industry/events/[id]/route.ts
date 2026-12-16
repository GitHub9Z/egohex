import { NextResponse } from 'next/server'
import { getIndustryEventDetail } from '@server/industry/events'
import { optionalUser, requireMongo } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const detail = await getIndustryEventDetail((await ctx.params).id, viewer?.id ?? null)
    if (!detail) return NextResponse.json({ error: '事件不存在' }, { status: 404 })
    return NextResponse.json({ event: detail })
  } catch {
    return NextResponse.json({ error: '加载失败' }, { status: 500 })
  }
}
