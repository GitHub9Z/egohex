import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { getUserCard, upsertUserCard } from '@server/profile/cardRepository'
import { mongoEnabled } from '@server/db/mongo'
import { syncTagMeta, bumpTagLevel } from '@/lib/tagMeta'
import { tagMetaKey, type TagItemLevel, TAG_LEVEL_MAX } from '@/types/tagMeta'
import type { TagCategory } from '@/data/presetTags'
import { isPresetTag } from '@/data/presetTags'

export const runtime = 'nodejs'

type Body = {
  category?: TagCategory
  tag?: string
}

export async function POST(req: Request) {
  if (!mongoEnabled()) {
    return NextResponse.json({ error: 'MongoDB 未配置' }, { status: 503 })
  }
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as Body
  const category = body.category
  const tag = body.tag?.trim()
  if (!category || !tag || !isPresetTag(category, tag)) {
    return NextResponse.json({ error: '无效标签' }, { status: 400 })
  }

  const existing = await getUserCard(user.id)
  if (!existing?.tagGroups[category]?.includes(tag)) {
    return NextResponse.json({ error: '标签不在名片中' }, { status: 400 })
  }

  const tagMeta = syncTagMeta(existing.tagGroups, existing.tagMeta ?? {})
  const key = tagMetaKey(category, tag)
  const current = tagMeta[key]!
  if (current.level >= TAG_LEVEL_MAX) {
    return NextResponse.json({ error: '已达最高等级', tagMeta }, { status: 400 })
  }

  tagMeta[key] = bumpTagLevel(current)

  const card = await upsertUserCard({
    ...existing,
    tagMeta,
    updatedAt: new Date().toISOString(),
  })

  return NextResponse.json({
    tagMeta: card.tagMeta,
    level: tagMeta[key]!.level as TagItemLevel,
  })
}