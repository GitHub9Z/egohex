import { NextResponse } from 'next/server'
import { sanitizeTagGroups, defaultTagGroups } from '@/data/presetTags'
import {
  synthesizeProfileCard,
  type GuideDraftPayload,
  type GuideTranscriptLine,
} from '@server/profile/synthesizeCard'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      locale?: 'zh' | 'en'
      draft?: Partial<GuideDraftPayload>
      transcript?: GuideTranscriptLine[]
    }

    const locale = body.locale === 'en' ? 'en' : 'zh'
    const raw = body.draft ?? {}
    const transcript = Array.isArray(body.transcript) ? body.transcript : []

    const draft: GuideDraftPayload = {
      displayName: String(raw.displayName ?? '').slice(0, 24),
      role: String(raw.role ?? '').slice(0, 48),
      bio: String(raw.bio ?? '').slice(0, 280),
      helpOffer: String(raw.helpOffer ?? '').slice(0, 120),
      currentFocus: String(raw.currentFocus ?? '').slice(0, 120),
      meetIntent: String(raw.meetIntent ?? '').slice(0, 120),
      hangout: String(raw.hangout ?? '').slice(0, 80),
      tagGroups: sanitizeTagGroups(raw.tagGroups ?? defaultTagGroups()),
      country: String(raw.country ?? '').slice(0, 32),
      province: String(raw.province ?? '').slice(0, 32),
      location: String(raw.location ?? '').slice(0, 32),
      scene: String(raw.scene ?? '').slice(0, 80),
    }

    const card = await synthesizeProfileCard(draft, transcript, locale)
    return NextResponse.json({ card })
  } catch (err) {
    const message = err instanceof Error ? err.message : '生成名片失败'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}