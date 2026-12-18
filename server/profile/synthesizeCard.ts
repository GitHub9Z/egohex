import { resolveLlmConfig } from '@server/llm/config'

export type GuideTranscriptLine = { role: 'agent' | 'user'; text: string }

export type GuideDraftPayload = {
  displayName: string
  bio: string
  helpOffer: string
  currentFocus: string
  meetIntent: string
  hangout: string
  country: string
  province: string
  location: string
}

export type SynthesizedCard = {
  displayName: string
  bio: string
  source: 'llm' | 'local'
}

function clip(text: string, max: number): string {
  const t = text.trim()
  return t.length <= max ? t : t.slice(0, max)
}

export function synthesizeProfileCardLocal(
  draft: GuideDraftPayload,
  locale: 'zh' | 'en',
): SynthesizedCard {
  const hangout = draft.hangout.trim()

  if (locale === 'zh') {
    const story = draft.helpOffer.trim()
    const splitStory =
      story && !draft.currentFocus.trim() && !draft.meetIntent.trim() && !hangout
    const bits = splitStory
      ? []
      : [
          draft.helpOffer.trim() ? `擅长帮人：${draft.helpOffer.trim()}` : '',
          draft.currentFocus.trim() ? `最近在忙：${draft.currentFocus.trim()}` : '',
          draft.meetIntent.trim() ? `想认识：${draft.meetIntent.trim()}` : '',
          hangout ? `常出没：${hangout}` : '',
        ].filter(Boolean)
    const bio =
      (splitStory ? `${draft.displayName.trim()}。${story}` : bits.join('。')) ||
      `${draft.displayName.trim()}。${draft.currentFocus.trim() || draft.helpOffer.trim()}`

    return {
      displayName: clip(draft.displayName, 24),
      bio: clip(bio, 280),
      source: 'local',
    }
  }

  const storyEn = draft.helpOffer.trim()
  const splitStoryEn =
    storyEn && !draft.currentFocus.trim() && !draft.meetIntent.trim() && !hangout
  const bits = splitStoryEn
    ? []
    : [
        draft.helpOffer.trim() ? `I help with: ${draft.helpOffer.trim()}` : '',
        draft.currentFocus.trim() ? `Focused on: ${draft.currentFocus.trim()}` : '',
        draft.meetIntent.trim() ? `Looking to meet: ${draft.meetIntent.trim()}` : '',
        hangout ? `Often around: ${hangout}` : '',
      ].filter(Boolean)
  const bio =
    (splitStoryEn ? `${draft.displayName.trim()}. ${storyEn}` : bits.join('. ')) ||
    `${draft.displayName.trim()}. ${draft.currentFocus.trim() || draft.helpOffer.trim()}`

  return {
    displayName: clip(draft.displayName, 24),
    bio: clip(bio, 280),
    source: 'local',
  }
}

async function callOpenAiCompatibleCard(
  draft: GuideDraftPayload,
  transcript: GuideTranscriptLine[],
  locale: 'zh' | 'en',
): Promise<SynthesizedCard | null> {
  const { apiKey, base, model } = resolveLlmConfig()

  const system =
    locale === 'zh'
      ? `你是 EgoHex 名片助手。根据用户与 Agent 的对话，生成简短、好读、像人话的名片简介。输出必须是单行 JSON 对象，键：displayName, bio。不要编造地点；bio 80–160 字为宜，含能帮什么、在忙什么、想认识谁。`
      : `You are EgoHex profile assistant. From the Q&A, output a JSON object with keys displayName, bio. Sound human, not résumé-like. Do not invent location; keep bio ~2–4 sentences.`

  const userPayload = { locale, draft, transcript }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: JSON.stringify(userPayload) },
      ],
    }),
  })

  if (!res.ok) return null
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[]
  }
  const raw = data.choices?.[0]?.message?.content
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as { displayName?: string; bio?: string }
    const bio = (parsed.bio ?? '').trim()
    if (bio.length < 8) return null
    return {
      displayName: clip(parsed.displayName ?? draft.displayName, 24),
      bio: clip(bio, 280),
      source: 'llm',
    }
  } catch {
    return null
  }
}

export async function synthesizeProfileCard(
  draft: GuideDraftPayload,
  transcript: GuideTranscriptLine[],
  locale: 'zh' | 'en',
): Promise<SynthesizedCard> {
  const fromLlm = await callOpenAiCompatibleCard(draft, transcript, locale)
  if (fromLlm) return fromLlm
  return synthesizeProfileCardLocal(draft, locale)
}