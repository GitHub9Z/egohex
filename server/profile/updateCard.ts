import { findUserById, syncUserDisplayName } from '@server/auth/store'
import { getUserCard, upsertUserCard, type UserCardDoc } from '@server/profile/cardRepository'
import { filterOwnedUploadUrls, type UploadKind } from '@server/uploads/store'
import { defaultTagGroups, sanitizeTagGroups, type UserTagGroups } from '@/data/presetTags'
import { pickProfileExtras, sanitizeProfileExtras } from '@/lib/profileExtras'
import { syncTagMeta } from '@/lib/tagMeta'
import type { ProfileExtras } from '@/types/profileExtras'
import { resolveValuePanelStyle } from '@/types/valuePanelStyle'
import { normalizeRegion } from '@/lib/userRegion'
import { toClientUserCard } from '@server/sanitize/clientFacing'
import { matchProfileToFindPosts } from '@server/search/postEmbeddings'
import { INDUSTRY_MODEL_VERSION, inferIndustry, isIndustryId } from '@/data/industryTaxonomy'
import { classifyIndustry } from '@server/industry/classify'

export type ProfileCardUpdate = {
  displayName?: string
  role?: string
  bio?: string
  tagGroups?: UserTagGroups
  country?: string
  province?: string
  location?: string
  scene?: string
  image?: string
  industryId?: string
  valuePanelStyle?: string
  extras?: Partial<ProfileExtras>
}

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

/** 网页和 AI Native 共用：字段清洗、图片归属、标签等级同步都在这里 */
export async function updateProfileCard(userId: string, body: ProfileCardUpdate) {
  const user = await findUserById(userId)
  if (!user) throw new Error('账号不存在')
  const tagGroups = body.tagGroups ? sanitizeTagGroups(body.tagGroups, { allowCustom: true }) : undefined
  const existing = await getUserCard(userId)
  const groups = tagGroups ?? existing?.tagGroups ?? defaultTagGroups()
  const tagMeta = syncTagMeta(groups, existing?.tagMeta)
  const extras = sanitizeProfileExtras({ ...pickProfileExtras(existing), ...(body.extras ?? {}) })
  const image = await resolveCardImage(userId, body.image, existing?.image, ['avatar'])
  extras.coverImage = await resolveCardImage(userId, extras.coverImage, existing?.coverImage, ['cover'])
  const region = normalizeRegion({
    country: body.country ?? existing?.country ?? '',
    province: body.province ?? existing?.province ?? '',
    location: body.location ?? existing?.location ?? '',
  })
  const role = (body.role ?? existing?.role ?? '').slice(0, 80)
  const manualIndustry = isIndustryId(body.industryId) ? body.industryId : null
  const keepManual = !manualIndustry && existing?.industrySource === 'manual' && isIndustryId(existing?.industryId)
  const inferred = manualIndustry || keepManual
    ? null
    : await classifyIndustry({
        role,
        bio: body.bio ?? existing?.bio ?? '',
        scene: body.scene ?? existing?.scene ?? '',
        tags: Object.values(groups).flat(),
      }).catch(() => inferIndustry({
        role,
        bio: body.bio ?? existing?.bio ?? '',
        scene: body.scene ?? existing?.scene ?? '',
        tags: Object.values(groups).flat(),
      }))
  const industryId = manualIndustry ?? (keepManual ? existing!.industryId! : inferred!.id)
  const industrySource = manualIndustry || keepManual ? 'manual' : 'auto'
  const industryConfidence = industrySource === 'manual' ? 1 : inferred!.confidence
  const industryReason = manualIndustry || keepManual ? existing?.industryReason : 'reason' in inferred! ? inferred.reason : '关键词匹配'

  const card: UserCardDoc = await upsertUserCard({
    userId,
    displayName: (body.displayName ?? existing?.displayName ?? user.displayName).slice(0, 32),
    role,
    bio: (body.bio ?? existing?.bio ?? '').slice(0, 3000),
    tagGroups: groups,
    tagMeta,
    country: region.country.slice(0, 32),
    province: region.province.slice(0, 32),
    location: region.location.slice(0, 32),
    scene: (body.scene ?? existing?.scene ?? '').slice(0, 80),
    image,
    industryId,
    industryConfidence,
    industrySource,
    industryReason,
    industryVersion: INDUSTRY_MODEL_VERSION,
    valuePanelStyle: resolveValuePanelStyle(body.valuePanelStyle ?? existing?.valuePanelStyle),
    ...extras,
    isPublicAccount: existing?.isPublicAccount ?? true,
    publicAccountEnabledAt: existing?.publicAccountEnabledAt,
    isAiPersona: existing?.isAiPersona,
    aiPersonaPrompt: existing?.aiPersonaPrompt,
    updatedAt: new Date().toISOString(),
  })
  if (card.displayName && card.displayName !== user.displayName) await syncUserDisplayName(userId, card.displayName)
  void matchProfileToFindPosts(userId).catch(() => {})
  return toClientUserCard(card)
}
