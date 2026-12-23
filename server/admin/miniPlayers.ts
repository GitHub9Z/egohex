import type { Document } from 'mongodb'
import type { AdminUsersPage } from '@/types/admin'
import { UNIT, type Profile, type MiniPlatform, type PilotIdentity } from '@/lib/miniGame'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { DAY, dayAt, midnight, type UserQuery } from './activity'

type PublicPlayer = {
  identity?: PilotIdentity
  pilot: string
  activeAt?: number
  createdAt?: number
  profile: Pick<Profile, 'best' | 'flights' | 'units'>
}

const date = (ms?: number) => (ms == null ? null : new Date(ms).toISOString())

export async function miniPlayers(
  query: UserQuery,
  now = new Date(),
  platform: MiniPlatform = 'wechat',
): Promise<AdminUsersPage> {
  const limit =
    query.limit && Number.isSafeInteger(query.limit) && query.limit > 0 ? Math.min(100, query.limit) : 12
  const page =
    query.page && Number.isSafeInteger(query.page) && query.page > 0 ? Math.min(10000000, query.page) : 1
  const base = { users: [], [platform]: [], limit, page, total: 0, generatedAt: now.toISOString() }
  if (!mongoEnabled()) return base
  const filter: Document = { platform: platform === 'douyin' ? 'douyin' : { $in: ['wechat', null] } }
  if (query.q?.trim()) {
    const q = query.q.trim().slice(0, 80)
    const pilot = q.replace(/^(?:wx:|tt:|#)/i, '').toUpperCase()
    const name = new RegExp(q.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [
      ...(!/^(?:wx:|tt:|#)/i.test(q) ? [{ 'identity.name': name }] : []),
      ...(/^[0-9A-F]{1,10}$/.test(pilot) ? [{ pilot: new RegExp('^' + pilot) }] : []),
    ]
    if (!filter.$or.length) return base
  }
  const since = new Map([
    ['today', Date.parse(midnight(dayAt(+now)))],
    ['24h', +now - DAY],
    ['7d', +now - 7 * DAY],
    ['30d', +now - 30 * DAY],
  ]).get(query.period ?? '')
  if (since != null) filter.activeAt = { $gte: since, $lte: +now }
  const field =
    query.sort === 'flights' ? 'profile.flights' : query.sort === 'registered' ? 'createdAt' : 'activeAt'
  const players = (await getDb()).collection<PublicPlayer>('minigame_players')
  const [total, rows] = await Promise.all([
    players.countDocuments(filter),
    players
      .find(filter, {
        projection: {
          _id: 0,
          pilot: 1,
          'identity.name': 1,
          'identity.avatarUrl': 1,
          activeAt: 1,
          createdAt: 1,
          'profile.best': 1,
          'profile.units': 1,
          'profile.flights': 1,
        },
      })
      .sort({ [field]: -1, pilot: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
  ])
  return {
    ...base,
    total,
    [platform]: rows.map(({ pilot, identity, activeAt, createdAt, profile }) => ({
      ...(identity && { name: identity.name, avatarUrl: identity.avatarUrl }),
      pilot,
      lastActiveAt: date(activeAt),
      createdAt: date(createdAt),
      flights: profile.flights,
      sparks: profile.units / UNIT,
      best: profile.best,
    })),
  }
}
