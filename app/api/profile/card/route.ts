import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { getUserCard, upsertUserCard } from '@server/profile/cardRepository'
import { mongoEnabled } from '@server/db/mongo'
import { defaultTagGroups, sanitizeTagGroups, type UserTagGroups } from '@/data/presetTags'
import { syncTagMeta } from '@/lib/tagMeta'
import { resolveValuePanelStyle } from '@/types/valuePanelStyle'
import { normalizeRegion } from '@/lib/userRegion'
import { toClientUserCard } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

type CardBody = {
  displayName?: string
  role?: string
  bio?: string
  tagGroups?: UserTagGroups
  country?: string
  province?: string
  location?: string
  scene?: string
  image?: string
  valuePanelStyle?: string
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
  return NextResponse.json({ card: toClientUserCard(card) })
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

  const groups = tagGroups ?? existing?.tagGroups ?? defaultTagGroups()
  const tagMeta = syncTagMeta(groups, existing?.tagMeta)

  const region = normalizeRegion({
    country: body.country ?? existing?.country ?? '',
    province: body.province ?? existing?.province ?? '',
    location: body.location ?? existing?.location ?? '',
  })

  const card = await upsertUserCard({
    userId: user.id,
    displayName: (body.displayName ?? existing?.displayName ?? user.displayName).slice(0, 32),
    role: (body.role ?? existing?.role ?? '').slice(0, 80),
    bio: (body.bio ?? existing?.bio ?? '').slice(0, 280),
    tagGroups: groups,
    tagMeta,
    country: region.country.slice(0, 32),
    province: region.province.slice(0, 32),
    location: region.location.slice(0, 32),
    scene: (body.scene ?? existing?.scene ?? '').slice(0, 80),
    image: (body.image ?? existing?.image ?? '').slice(0, 512),
    valuePanelStyle: resolveValuePanelStyle(body.valuePanelStyle ?? existing?.valuePanelStyle),
    isPublicAccount: existing?.isPublicAccount,
    publicAccountEnabledAt: existing?.publicAccountEnabledAt,
    isAiPersona: existing?.isAiPersona,
    aiPersonaPrompt: existing?.aiPersonaPrompt,
    updatedAt: new Date().toISOString(),
  })

  return NextResponse.json({ card: toClientUserCard(card) })
}