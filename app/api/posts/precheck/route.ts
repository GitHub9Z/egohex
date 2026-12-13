import { NextResponse } from 'next/server'
import { readJson, errorResponse, requireMongo, requireUser } from '@server/http'
import { searchPostVectors } from '@server/search/postEmbeddings'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    await requireUser(req)
    const body = await readJson<{ body?: string }>(req)
    const text = String(body.body ?? '').trim()
    if (!text) return NextResponse.json({ level: 'none', similarity: 0 })
    const hits = await searchPostVectors(text, 3)
    const top = hits[0]
    if (!top) return NextResponse.json({ level: 'none', similarity: 0 })
    const level = top.similarity >= 0.92 ? 'high' : top.similarity >= 0.84 ? 'medium' : 'low'
    return NextResponse.json({
      level,
      similarity: top.similarity,
      postId: top.postId,
    })
  } catch (e) {
    return errorResponse(e)
  }
}
