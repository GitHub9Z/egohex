import { NextResponse } from 'next/server'
import { bearerTokenFromRequest } from '@server/auth/request'
import { getUserByToken } from '@server/auth/store'
import { getWalletBalance } from '@server/ecoin/wallet'

export const runtime = 'nodejs'

export async function GET(req: Request) {
  const token = bearerTokenFromRequest(req)
  const user = token ? await getUserByToken(token) : null
  if (!user) return NextResponse.json({ error: '未登录' }, { status: 401 })

  const balance = await getWalletBalance(user.id)
  return NextResponse.json({ balance })
}