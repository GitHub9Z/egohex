import { awardIntro, profileReady } from '@server/pet/intro'
import { findUserById, syncUserDisplayName } from '@server/auth/store'
import { getUserCard, upsertUserCard, type UserCardDoc } from '@server/profile/cardRepository'
import { filterOwnedUploadUrls, type UploadKind } from '@server/uploads/store'
import { pickProfileExtras, sanitizeProfileExtras } from '@/lib/profileExtras'
import type { ProfileExtras } from '@/types/profileExtras'
import { cardIndustryFingerprint, cardIndustryText } from '@/lib/cardIndustryText'
import { normalizeRegion } from '@/lib/userRegion'
import { toClientUserCard } from '@server/sanitize/clientFacing'
import { matchProfileToFindPosts } from '@server/search/postEmbeddings'
import { INDUSTRY_MODEL_VERSION, isIndustryId, isLeafIndustry } from '@/data/industryTaxonomy'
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
  const nextBio = body.bio ?? existing?.bio ?? ''
  const industryFields = {
    bio: nextBio,
    country: region.country,
    province: region.province,
    location: region.location,
  }
  const industryInput = cardIndustryText(industryFields)
  const textChanged =
    !existing ||
    cardIndustryFingerprint(existing) !== cardIndustryFingerprint(industryFields)
  // 用户行业只落叶子节点；父级不可手选、也不可沿用旧的自动结果
  const manualIndustry =
    isIndustryId(body.industryId) && isLeafIndustry(body.industryId) ? body.industryId : null
  const keepManual =
    !manualIndustry &&
    existing?.industrySource === 'manual' &&
    isIndustryId(existing?.industryId) &&
    isLeafIndustry(existing.industryId)
  // 仅改名/头像等：简介与地区未变且模型版本未变则不重判；版本 bump 必须再判
  const versionStale = existing?.industryVersion !== INDUSTRY_MODEL_VERSION || existing?.industryReason === '语义判断不可用'
  const keepAuto =
    !manualIndustry &&
    !keepManual &&
    !textChanged &&
    !versionStale &&
    isIndustryId(existing?.industryId) &&
    isLeafIndustry(existing.industryId)
  const inferred =
    manualIndustry || keepManual || keepAuto
      ? null
      : await classifyIndustry(industryInput).catch(() => ({
          id: 'other' as const,
          confidence: 0.2,
          source: 'vector' as const,
          reason: '语义判断不可用',
        }))
  const industryId =
    manualIndustry ??
    (keepManual || keepAuto ? existing!.industryId! :
      inferred?.reason === '语义判断不可用' && isIndustryId(existing?.industryId) ? existing.industryId : inferred!.id)
  const industrySource = manualIndustry || keepManual ? 'manual' : 'auto'
  const industryConfidence =
    industrySource === 'manual'
      ? 1
      : keepAuto
        ? (existing!.industryConfidence ?? 0.7)
        : inferred!.confidence
  const industryReason =
    manualIndustry || keepManual || keepAuto
      ? existing?.industryReason
      : inferred!.reason
  // 未真正重判时不抬 industryVersion，避免「假升级」挡住后续刷新
  const industryVersion =
    inferred?.reason === '语义判断不可用' ? 0 : keepAuto || keepManual
      ? (existing?.industryVersion ?? INDUSTRY_MODEL_VERSION)
      : INDUSTRY_MODEL_VERSION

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
    industryVersion,
    ...extras,
    isPublicAccount: existing?.isPublicAccount ?? true,
    publicAccountEnabledAt: existing?.publicAccountEnabledAt,
    badges: existing?.badges,
    updatedAt: new Date().toISOString(),
  })
  if (profileReady(card)) await awardIntro(userId,'profile')
  if (card.displayName && card.displayName !== user.displayName) await syncUserDisplayName(userId, card.displayName)
  void matchProfileToFindPosts(userId).catch(() => {})
  return toClientUserCard(card)
}
