import { NextResponse } from 'next/server'
import { readJson, errorResponse, fail, requireMongo, requireUser } from '@server/http'
import { updateProfileCard } from '@server/profile/updateCard'
import { careerForCard } from '@server/career'
import { getUserCard } from '@server/profile/cardRepository'
import { isIndustryId, isLeafIndustry } from '@/data/industryTaxonomy'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const body = await readJson<{ industryId?: string }>(req)
    if (!isIndustryId(body.industryId) || !isLeafIndustry(body.industryId)) {
      fail(400, '请选择有效的细分行业（叶子节点）')
    }
    await updateProfileCard(user.id, { industryId: body.industryId })
    const card = await getUserCard(user.id)
    if (!card) fail(404, '名片不存在')
    return NextResponse.json({ career: await careerForCard(card) })
  } catch (e) {
    return errorResponse(e)
  }
}
