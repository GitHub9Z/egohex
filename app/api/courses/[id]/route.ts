import { NextResponse } from 'next/server'
import { deleteCourse, getCourse, updateCourse } from '@server/courses'
import { errorResponse, optionalUser, readJson, requireMongo, requireUser } from '@server/http'
import type { CreateCourseInput } from '@/types/course'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const viewer = await optionalUser(req)
    return NextResponse.json({ course: await getCourse((await ctx.params).id, viewer?.id ?? null) })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const course = await updateCourse(
      (await ctx.params).id,
      user.id,
      await readJson<CreateCourseInput>(req),
    )
    return NextResponse.json({ course })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json(await deleteCourse((await ctx.params).id, user.id))
  } catch (e) {
    return errorResponse(e)
  }
}
