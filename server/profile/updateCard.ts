import { findUserById, syncUserDisplayName } from '@server/auth/store'
import { getUserCard, upsertUserCard, type UserCardDoc } from '@server/profile/cardRepository'
import { filterOwnedUploadUrls, type UploadKind } from '@server/uploads/store'
import { pickProfileExtras, sanitizeProfileExtras } from '@/lib/profileExtras'
import type { ProfileExtras } from '@/types/profileExtras'
import { cardIndustryText } from '@/lib/cardIndustryText'
import { normalizeRegion } from '@/lib/userRegion'
import { toClientUserCard } from '@server/sanitize/clientFacing'
import { matchProfileToFindPosts } from '@server/search/postEmbeddings'
import { INDUSTRY_MODEL_VERSION, inferIndustry, isIndustryId } from '@/data/industryTaxonomy'
import { classifyIndustry } from '@server/industry/classify'

export type ProfileCardUpdate = {
  displayName?: string
  bio?: string
  country?: string
  province?: string
  location?: string
  image?: string
  industryId?: string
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

/** 网页和 AI Native 共用：字段清洗、图片归属都在这里 */
export async function updateProfileCard(userId: string, body: ProfileCardUpdate) {
  const user = await findUserById(userId)
  if (!user) throw new Error('账号不存在')
  const existing = await getUserCard(userId)
  const extras = sanitizeProfileExtras({ ...pickProfileExtras(existing), ...(body.extras ?? {}) })
  const image = await resolveCardImage(userId, body.image, existing?.image, ['avatar'])
  extras.coverImage = await resolveCardImage(userId, extras.coverImage, existing?.coverImage, ['cover'])
  const region = normalizeRegion({
    country: body.country ?? existing?.country ?? '',
    province: body.province ?? existing?.province ?? '',
    location: body.location ?? existing?.location ?? '',
  })
  const industryInput = cardIndustryText({
    displayName: body.displayName ?? existing?.displayName ?? user.displayName,
    bio: body.bio ?? existing?.bio ?? '',
    country: region.country,
    province: region.province,
    location: region.location,
  })
  const manualIndustry = isIndustryId(body.industryId) ? body.industryId : null
  const keepManual = !manualIndustry && existing?.industrySource === 'manual' && isIndustryId(existing?.industryId)
  const inferred = manualIndustry || keepManual
    ? null
    : await classifyIndustry(industryInput).catch(() =>
        inferIndustry({ bio: industryInput.bio }),
      )
  const industryId = manualIndustry ?? (keepManual ? existing!.industryId! : inferred!.id)
  const industrySource = manualIndustry || keepManual ? 'manual' : 'auto'
  const industryConfidence = industrySource === 'manual' ? 1 : inferred!.confidence
  const industryReason = manualIndustry || keepManual ? existing?.industryReason : 'reason' in inferred! ? inferred.reason : '关键词匹配'

  const card: UserCardDoc = await upsertUserCard({
    userId,
    displayName: (body.displayName ?? existing?.displayName ?? user.displayName).slice(0, 32),
    bio: (body.bio ?? existing?.bio ?? '').slice(0, 3000),
    country: region.country.slice(0, 32),
    province: region.province.slice(0, 32),
    location: region.location.slice(0, 32),
    image,
    industryId,
    industryConfidence,
    industrySource,
    industryReason,
    industryVersion: INDUSTRY_MODEL_VERSION,
    ...extras,
    isPublicAccount: existing?.isPublicAccount ?? true,
    publicAccountEnabledAt: existing?.publicAccountEnabledAt,
    badges: existing?.badges,
    updatedAt: new Date().toISOString(),
  })
  if (card.displayName && card.displayName !== user.displayName) await syncUserDisplayName(userId, card.displayName)
  void matchProfileToFindPosts(userId).catch(() => {})
  return toClientUserCard(card)
}