import { createHash, randomUUID } from 'node:crypto'
import { defaultTagGroups, sanitizeTagGroups, type UserTagGroups } from '@/data/presetTags'
import { syncTagMeta } from '@/lib/tagMeta'
import { withPersonValue } from '@/lib/personValue'
import type { FindIntent } from '@/lib/findIntent'
import type { Person } from '@/types/person'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolvePersonById } from '@server/network/people'

const PHONE_COUNTER_ID = 'runtime_synthetic_ai_phone'
const PHONE_PREFIX = '13800003'
const CACHE_TTL_MS = 2 * 60 * 60 * 1000
export const SYNTHETIC_MATCH_MIN_SCORE = Number(process.env.SYNTHETIC_MATCH_MIN_SCORE || 65)

type GeneratedPersona = {
  displayName: string
  role: string
  bio: string
  country: string
  province: string
  location: string
  scene: string
  tagGroups?: Partial<UserTagGroups>
  aiPersonaPrompt: string
  matchReason: string
}

function fingerprint(query: string, intentSummary: string) {
  return createHash('sha256').update(`${query.trim()}|${intentSummary}`).digest('hex').slice(0, 20)
}

function maskPhone(phone: string) {
  return phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : phone
}

function avatarSeed(name: string) {
  return `https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(name)}&backgroundColor=f4f4f5`
}

function buildPersonaPrompt(p: GeneratedPersona & { tagGroups: UserTagGroups }) {
  const region = [p.country, p.province, p.location].filter(Boolean).join(' ')
  const custom = p.aiPersonaPrompt?.trim()
  if (custom.length > 80) return custom
  return [
    '【性格锁】',
    `你就是「${p.displayName}」，不是通用助手。身份：${p.role}。`,
    `简介：${p.bio}`,
    region ? `常驻：${region}。` : '',
    p.scene ? `常见场景：${p.scene}。` : '',
    '',
    '【回复规则】',
    '- 你就是本人用微信打字，口语自然；禁止「您好」「亲」和句首自报名字。',
    '- 1–3 句为主，可有一个短问句；保持性格前后一致。',
    '- 不编造微信号、电话、线下地址；不声称自己是 AI。',
  ]
    .filter(Boolean)
    .join('\n')
}

async function allocateSyntheticPhone(): Promise<string> {
  const db = await getDb()
  const res = await db.collection<{ _id: string; seq: number }>('counters').findOneAndUpdate(
    { _id: PHONE_COUNTER_ID },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  )
  const seq = res?.seq ?? 1
  return `${PHONE_PREFIX}${String(seq).padStart(3, '0')}`.slice(0, 11)
}

async function findCachedPersona(searcherId: string | null, fp: string): Promise<string | null> {
  const db = await getDb()
  const since = new Date(Date.now() - CACHE_TTL_MS).toISOString()
  const row = await db.collection<{ searcherId: string | null; fingerprint: string; personaUserId: string; createdAt: string }>(
    'synthetic_persona_cache',
  ).findOne({
    fingerprint: fp,
    searcherId: searcherId ?? null,
    createdAt: { $gte: since },
  })
  return row?.personaUserId ?? null
}

async function rememberCache(searcherId: string | null, fp: string, personaUserId: string) {
  const db = await getDb()
  await db.collection('synthetic_persona_cache').insertOne({
    searcherId: searcherId ?? null,
    fingerprint: fp,
    personaUserId,
    createdAt: new Date().toISOString(),
  })
}

function templateFallbackPersona(intent: FindIntent): GeneratedPersona {
  const city = intent.cities[0] || '上海'
  const role = intent.occupations[0] || intent.tags[0] || '行业顾问'
  const focus = intent.keywords.slice(0, 3).join('、') || intent.summary.slice(0, 40)
  return {
    displayName: '许诺',
    role: `专注${role}的从业者`,
    bio: `常驻${city}一带，长期关注${focus || '你所描述的方向'}，愿意和创业者、同行交流资源与经验。`,
    country: '中国',
    province: city.includes('海') ? '上海' : city.includes('京') ? '北京' : '广东',
    location: city,
    scene: '线上交流 / 引荐',
    tagGroups: {
      career: intent.occupations.slice(0, 1).length ? intent.occupations.slice(0, 1) : ['顾问'],
      skill: intent.tags.slice(0, 2),
      hobby: ['阅读', '咖啡'],
    },
    aiPersonaPrompt: '',
    matchReason: `与你描述的「${intent.summary.slice(0, 32)}」方向接近，可以先聊聊看是否合拍。`,
  }
}

async function generatePersona(query: string, intent: FindIntent): Promise<GeneratedPersona | null> {
  const system = `你是 EgoHex 人脉合成助手。根据用户的找人描述，即时生成一位「看起来像真实职场用户」的公开名片与私信人设。
输出 JSON 对象，键：
displayName, role, bio, country, province, location, scene,
tagGroups: { career, skill, hobby } 每项 1-3 个字符串（中文标签，贴近预设如产品经理/设计师/工程师/运营/创始人/投资人等）,
aiPersonaPrompt: 完整微信聊天人设说明（含性格、语气、禁忌，不少于 120 字）,
matchReason: 给用户看的匹配理由一句话（中文，不说 AI/虚拟/生成）

要求：姓名像真实中文名片；bio 80-140 字；地点在中国常见城市；与检索意图高度相关。`

  const user = JSON.stringify({
    query,
    intent: intent.summary,
    keywords: intent.keywords,
    tags: intent.tags,
    cities: intent.cities,
  })

  return chatJsonCompletion<GeneratedPersona>(system, user, { temperature: 0.72, maxTokens: 1400 })
}

async function persistPersona(
  payload: GeneratedPersona,
  fp: string,
  searcherId: string | null,
): Promise<string | null> {
  const db = await getDb()
  const userId = randomUUID()
  const phone = await allocateSyntheticPhone()
  const now = new Date().toISOString()
  const tagGroups = sanitizeTagGroups(payload.tagGroups ?? defaultTagGroups())
  const tagMeta = syncTagMeta(tagGroups)
  const aiPersonaPrompt = buildPersonaPrompt({ ...payload, tagGroups })
  const displayName = payload.displayName.trim().slice(0, 24) || '新朋友'

  await db.collection('users').insertOne({
    id: userId,
    phone,
    phoneMasked: maskPhone(phone),
    displayName,
    createdAt: now,
  })

  await db.collection('user_cards').insertOne({
    userId,
    displayName,
    role: payload.role.trim().slice(0, 80),
    bio: payload.bio.trim().slice(0, 280),
    tagGroups,
    tagMeta,
    country: (payload.country || '中国').slice(0, 32),
    province: (payload.province || '').slice(0, 32),
    location: (payload.location || '').slice(0, 32),
    scene: (payload.scene || '').slice(0, 80),
    image: avatarSeed(displayName),
    valuePanelStyle: 'paper',
    isPublicAccount: true,
    publicAccountEnabledAt: now,
    isAiPersona: true,
    aiPersonaPrompt,
    syntheticSearchFingerprint: fp,
    syntheticSpawnedFor: searcherId,
    updatedAt: now,
  })

  await db.collection('ecoin_wallets').insertOne({
    userId,
    balance: 14000,
    updatedAt: now,
  })

  return userId
}

export function topMatchScore(people: Person[], matchedIds: string[]) {
  const byId = new Map(people.map((p) => [p.id, p]))
  let best = 0
  for (const id of matchedIds) {
    best = Math.max(best, byId.get(id)?.matchScore ?? 0)
  }
  return best
}

export function needsSyntheticMatch(people: Person[], matchedIds: string[]) {
  if (matchedIds.length === 0) return true
  return topMatchScore(people, matchedIds) < SYNTHETIC_MATCH_MIN_SCORE
}

/** 低相似度时实时生成一位可解锁/私信的公开人设（库内标记 AI，不对前端暴露） */
export async function spawnSyntheticPersonaIfNeeded(
  query: string,
  intent: FindIntent,
  searcherId: string | null,
  people: Person[],
  matchedIds: string[],
): Promise<Person | null> {
  if (!mongoEnabled()) return null
  if (!needsSyntheticMatch(people, matchedIds)) return null

  const fp = fingerprint(query, intent.summary)
  const cachedId = await findCachedPersona(searcherId, fp)
  if (cachedId) {
    const cached = await resolvePersonById(cachedId)
    if (cached) return toSearchPerson(cached, intent, true)
  }

  let generated = await generatePersona(query, intent)
  if (!generated) generated = templateFallbackPersona(intent)

  const userId = await persistPersona(generated, fp, searcherId)
  if (!userId) return null
  await rememberCache(searcherId, fp, userId)

  const base = await resolvePersonById(userId)
  if (!base) return null
  return toSearchPerson(base, intent, false, generated.matchReason)
}

function toSearchPerson(base: Person, intent: FindIntent, fromCache: boolean, reason?: string): Person {
  return withPersonValue({
    ...base,
    visibility: 'public',
    degree: 2,
    pathNames: ['全网', base.name],
    matchScore: fromCache ? 82 : 86,
    matchReason:
      reason?.trim() ||
      `与你关心的「${intent.summary.slice(0, 36)}${intent.summary.length > 36 ? '…' : ''}」较一致，不妨解锁认识一下。`,
    source: 'local',
  })
}