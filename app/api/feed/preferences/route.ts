import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'
import { changePreferences, readPreferences } from '@server/social/posts/preferences'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json(await readPreferences(user.id))
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json(await changePreferences(user.id, await readJson(req)))
  } catch (e) {
    return errorResponse(e)
  }
}
