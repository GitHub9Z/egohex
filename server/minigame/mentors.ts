import { randomInt, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import type { Db } from 'mongodb'
import { fail, HttpError } from '@server/errors'
import { pilotName } from '@/lib/miniPort'
import type { MiniPlatform, PilotIdentity } from '@/lib/miniGame'
import {
  APPRENTICES,
  MENTOR_DAYS,
  invitePattern,
  pilotPattern,
  type MentorAction,
  type MentorBoard,
  type PilotCard,
} from '@/lib/miniMentor'

type Invitation = { id: string; pilot: string; until: number }
export type Mentorship = {
  mentor?: { pilot: string; slot: number; link: string; unlockAt: number }
  invitationCode?: string
  validThrough?: number
  invitations?: Invitation[]
  mentorCredits?: { pilot: string; points: number }[]
  mentorClaimed?: number
}
type Member = Mentorship & {
  _id: string
  pilot: string
  identity?: PilotIdentity
  platform?: MiniPlatform
  profile: { callsign?: number }
}
const members = (db: Db) => db.collection<Member>('minigame_players')
const week = 7 * 86400000
const card = (m: Member): PilotCard => ({
  pilot: m.pilot,
  name: m.identity?.name || pilotName(m.pilot, m.profile.callsign),
  ...(m.identity?.avatarUrl && { avatarUrl: m.identity.avatarUrl }),
})
const projection = {
  _id: 0,
  pilot: 1,
  platform: 1,
  mentor: 1,
  'profile.callsign': 1,
  'identity.name': 1,
  'identity.avatarUrl': 1,
}
const platform = (p: Member) => p.platform ?? 'wechat'
const active = (p: Member, now: number) => p.invitations?.filter((i) => i.until > now) ?? []
export const hasInvitation = (p: Member, now: number) => !p.mentor && active(p, now).length > 0
export async function ensureMentorIndexes(db: Db) {
  const col = members(db)
  await col.createIndex(
    { 'mentor.pilot': 1, 'mentor.slot': 1 },
    { unique: true, partialFilterExpression: { 'mentor.pilot': { $exists: true } } },
  )
  await col.createIndex({ invitationCode: 1 }, { unique: true, sparse: true })
  await col.createIndex({ 'mentorCredits.pilot': 1 }, { sparse: true })
}

// Serialize only changes to parent pointers. MongoDB is standalone and the app can
// have multiple workers. A crashed writer's lease expires even if finally never ran.
async function writeTree<T>(db: Db, key: MiniPlatform, action: (expires: Date) => Promise<T>): Promise<T> {
  const locks = db.collection<{ _id: string; owner: string; expires: Date }>('minigame_mentor_locks')
  const owner = randomUUID()
  for (let i = 0; i < 40; i++) {
    const expires = new Date(Date.now() + 8000)
    try {
      await locks.updateOne(
        { _id: key, expires: { $lte: new Date() } },
        { $set: { owner, expires } },
        { upsert: true },
      )
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e
      await delay(randomInt(15, 50))
      continue
    }
    try {
      return await action(expires)
    } finally {
      await locks.deleteOne({ _id: key, owner })
    }
  }
  return fail(422, '师承正在更新，请稍后再试')
}

async function lineage(db: Db, start: Member, forbidden?: string) {
  const seen = new Set([start.pilot, forbidden])
  const path: PilotCard[] = []
  let next = start.mentor?.pilot
  while (next) {
    if (seen.has(next)) fail(422, '不能循环拜师')
    seen.add(next)
    const m = await members(db).findOne({ pilot: next }, { projection })
    if (!m || platform(m) !== platform(start)) fail(422, '师承已变化，请刷新')
    path.push(card(m))
    next = m.mentor?.pilot
  }
  return path
}

async function freeSlot(db: Db, teacher: Member, pupil: Member) {
  if (teacher.pilot === pupil.pilot) fail(422, '不能邀请自己')
  if (platform(teacher) !== platform(pupil)) fail(422, '请使用同一平台的邀请')
  if (pupil.mentor) fail(422, '已有师傅')
  const slots = await members(db).distinct('mentor.slot', { 'mentor.pilot': teacher.pilot })
  const slot = Array.from({ length: APPRENTICES }, (_, i) => i).find((n) => !slots.includes(n))
  if (slot === undefined) fail(422, '徒弟已满')
  await lineage(db, teacher, pupil.pilot)
  return slot
}

async function byCode(db: Db, code: string, now: number) {
  if (typeof code !== 'string' || !invitePattern.test(code)) fail(422, '邀请码无效')
  const m = await members(db).findOne({ invitationCode: code, validThrough: { $gt: now } }, { projection })
  if (!m) fail(422, '邀请码无效或已过期')
  return m
}

async function bind(
  db: Db,
  me: Member,
  c: Extract<MentorAction, { action: 'join' | 'accept' | 'decline' }>,
  now: number,
) {
  return writeTree(db, platform(me), async (expires) => {
    const col = members(db)
    const pupil = await col.findOne({ pilot: me.pilot }, { projection: { ...projection, invitations: 1 } })
    if (!pupil) fail(401, '请重新登录')
    let teacher: Member
    if (c.action === 'join') {
      teacher = await byCode(db, c.code, now)
      if (teacher.pilot !== c.pilot) fail(422, '请重新确认师傅')
    } else {
      const invite = active(pupil, now).find((i) => i.id === c.invitation)
      if (!invite) fail(422, '邀请已失效')
      const sender = await col.findOne({ pilot: invite.pilot }, { projection })
      if (!sender) fail(422, '邀请已失效')
      teacher = sender
    }
    const slot = await freeSlot(db, teacher, pupil)
    const result = await col.updateOne(
      {
        pilot: me.pilot,
        mentor: { $exists: false },
        $expr: { $lt: ['$$NOW', expires] },
        ...(c.action !== 'join' && { 'invitations.id': c.invitation }),
      },
      {
        $set: {
          mentor: { pilot: teacher.pilot, slot, link: randomUUID(), unlockAt: now + MENTOR_DAYS * 86400000 },
        },
        $unset: { invitations: '' },
      },
    )
    if (!result.matchedCount) fail(422, '邀请已变化，请刷新')
  })
}

async function generate(db: Db, me: Member, now: number) {
  if ((await members(db).countDocuments({ 'mentor.pilot': me.pilot }, { limit: APPRENTICES })) >= APPRENTICES)
    fail(422, '徒弟已满')
  if ((me.validThrough ?? 0) > now) return
  for (let i = 0; i < 5; i++) {
    try {
      await members(db).updateOne(
        { pilot: me.pilot, $or: [{ validThrough: { $exists: false } }, { validThrough: { $lte: now } }] },
        { $set: { invitationCode: String(randomInt(10000000, 100000000)), validThrough: now + week } },
      )
      return
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e
    }
  }
  fail(422, '请稍后生成邀请码')
}

async function invite(db: Db, me: Member, pilot: string, now: number) {
  if (typeof pilot !== 'string' || !pilotPattern.test(pilot)) fail(422, '请输入游戏 ID')
  const col = members(db)
  const target = await col.findOne({ pilot }, { projection })
  if (!target) fail(422, '未找到玩家')
  await freeSlot(db, me, target)
  const valid = {
    $filter: { input: { $ifNull: ['$invitations', []] }, as: 'i', cond: { $gt: ['$$i.until', now] } },
  }
  const result = await col.updateOne(
    {
      pilot,
      mentor: { $exists: false },
      invitations: { $not: { $elemMatch: { pilot: me.pilot, until: { $gt: now } } } },
      $expr: { $lt: [{ $size: valid }, 10] },
    },
    [
      {
        $set: {
          invitations: { $concatArrays: [valid, [{ id: randomUUID(), pilot: me.pilot, until: now + week }]] },
        },
      },
    ],
  )
  if (!result.matchedCount) fail(422, '邀请已发出或对方暂不可邀请')
}

// Whole percent points over ledger units. Carry the remainder across short flights,
// claims and unlinks. Only the accepted flight CAS can add points.
export function contribute(me: Mentorship, link: string | undefined, units: number, pct: number) {
  if (!me.mentor || me.mentor.link !== link || units <= 0 || !pct) return false
  const list = (me.mentorCredits ??= [])
  const pilot = me.mentor.pilot
  const entry = list.find((x) => x.pilot === pilot)
  if (entry) entry.points += units * pct
  else list.push({ pilot, points: units * pct })
  return true
}
export async function earned(db: Db, pilot: string) {
  const [row] = await members(db)
    .aggregate<{ points: number }>([
      { $match: { 'mentorCredits.pilot': pilot } },
      { $project: { mentorCredits: 1 } },
      { $unwind: '$mentorCredits' },
      { $match: { 'mentorCredits.pilot': pilot } },
      { $group: { _id: null, points: { $sum: '$mentorCredits.points' } } },
    ])
    .toArray()
  return Math.floor((row?.points ?? 0) / 100)
}

export async function mentorBoard(db: Db, pilot: string, now: number): Promise<MentorBoard> {
  const col = members(db)
  const me = await col.findOne(
    { pilot },
    { projection: { ...projection, mentorClaimed: 1, invitations: 1, invitationCode: 1, validThrough: 1 } },
  )
  if (!me) fail(401, '请重新登录')
  const invites = active(me, now)
  const [ancestors, students, senders, total] = await Promise.all([
    lineage(db, me),
    col
      .find(
        { 'mentor.pilot': pilot },
        { projection: { ...projection, mentorCredits: { $elemMatch: { pilot } } } },
      )
      .sort({ 'mentor.slot': 1 })
      .limit(APPRENTICES)
      .toArray(),
    invites.length ? col.find({ pilot: { $in: invites.map((i) => i.pilot) } }, { projection }).toArray() : [],
    earned(db, pilot),
  ])
  return {
    ...(me.mentor &&
      ancestors[0] && { master: { ...ancestors[0], link: me.mentor.link, unlockAt: me.mentor.unlockAt } }),
    ancestors,
    pupils: students.map((p) => ({
      ...card(p),
      slot: p.mentor!.slot,
      link: p.mentor!.link,
      unlockAt: p.mentor!.unlockAt,
      earned: Math.floor((p.mentorCredits?.[0]?.points ?? 0) / 100),
    })),
    total,
    pending: Math.max(0, total - (me.mentorClaimed ?? 0)),
    inbox: senders.map((m) => ({ ...card(m), invitation: invites.find((i) => i.pilot === m.pilot)!.id })),
    ...((me.validThrough ?? 0) > now && { code: me.invitationCode, expiresAt: me.validThrough }),
  }
}

export async function manageMentors(db: Db, me: Member, c: MentorAction, now: number) {
  const col = members(db)
  let offer: MentorBoard['offer']
  switch (c?.action) {
    case 'view':
      break
    case 'code':
      await generate(db, me, now)
      break
    case 'invite':
      await invite(db, me, c.pilot, now)
      break
    case 'preview': {
      const teacher = await byCode(db, c.code, now)
      await freeSlot(db, teacher, me)
      offer = { ...card(teacher), code: c.code }
      break
    }
    case 'accept':
    case 'join':
      await bind(db, me, c, now)
      break
    case 'decline':
      if (typeof c.invitation !== 'string') fail(422, '邀请已失效')
      await col.updateOne({ pilot: me.pilot }, { $pull: { invitations: { id: c.invitation } } })
      break
    case 'leave': {
      if (typeof c.link !== 'string' || c.link.length !== 36) fail(422, '关系已变化')
      await writeTree(db, platform(me), async (expires) => {
        const result = await col.updateOne(
          {
            'mentor.link': c.link,
            'mentor.unlockAt': { $lte: now },
            $expr: { $lt: ['$$NOW', expires] },
            $or: [{ pilot: me.pilot }, { 'mentor.pilot': me.pilot }],
          },
          { $unset: { mentor: '' } },
        )
        if (!result.matchedCount) {
          const current = await col.findOne(
            { 'mentor.link': c.link, $or: [{ pilot: me.pilot }, { 'mentor.pilot': me.pilot }] },
            { projection: { 'mentor.unlockAt': 1 } },
          )
          if (current?.mentor && current.mentor.unlockAt > now)
            fail(422, '拜师满 ' + MENTOR_DAYS + ' 天后可解除')
          fail(422, '关系已解除，请刷新')
        }
      })
      break
    }
    default:
      fail(400, '无效操作')
  }
  return { ...(await mentorBoard(db, me.pilot, now)), ...(offer && { offer }) }
}

// Only Mongo's actual upsert result qualifies for the explicit "login and join" action.
export async function onInvitation(db: Db, me: Member, code: string, isNew: boolean, now: number) {
  try {
    const teacher = await byCode(db, code, now)
    if (me.mentor?.pilot === teacher.pilot) return { mentors: await mentorBoard(db, me.pilot, now) }
    if (isNew) {
      await bind(db, me, { action: 'join', code, pilot: teacher.pilot }, now)
      return { mentors: await mentorBoard(db, me.pilot, now), mentorBound: true }
    }
    return { mentors: await manageMentors(db, me, { action: 'preview', code }, now) }
  } catch (error) {
    return { mentorNotice: error instanceof HttpError ? error.message : '请在展柜查看师徒关系' }
  }
}
