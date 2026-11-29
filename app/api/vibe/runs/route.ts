import { assertVibeAuthorized } from '@server/vibe/auth'
import { vibePublicEnabled } from '@server/vibe/config'
import { listRecentVibeRuns } from '@server/vibe/github'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!vibePublicEnabled()) {
    return Response.json({ error: 'Vibe coding is disabled' }, { status: 404 })
  }

  const auth = assertVibeAuthorized(request)
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status })
  }

  const runs = await listRecentVibeRuns(10)
  return Response.json({ runs })
}