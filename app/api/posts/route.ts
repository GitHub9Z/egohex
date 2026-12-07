import { NextResponse } from 'next/server'
import { createPost } from '@server/social/posts'
import type { CreatePostInput } from '@/types/post'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const post = await createPost(user.id, await readJson<CreatePostInput>(req))
    return NextResponse.json({ post })
  } catch (e) {
    return errorResponse(e)
  }
}
