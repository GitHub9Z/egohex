import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { listNetworkPeople } from '@server/network/people'
import { listPublicDiscoverablePeople } from '@server/network/publicDirectory'
import { toClientPeople } from '@server/sanitize/clientFacing'
import { ensureAutomationScheduler } from '@server/automation/bootstrap'

export const runtime = 'nodejs'

/** 首页人脉球与精选：登录用户为一度/二度人脉 + 公开账户；未登录仅公开账户 */
export async function GET(req: Request) {
  ensureAutomationScheduler()
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null

  try {
    const network = user ? await listNetworkPeople(user.id) : []
    const publicPeople = await listPublicDiscoverablePeople(user?.id ?? null)
    const networkIds = new Set(network.map((p) => p.id))
    const extraPublic = publicPeople.filter((p) => !networkIds.has(p.id))
    const people = [...network, ...extraPublic]
    return NextResponse.json({ people: toClientPeople(people) }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
