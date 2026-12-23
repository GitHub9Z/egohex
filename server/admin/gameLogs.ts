import type { Document } from 'mongodb'
import { roundSparks } from '@/lib/starRewards'
import { validTrack } from '@/lib/jetRun'
import type { AdminFlight, AdminGamePage } from '@/types/admin'
import { getDb, mongoEnabled } from '@server/db/mongo'
import { DAY } from './activity'

type GameQuery = {
  source?: string
  q?: string
  userId?: string
  status?: string
  period?: string
  track?: string
  page?: number
}

const periods = new Map([
  ['24h', 1],
  ['7d', 7],
  ['30d', 30],
  ['90d', 90],
])
const limit = 12
type Stats = Pick<AdminGamePage, 'total' | 'players' | 'paid' | 'best'>
const empty: Stats = { total: 0, players: 0, paid: 0, best: 0 }

function lookupName(from: string, foreignField: string) {
  return {
    $lookup: {
      from,
      localField: 'userId',
      foreignField,
      as: from,
      pipeline: [{ $limit: 1 }, { $project: { _id: 0, displayName: 1 } }],
    },
  }
}

// 一局只有一行。统计使用最后一次已验证的累计值，避免重复计算中途存档。
export async function gameLogs(query: GameQuery = {}, now = new Date()): Promise<AdminGamePage> {
  const page =
    query.page && Number.isSafeInteger(query.page) && query.page > 0 ? Math.min(query.page, 10_000_000) : 1
  const paging = { generatedAt: now.toISOString(), page, limit }
  if (!mongoEnabled()) return { ...paging, rows: [], ...empty }
  const db = await getDb()
  const days = periods.get(query.period ?? '') ?? 7
  const match: Document = { startedAt: { $gte: new Date(+now - days * DAY), $lte: now } }
  const mini = query.source === 'wechat' || query.source === 'douyin'
  if (mini) match.source = query.source
  if (query.source === 'web') match.source = { $nin: ['wechat', 'douyin'] }
  const id = query.userId?.trim().slice(0, 128)
  if (id) match.userId = id
  if (query.track?.trim() && validTrack(Number(query.track))) match.track = Number(query.track)
  switch (query.status) {
    case 'pending':
      match['result.state'] = { $in: [null, 'checkpoint'] }
      break
    case 'exit':
    case 'crash':
      match['result.state'] = query.status
      break
    case 'won':
      match.award = { $gt: 0 }
      break
    case 'miss':
      match.award = 0
      break
  }
  const q = query.q?.trim().slice(0, 80)
  if (q) {
    const displayName = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    const [accounts, cards, pilots] = await Promise.all([
      mini ? [] : db.collection('users').distinct('id', { displayName }),
      mini ? [] : db.collection('user_cards').distinct('userId', { displayName }),
      query.source === 'web'
        ? []
        : db.collection('minigame_players').distinct('pilot', { 'identity.name': displayName }),
    ])
    const pilot = q.replace(/^(?:wx:|tt:|#)/i, '').toUpperCase()
    match.$or = [
      { _id: q },
      ...(pilots.length ? [{ pilot: { $in: pilots } }] : []),
      { userId: { $in: [...new Set([q, ...accounts, ...cards])] } },
      ...(/^[A-F0-9]{1,10}$/.test(pilot) ? [{ pilot: new RegExp('^' + pilot) }] : []),
    ]
  }

  const [report] = await db
    .collection('game_run_logs')
    .aggregate<{ rows: AdminFlight[]; totals: Stats[] }>(
      [
        { $match: match },
        { $sort: { startedAt: -1, _id: -1 } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: '$userId',
                  total: { $sum: 1 },
                  best: { $max: { $ifNull: ['$result.meters', 0] } },
                  paid: { $sum: { $add: [{ $ifNull: ['$result.sparks', 0] }, { $ifNull: ['$award', 0] }] } },
                },
              },
              {
                $group: {
                  _id: null,
                  players: { $sum: 1 },
                  total: { $sum: '$total' },
                  best: { $max: '$best' },
                  paid: { $sum: '$paid' },
                },
              },
              { $unset: '_id' },
            ],
            rows: [
              { $skip: (page - 1) * limit },
              { $limit: limit },
              lookupName('user_cards', 'userId'),
              lookupName('users', 'id'),
              {
                $lookup: {
                  from: 'minigame_players',
                  localField: 'pilot',
                  foreignField: 'pilot',
                  as: 'players',
                  pipeline: [
                    { $project: { _id: 0, 'identity.name': 1, 'identity.avatarUrl': 1 } },
                    { $limit: 1 },
                  ],
                },
              },
              {
                $project: {
                  _id: 0,
                  id: '$_id',
                  userId: 1,
                  source: { $ifNull: ['$source', 'web'] },
                  pilot: 1,
                  avatarUrl: { $first: '$players.identity.avatarUrl' },
                  partial: 1,
                  track: 1,
                  name: {
                    $let: {
                      vars: {
                        card: { $first: '$user_cards.displayName' },
                        account: { $first: '$users.displayName' },
                      },
                      in: {
                        $cond: [
                          { $in: ['$source', ['wechat', 'douyin']] },
                          { $ifNull: [{ $first: '$players.identity.name' }, { $concat: ['#', '$pilot'] }] },
                          { $cond: [{ $gt: ['$$card', ''] }, '$$card', { $ifNull: ['$$account', ''] }] },
                        ],
                      },
                    },
                  },
                  startedAt: { $toString: '$startedAt' },
                  state: { $ifNull: ['$result.state', 'launched'] },
                  ticks: '$result.ticks',
                  meters: '$result.meters',
                  coins: '$result.coins',
                  rides: '$result.rides',
                  gross: '$result.gross',
                  sparks: '$result.sparks',
                  share: '$result.share',
                  draw: '$result.draw',
                  cargo: '$result.cargo',
                  savedAt: { $cond: ['$result.savedAt', { $toString: '$result.savedAt' }, '$$REMOVE'] },
                  award: 1,
                  drawnAt: { $cond: ['$drawnAt', { $toString: '$drawnAt' }, '$$REMOVE'] },
                },
              },
            ],
          },
        },
      ],
      { allowDiskUse: true },
    )
    .toArray()
  const totals = report.totals[0] ?? empty
  return { ...paging, rows: report.rows, ...totals, paid: roundSparks(totals.paid) }
}
