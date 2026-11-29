import { vibePublicEnabled, vibeServerReady } from '@server/vibe/config'

export const dynamic = 'force-dynamic'

export async function GET() {
  const enabled = vibePublicEnabled() && vibeServerReady()
  return Response.json({ enabled })
}