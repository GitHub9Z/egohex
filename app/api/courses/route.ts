import { NextResponse } from 'next/server'
import { createCourse, listCourses } from '@server/courses'
import { errorResponse, optionalUser, readJson, requireMongo, requireUser } from '@server/http'
import type { CreateCourseInput } from '@/types/course'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    const query = new URL(req.url).searchParams
    const limit = Number(query.get('limit') ?? 20)
    return NextResponse.json(
      await listCourses(viewer?.id ?? null, {
        mine: query.get('mine') === '1',
        enrolled: query.get('enrolled') === '1',
        official: query.get('official') === '1',
        author: query.get('author')?.trim() || undefined,
        cursor: query.get('cursor')?.trim() || undefined,
        limit: Number.isFinite(limit) ? limit : 20,
      }),
    )
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const course = await createCourse(user.id, await readJson<CreateCourseInput>(req))
    return NextResponse.json({ course }, { status: 201 })
  } catch (e) {
    return errorResponse(e)
  }
}
