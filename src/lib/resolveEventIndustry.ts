import { isIndustryId, isLeafIndustry } from '@/data/industryTaxonomy'

/** 同步回落：取帖子上第一个有效叶子行业（异步精选见 pickBestIndustryAmong） */
export function resolveEventIndustry(input: {
  llmIndustryId?: string
  title: string
  summary: string
  entities: string[]
  postIndustryIds?: string[]
}): string | null {
  const llmId =
    isIndustryId(input.llmIndustryId) &&
    input.llmIndustryId !== 'other' &&
    isLeafIndustry(input.llmIndustryId)
      ? input.llmIndustryId
      : null
  if (llmId) return llmId
  return (
    (input.postIndustryIds ?? []).find(
      (id) => isIndustryId(id) && id !== 'other' && isLeafIndustry(id),
    ) ?? null
  )
}
