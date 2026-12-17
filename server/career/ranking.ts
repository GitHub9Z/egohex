import type { Collection } from 'mongodb'

/** 影响力公式版本；快照版本不一致时会按当前公式重算 */
export const AUTHORITY_VERSION = 3

export type CareerScoreDoc = {
  userId: string
  industryId: string
  score: number
  authority: number
  replacementPct: number
  months: number
  version?: number
  updatedAt: string
}

/** 「同行前 X%」与影响力榜同口径：按行业影响力排名 */
export async function readAuthorityRank(
  scores: Collection<CareerScoreDoc>,
  industryId: string,
  authority: number,
) {
  const stats = await scores.aggregate<{ total: number; higher: number }>([
    { $match: { industryId } },
    { $group: {
      _id: null,
      total: { $sum: 1 },
      higher: { $sum: { $cond: [{ $gt: ['$authority', authority] }, 1, 0] } },
    } },
  ]).next()
  const total = Math.max(1, stats?.total ?? 0)
  const higher = stats?.higher ?? 0
  return {
    rank: higher + 1,
    percentile: Math.max(1, Math.round(((total - higher) / total) * 100)),
    sampleSize: total,
  }
}
