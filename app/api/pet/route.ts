import { NextResponse } from 'next/server'
import { errorResponse, readJson, requireMongo, requireUser } from '@server/http'
import { getUserPet, saveUserPet } from '@server/pet/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    return NextResponse.json({ userId: user.id, ...await getUserPet(user.id) })
  } catch (e) {
    return errorResponse(e)
  }
}

async function changePet(req: Request, purchase: boolean) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ pet: unknown; userId: string; expectedPrice: unknown; adoptionPrice: unknown }>(req)
    // A queued outfit change must never follow the browser to another account.
    if (body.userId !== user.id) {
      return NextResponse.json({ error: '账号已切换，请刷新后重试' }, { status: 409 })
    }
    const payment = purchase ? { expectedPrice: body.expectedPrice, adoptionPrice: body.adoptionPrice } : undefined
    return NextResponse.json(await saveUserPet(user.id, body.pet, payment))
  } catch (e) {
    return errorResponse(e)
  }
}

export function PUT(req: Request) {
  return changePet(req, false)
}

export function POST(req: Request) {
  return changePet(req, true)
}
