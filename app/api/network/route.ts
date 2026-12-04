import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { listNetworkPeople } from '@server/network/people'
import { toClientPeople } from '@server/sanitize/clientFacing'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  try {
    const people = await listNetworkPeople(user.id)
    return NextResponse.json({ people: toClientPeople(people) })
  } catch (e) {
    const message = e instanceof Error ? e.message : '加载人脉失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
