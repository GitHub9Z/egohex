import { NextResponse } from 'next/server'
import { searchPostsForSearch } from '@server/social/posts'
import { errorResponse, optionalUser, readJson, requireMongo } from '@server/http'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const body = await readJson<{ query?: string }>(req)
    return NextResponse.json({ posts: await searchPostsForSearch(body.query ?? '', viewer?.id ?? null) })
  } catch (e) {
    return errorResponse(e)
  }
}
