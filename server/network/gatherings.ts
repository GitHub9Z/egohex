import { getDb } from '@server/db/mongo'
import { chatJsonCompletion } from '@server/llm/chatJson'
import { hiddenUserIds } from '@server/social/blocks'
import type { UserCardDoc } from '@server/profile/cardRepository'
import { atlasIndustries } from '@/lib/industryAtlas'
import type { Gathering, GatheringResult } from '@/types/gathering'
import { listPeerIds } from './repository'

const taxonomy = new Map(atlasIndustries.map((node) => [node.industryId, node]))
type Guest = { id: string; name: string; industry: string; field: string; city: string }
type Ask = (system: string, payload: string) => Promise<unknown>
const kinds = ['饭局', '创业', '交流'] as const

// Use server-approved labels only. City groups convey proximity without exposing addresses.
function prompt(guests: Guest[], host: Guest) {
  const cities = new Map<string, number>()
  const describe = ({ industry, city }: Guest) => {
    if (city && !cities.has(city)) cities.set(city, cities.size + 1)
    return { 行业: industry, 同城组: city ? cities.get(city) : null }
  }
  return JSON.stringify({ 发起人: describe(host), 好友: guests.map((g, i) => ({ index: i, ...describe(g) })) })
}

function clean(value: unknown, limit: number) {
  return typeof value === 'string' && value.trim().length <= limit && !/https?:|www\.|@|\d{7}|[<>]/i.test(value)
    ? value.trim()
    : ''
}
const person = (g: Guest, role: string) => ({ id: g.id, name: g.name, industry: g.industry, role })
function parse(value: unknown, guests: Guest[]) {
  const list = (value as { groups?: unknown })?.groups
  const results: Gathering[] = []
  if (!Array.isArray(list)) return results
  for (const g of list.slice(0, 3)) {
    if (
      !g ||
      !kinds.includes(g.kind) ||
      results.some((r) => r.kind === g.kind) ||
      !Array.isArray(g.members) ||
      g.members.length < 2 ||
      g.members.length > 4
    )
      continue
    const members: Gathering['members'] = []
    for (const m of g.members) {
      const guest = Number.isInteger(m?.index) ? guests[m.index] : undefined
      const role = clean(m?.role, 32)
      if (!guest || !role || members.some((r) => r.id === guest.id)) break
      members.push(person(guest, role))
    }
    const title = clean(g.title, 24),
      why = clean(g.why, 100),
      topic = clean(g.topic, 80)
    if (members.length === g.members.length && title && why && topic)
      results.push({ kind: g.kind, title, why, topic, members })
  }
  return results
}

function localGroups(guests: Guest[], host: Guest): Gathering[] {
  const sameCity = guests.filter((g) => g.city && g.city === host.city)
  const pool = sameCity.length >= 2 ? sameCity : guests
  const anchor = pool.find((g) => g.field && g.field === host.field) ?? pool[0]
  const table = [
    anchor,
    ...pool
      .filter((g) => g !== anchor)
      .sort((a, b) => Number(b.field === anchor.field) - Number(a.field === anchor.field)),
  ].slice(0, 3)
  const groups: Gathering[] = [
    {
      kind: '饭局',
      title: sameCity.length >= 2 ? '同城晚餐 · 最近在忙什么' : '小桌饭局 · 交换一个难题',
      why: '从' + anchor.industry + '的日常难题聊起，让每个人带来一个亲历的例子，看看彼此能帮上什么忙。',
      topic: '最近哪件重复劳动最耗时间？大家分别怎么处理？',
      members: table.map((g, i) => person(g, ['带一个实际难题', '分享相似经历', '提出另一种解法'][i])),
    },
  ]
  const fields = new Map<string, Guest>()
  for (const g of guests) if (g.field && !fields.has(g.field)) fields.set(g.field, g)
  const team = [...fields.values()].slice(0, 4)
  if (team.length >= 2)
    groups.push({
      kind: '创业',
      title: '一周验证一个小产品',
      why:
        team[0].industry +
        '提供需求场景，结合' +
        team[1].industry +
        '的经验评估可行性，先用一周验证有人愿意用。',
      topic: '能否先找到三位潜在用户，拿一个低成本原型测试需求？',
      members: team.map((g, i) =>
        person(g, ['提出首个用户场景', '评估实施难度', '设计用户访谈', '估算试点成本'][i]),
      ),
    })
  else
    groups.push({
      kind: '交流',
      title: '半小时经验互换',
      why: '轮流分享工作中的小技巧，结束前各选一个方法回去试。',
      topic: '有什么方法能让新手少走一周弯路？',
      members: guests.slice(-3).map((g, i) => person(g, ['拆解一个案例', '分享踩坑经历', '整理行动清单'][i])),
    })
  return groups
}

const instructions =
  '根据发起人及其直接好友的行业和同城组，推荐两到三场有明确话题的饭局、创业或交流活动，每种最多一场。每场选2到4位不同好友，优先同城饭局、能力互补的创业搭档，尽量轮换人选。空同城组代表未知。只给建议，不臆测技能、个人经历、意愿或身份。不要在文案中出现索引、姓名、城市编号或联系方式。仅返回JSON对象 {"groups":[{"kind":"饭局","title":"主题，限20字","why":"搭配原因，限80字","topic":"具体开场问题，限60字","members":[{"index":0,"role":"建议分工，限20字"}]}]}。'
const model: Ask = (system, payload) =>
  chatJsonCompletion(system, payload, { purpose: 'network_gatherings', temperature: 0.7, maxTokens: 1200 })

export async function gatherings(userId: string, ask: Ask = model): Promise<GatheringResult> {
  const [ids, blocked] = await Promise.all([listPeerIds(userId), hiddenUserIds(userId)])
  const direct = [...new Set(ids.filter((id) => id && id !== userId && !blocked.has(id)))]
  const empty: GatheringResult = { total: 0, source: 'rules', groups: [] }
  if (!direct.length) return empty
  const db = await getDb()
  const [active, cards] = await Promise.all([
    db
      .collection<{ id: string }>('users')
      .distinct('id', { id: { $in: direct }, deactivatedAt: { $exists: false } }),
    db
      .collection<UserCardDoc>('user_cards')
      .find(
        { userId: { $in: [userId, ...direct] }, syntheticSearchFingerprint: { $exists: false } },
        {
          projection: {
            _id: 0,
            userId: 1,
            displayName: 1,
            industryId: 1,
            location: 1,
            province: 1,
            country: 1,
          },
        },
      )
      .toArray(),
  ])
  const allowed = new Set(active)
  const guests: Guest[] = []
  let host: Guest = { id: userId, name: '', industry: '未填写', field: '', city: '' }
  for (const c of cards) {
    const item = taxonomy.get(c.industryId ?? '')
    const info = {
      id: c.userId,
      name: c.displayName?.trim() || '好友',
      industry: item?.name ?? '未填写',
      field: item?.path[0] ?? '',
      city: c.location?.trim() ? [c.country, c.province, c.location.trim()].join('|') : '',
    }
    if (c.userId === userId) host = info
    else if (allowed.delete(c.userId)) guests.push(info)
  }
  const total = guests.length
  if (total < 2) return { ...empty, total }
  for (let i = total - 1; i > 0; --i) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[guests[i], guests[j]] = [guests[j], guests[i]]
  }
  // Limit inference cost while retaining different industries and nearby contacts.
  const reps = new Map<string, Guest>()
  for (const g of guests) if (!reps.has(g.industry)) reps.set(g.industry, g)
  const pool = [
    ...new Set([
      ...guests.filter((g) => g.city && g.city === host.city).slice(0, 12),
      ...reps.values(),
      ...guests,
    ]),
  ].slice(0, 48)
  const response = await ask(instructions, prompt(pool, host)).catch(() => null)
  const groups = parse(response, pool)
  return groups.length
    ? { total, source: 'ai', groups }
    : { total, source: 'rules', groups: localGroups(guests, host) }
}
