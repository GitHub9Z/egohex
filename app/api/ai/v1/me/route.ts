import { NextResponse } from 'next/server'
import { PUBLISH_SPEC_PATH } from '@server/agent/publishPrompt'
import { userByApiKey } from '@server/apiKeys/store'
import { getUserCard } from '@server/profile/cardRepository'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const auth = req.headers.get('authorization') ?? ''
  const raw = auth.toLowerCase().startsWith('bearer ')
    ? auth.slice(7).trim()
    : (req.headers.get('x-api-key') ?? '').trim()
  const who = await userByApiKey(raw)
  if (!who) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })
  const card = await getUserCard(who.userId)
  return NextResponse.json({
    userId: who.userId,
    displayName: card?.displayName ?? '',
    bio: card?.bio ?? '',
    publishSpecUrl: PUBLISH_SPEC_PATH,
    postUrl: '/api/ai/v1/posts',
    accountsUrl: '/api/ai/v1/accounts',
    profileUrl: '/api/ai/v1/profile',
  })
}
