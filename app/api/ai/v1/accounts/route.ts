import { NextResponse } from 'next/server'
import { userByApiKey, ensureApiKey } from '@server/apiKeys/store'
import { createAccountFromTicket, listMyAccounts } from '@server/auth/service'
import { rateLimit } from '@server/rateLimit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function bearer(req: Request): string {
  const auth = req.headers.get('authorization') ?? ''
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (req.headers.get('x-api-key') ?? '').trim()
}

export async function GET(req: Request) {
  const who = await userByApiKey(bearer(req))
  if (!who) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })
  return NextResponse.json({ accounts: await listMyAccounts(who.userId), currentId: who.userId })
}

export async function POST(req: Request) {
  const who = await userByApiKey(bearer(req))
  if (!who) return NextResponse.json({ error: 'AccessKey 无效或已撤销' }, { status: 401 })
  if (!(await rateLimit(`ai-account:${who.userId}`, 5, 24 * 60 * 60 * 1000))) {
    return NextResponse.json({ error: '今天创建的分账号太多了' }, { status: 429 })
  }
  const body = (await req.json().catch(() => ({}))) as { displayName?: string }
  const displayName = String(body.displayName ?? '').trim().slice(0, 32)
  const result = await createAccountFromTicket(null, who.userId, displayName || undefined)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
  const key = await ensureApiKey(result.user.id)
  return NextResponse.json({
    account: { id: result.user.id, displayName: result.user.displayName },
    accessKey: key.key,
  })
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, X-API-Key, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    },
  })
}
