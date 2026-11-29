import { vibeServerReady } from './config'

export function assertVibeAuthorized(request: Request): { ok: true } | { ok: false; status: number; error: string } {
  if (!vibeServerReady()) {
    return { ok: false, status: 503, error: 'Vibe coding is not configured on this server' }
  }

  const secret = process.env.VIBE_GATE_SECRET!.trim()
  const auth = request.headers.get('authorization')
  const headerToken = request.headers.get('x-vibe-token')
  const bearer = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : ''

  if (bearer === secret || headerToken === secret) {
    return { ok: true }
  }

  return { ok: false, status: 401, error: 'Invalid vibe gate token' }
}