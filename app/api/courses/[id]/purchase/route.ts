import { NextResponse } from 'next/server'
import { purchaseCourse } from '@server/courses'
import { errorResponse, requireMongo, requireUser } from '@server/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ course: await purchaseCourse((await ctx.params).id, user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}
