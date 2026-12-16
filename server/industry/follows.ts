import { getDb, mongoEnabled } from '@server/db/mongo'
import { isIndustryId } from '@/data/industryTaxonomy'
import { fail } from '@server/errors'

export async function setIndustryFollow(userId: string, industryId: string, follow: boolean): Promise<boolean> {
  if (!mongoEnabled()) fail(503, '服务暂不可用')
  if (!isIndustryId(industryId)) fail(400, '行业不存在')
  const col = (await getDb()).collection<{ userId: string; industryId: string; createdAt: string }>('industry_follows')
  if (follow) {
    await col.updateOne(
      { userId, industryId },
      { $setOnInsert: { userId, industryId, createdAt: new Date().toISOString() } },
      { upsert: true },
    )
    return true
  }
  await col.deleteOne({ userId, industryId })
  return false
}

export async function listIndustryFollows(userId: string): Promise<string[]> {
  if (!mongoEnabled()) return []
  const rows = await (await getDb())
    .collection<{ userId: string; industryId: string }>('industry_follows')
    .find({ userId })
    .project<{ industryId: string }>({ industryId: 1 })
    .toArray()
  return rows.map((row) => row.industryId).filter(isIndustryId)
}
