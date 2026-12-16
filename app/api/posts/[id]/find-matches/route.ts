import { NextResponse } from 'next/server'
import { getDb } from '@server/db/mongo'
import { errorResponse, fail, requireMongo, requireUser } from '@server/http'
import { listNetworkPeople } from '@server/network/people'
import { getUserCardsByIds } from '@server/profile/cardRepository'
import { notify } from '@server/social/notifications'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  try {
    requireMongo()
    const user = await requireUser(req)
    const { id } = await ctx.params
    const body = (await req.json().catch(() => ({}))) as { userIds?: unknown }
    const requested = Array.isArray(body.userIds) ? [...new Set(body.userIds.map(String))] : []
    if (!requested.length) fail(400, '请选择至少一位人脉')

    const db = await getDb()
    const post = await db.collection('posts').findOne({
      id,
      kind: 'find_people',
      visibility: 'public',
      deletedAt: { $exists: false },
    })
    if (!post) fail(404, '找人帖不存在')
    if (post.authorId === user.id) fail(400, '不能给自己的找人帖报名')

    const network = await listNetworkPeople(user.id)
    const allowed = new Set([user.id, ...network.map((person) => person.id)])
    const targetIds = requested.filter((targetId) => allowed.has(targetId) && targetId !== post.authorId)
    if (!targetIds.length) fail(403, '只能选择自己或人脉列表中的人')

    const cards = await getUserCardsByIds(targetIds)
    const validIds = targetIds.filter((targetId) => targetId === user.id || cards.has(targetId))
    if (!validIds.length) fail(400, '选择的人暂时不可用')

    const events = db.collection<{
      postId: string
      userId: string
      actorId?: string
      source?: 'self' | 'referral'
      createdAt: string
    }>('find_match_events')
    const now = new Date().toISOString()
    const added: string[] = []
    for (const targetId of validIds) {
      const signup = { actorId: user.id, source: targetId === user.id ? 'self' : 'referral', createdAt: now } as const
      try {
        await events.insertOne({ postId: id, userId: targetId, ...signup })
        added.push(targetId)
      } catch (e) {
        if ((e as { code?: number }).code !== 11000) throw e
        // 系统推荐过的人再报名，转成报名并按这次时间排队
        const upgraded = await events.updateOne(
          { postId: id, userId: targetId, actorId: { $exists: false } },
          { $set: signup },
        )
        if (upgraded.modifiedCount) added.push(targetId)
      }
    }
    if (!added.length) return NextResponse.json({ added })

    await db.collection('posts').updateOne(
      { id },
      {
        $addToSet: { findMatchIds: { $each: added } },
        $set: { findMatchesAt: now, updatedAt: now },
      },
    )
    void notify({
      userId: String(post.authorId),
      type: 'find_match',
      actorId: user.id,
      text: added.includes(user.id)
        ? `有人报名你的找人帖：${String(post.title || post.body).slice(0, 40)}`
        : `有人为你引荐了 ${added.length} 位人脉`,
      link: `/p/${id}`,
    }).catch(() => {})

    return NextResponse.json({ added })
  } catch (e) {
    return errorResponse(e)
  }
}
