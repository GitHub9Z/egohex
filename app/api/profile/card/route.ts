import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { getUserCard } from '@server/profile/cardRepository'
import { toClientUserCard } from '@server/sanitize/clientFacing'
import { mongoEnabled } from '@server/db/mongo'
import { updateProfileCard, type ProfileCardUpdate } from '@server/profile/updateCard'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const card = await getUserCard(user.id)
  if (!card) return NextResponse.json({ card: null })
  return NextResponse.json({ card: toClientUserCard(card) })
}

export async function PUT(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as ProfileCardUpdate
  const card = await updateProfileCard(user.id, body)
  return NextResponse.json({ card })
}