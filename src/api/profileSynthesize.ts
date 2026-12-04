import { loadStoredToken } from '@/lib/authStorage'
import type { ProfileGuideDraft } from '@/lib/profileGuideSteps'

type ChatLine = { role: 'agent' | 'user'; text: string }

export type SynthesizedProfile = {
  displayName: string
  role: string
  bio: string
  scene: string
  source: 'llm' | 'local'
}

function authHeaders(): HeadersInit {
  const token = loadStoredToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export async function synthesizeProfileFromTranscript(
  draft: ProfileGuideDraft,
  transcript: ChatLine[],
  locale: 'zh' | 'en',
): Promise<SynthesizedProfile> {
  const res = await fetch('/api/profile/card/synthesize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ locale, draft, transcript }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `生成名片失败 (${res.status})`)
  }
  const data = (await res.json()) as { card: SynthesizedProfile }
  return data.card
}