import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { getUserCard, upsertUserCard } from '@server/profile/cardRepository'
import { mongoEnabled } from '@server/db/mongo'
import { defaultTagGroups, sanitizeTagGroups, type UserTagGroups } from '@/data/presetTags'

export const runtime = 'nodejs'

type CardBody = {
  displayName?: string
  role?: string
  bio?: string
  tagGroups?: UserTagGroups
  location?: string
  scene?: string
  image?: string
}

export async function GET(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const card = await getUserCard(user.id)
  if (!card) return NextResponse.json({ card: null })
  return NextResponse.json({ card })
}

export async function PUT(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as CardBody
  const tagGroups = body.tagGroups ? sanitizeTagGroups(body.tagGroups) : undefined
  const existing = await getUserCard(user.id)

  const card = await upsertUserCard({
    userId: user.id,
    displayName: (body.displayName ?? existing?.displayName ?? user.displayName).slice(0, 32),
    role: (body.role ?? existing?.role ?? '').slice(0, 80),
    bio: (body.bio ?? existing?.bio ?? '').slice(0, 280),
    tagGroups: tagGroups ?? existing?.tagGroups ?? defaultTagGroups(),
    location: (body.location ?? existing?.location ?? '').slice(0, 48),
    scene: (body.scene ?? existing?.scene ?? '').slice(0, 80),
    image: (body.image ?? existing?.image ?? '').slice(0, 512),
    updatedAt: new Date().toISOString(),
  })

  return NextResponse.json({ card })
}