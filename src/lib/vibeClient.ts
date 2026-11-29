const GATE_KEY = 'egohex.vibe_gate'

export function readVibeGateToken(): string {
  if (typeof window === 'undefined') return ''
  try {
    return sessionStorage.getItem(GATE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function writeVibeGateToken(token: string) {
  try {
    sessionStorage.setItem(GATE_KEY, token.trim())
  } catch {
    /* ignore */
  }
}

function vibeHeaders(): HeadersInit {
  const token = readVibeGateToken()
  const headers: HeadersInit = { 'Content-Type': 'application/json' }
  if (token) headers['X-Vibe-Token'] = token
  return headers
}

export async function fetchVibeConfig(): Promise<{ enabled: boolean }> {
  const res = await fetch('/api/vibe/config', { cache: 'no-store' })
  if (!res.ok) return { enabled: false }
  return (await res.json()) as { enabled: boolean }
}

export async function submitVibePrompt(prompt: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('/api/vibe/run', {
    method: 'POST',
    headers: vibeHeaders(),
    body: JSON.stringify({ prompt }),
  })
  const data = (await res.json().catch(() => ({}))) as { error?: string; ok?: boolean }
  if (!res.ok) return { ok: false, error: data.error ?? res.statusText }
  return { ok: true }
}

export type VibeRun = {
  id: number
  status: string
  conclusion: string | null
  htmlUrl: string
  createdAt: string
  updatedAt: string
}

export async function fetchVibeRuns(): Promise<VibeRun[]> {
  const res = await fetch('/api/vibe/runs', { headers: vibeHeaders(), cache: 'no-store' })
  if (!res.ok) return []
  const data = (await res.json()) as { runs?: VibeRun[] }
  return data.runs ?? []
}