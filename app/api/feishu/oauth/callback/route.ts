import { NextResponse } from 'next/server'
import { exchangeCode, fetchUserInfo, saveGrant, verifyState } from '@server/feishu/oauth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code') ?? ''
  const state = url.searchParams.get('state') ?? ''
  const userId = verifyState(state)
  const base = process.env.FEISHU_REDIRECT_URI || req.url
  const back = (status: string) =>
    NextResponse.redirect(new URL(`/me?tab=settings&feishu=${status}`, base))
  if (!userId || !code) return back('error')
  try {
    const tokens = await exchangeCode(code)
    const info = await fetchUserInfo(tokens.access_token)
    await saveGrant(userId, tokens, {
      openId: info.open_id,
      unionId: info.union_id,
      name: info.name,
      avatarUrl: info.avatar_url,
    })
    return back('connected')
  } catch {
    return back('error')
  }
}
