import type { Document } from 'mongodb'
import type { AdminUsersPage } from '@/types/admin'
import { UNIT, type Profile } from '@/lib/miniGame'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { DAY, dayAt, midnight, type UserQuery } from './activity'

type PublicPlayer = {
  pilot: string
  activeAt?: number
  createdAt?: number
  profile: Pick<Profile, 'best' | 'flights' | 'units'>
}

const date = (ms?: number) => (ms == null ? null : new Date(ms).toISOString())

export async function wechatPlayers(query: UserQuery, now = new Date()): Promise<AdminUsersPage> {
  const limit =
    query.limit && Number.isSafeInteger(query.limit) && query.limit > 0 ? Math.min(100, query.limit) : 12
  const page =
    query.page && Number.isSafeInteger(query.page) && query.page > 0 ? Math.min(10000000, query.page) : 1
  const base = { users: [], wechat: [], limit, page, total: 0, generatedAt: now.toISOString() }
  if (!mongoEnabled()) return base
  const filter: Document = {}
  if (query.q?.trim()) {
    const pilot = query.q
      .trim()
      .replace(/^(?:wx:|#)/i, '')
      .toUpperCase()
    if (!/^[0-9A-F]{1,10}$/.test(pilot)) return base
    filter.pilot = new RegExp('^' + pilot)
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
    wechat: rows.map(({ pilot, activeAt, createdAt, profile }) => ({
      pilot,
      lastActiveAt: date(activeAt),
      createdAt: date(createdAt),
      flights: profile.flights,
      sparks: profile.units / UNIT,
      best: profile.best,
    })),
  }
}
