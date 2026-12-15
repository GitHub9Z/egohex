import type { Collection } from 'mongodb'

export type CareerScoreDoc = {
  userId: string
  industryId: string
  score: number
  authority: number
  replacementPct: number
  months: number
  updatedAt: string
}

// 个人报告沿用综合分排名。行业影响力榜使用另一套排序，不能混用。
export async function readScoreRank(
  scores: Collection<CareerScoreDoc>,
  industryId: string,
  score: number,
) {
  // 一次聚合只返回一组计数。仅使用现有 industryId + score 索引覆盖的字段。
  const stats = await scores.aggregate<{ total: number; higher: number }>([
    { $match: { industryId } },
    { $group: {
      _id: null,
      total: { $sum: 1 },
      higher: { $sum: { $cond: [{ $gt: ['$score', score] }, 1, 0] } },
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
