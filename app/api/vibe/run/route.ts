import { assertVibeAuthorized } from '@server/vibe/auth'
import { vibePublicEnabled } from '@server/vibe/config'
import { dispatchVibePrompt } from '@server/vibe/github'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!vibePublicEnabled()) {
    return Response.json({ error: 'Vibe coding is disabled' }, { status: 404 })
  }

  const auth = assertVibeAuthorized(request)
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status })
  }

  let body: { prompt?: string }
  try {
    body = (await request.json()) as { prompt?: string }
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt : ''
  const result = await dispatchVibePrompt(prompt)
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: result.status })
  }

  return Response.json({ ok: true, message: 'Vibe run started on GitHub Actions' })
}