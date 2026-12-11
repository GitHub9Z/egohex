import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken, syncUserDisplayName } from '@server/auth/store'
import { getUserCard, upsertUserCard } from '@server/profile/cardRepository'
import { mongoEnabled } from '@server/db/mongo'
import { filterOwnedUploadUrls, type UploadKind } from '@server/uploads/store'
import { defaultTagGroups, sanitizeTagGroups, type UserTagGroups } from '@/data/presetTags'
import { pickProfileExtras, sanitizeProfileExtras } from '@/lib/profileExtras'
import { syncTagMeta } from '@/lib/tagMeta'
import type { ProfileExtras } from '@/types/profileExtras'
import { resolveValuePanelStyle } from '@/types/valuePanelStyle'
import { normalizeRegion } from '@/lib/userRegion'
import { toClientUserCard } from '@server/sanitize/clientFacing'
import { matchProfileToFindPosts } from '@server/search/postEmbeddings'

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
  extras?: Partial<ProfileExtras>
}

/** 头像/封面只接受：本人上传的图、DiceBear 默认头像、或保持原值；其他外链一律丢弃 */
async function resolveCardImage(
  userId: string,
  next: string | undefined,
  current: string | undefined,
  kinds: UploadKind[],
): Promise<string> {
  const value = (next ?? current ?? '').trim().slice(0, 512)
  if (!value || value === current) return value
  if (value.startsWith('https://api.dicebear.com/')) return value
  const [owned] = await filterOwnedUploadUrls(userId, [value], kinds)
  return owned ?? current ?? ''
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
  const tagGroups = body.tagGroups ? sanitizeTagGroups(body.tagGroups, { allowCustom: true }) : undefined
  const existing = await getUserCard(user.id)

  const groups = tagGroups ?? existing?.tagGroups ?? defaultTagGroups()
  // 等级与认证只认库里的值，前端传来的 tagMeta 一律忽略，防止自己改等级
  const tagMeta = syncTagMeta(groups, existing?.tagMeta)

  const extras = sanitizeProfileExtras({ ...pickProfileExtras(existing), ...(body.extras ?? {}) })
  const image = await resolveCardImage(user.id, body.image, existing?.image, ['avatar'])
  extras.coverImage = await resolveCardImage(user.id, extras.coverImage, existing?.coverImage, ['cover'])

  const region = normalizeRegion({
    country: body.country ?? existing?.country ?? '',
    province: body.province ?? existing?.province ?? '',
    location: body.location ?? existing?.location ?? '',
  })

  const card = await upsertUserCard({
    userId: user.id,
    displayName: (body.displayName ?? existing?.displayName ?? user.displayName).slice(0, 32),
    role: (body.role ?? existing?.role ?? '').slice(0, 80),
    bio: (body.bio ?? existing?.bio ?? '').slice(0, 3000),
    tagGroups: groups,
    tagMeta,
    country: region.country.slice(0, 32),
    province: region.province.slice(0, 32),
    location: region.location.slice(0, 32),
    scene: (body.scene ?? existing?.scene ?? '').slice(0, 80),
    image,
    valuePanelStyle: resolveValuePanelStyle(body.valuePanelStyle ?? existing?.valuePanelStyle),
    ...extras,
    isPublicAccount: existing?.isPublicAccount ?? true,
    publicAccountEnabledAt: existing?.publicAccountEnabledAt,
    isAiPersona: existing?.isAiPersona,
    aiPersonaPrompt: existing?.aiPersonaPrompt,
    updatedAt: new Date().toISOString(),
  })

  if (card.displayName && card.displayName !== user.displayName) {
    await syncUserDisplayName(user.id, card.displayName)
  }
  void matchProfileToFindPosts(user.id).catch(() => {})

  return NextResponse.json({ card: toClientUserCard(card) })
}