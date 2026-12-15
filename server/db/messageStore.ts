import type { Db } from 'mongodb'

/** All inbox records share this collection. Never query by id or recipient alone. */
export const MESSAGE_COLLECTION = 'dm_messages'

const migrationId = 'typed-inbox-v1'

export async function ensureMessageStore(db: Db) {
  const rows = db.collection(MESSAGE_COLLECTION)
  const migrations = db.collection<{ _id: string; completedAt: Date }>('schema_migrations')

  const notices = { partialFilterExpression: { kind: 'notification' } }
  const requests = { partialFilterExpression: { kind: 'friend_request' } }
  await rows.createIndex({ userLow: 1, userHigh: 1, createdAt: -1 })
  await rows.createIndex({ createdAt: -1 })
  await rows.createIndex({ kind: 1, userHigh: 1, userLow: 1, createdAt: -1 }, {
    partialFilterExpression: { kind: 'direct' },
  })
  await rows.createIndex({ kind: 1, userId: 1, createdAt: -1 }, notices)
  await rows.createIndex({ kind: 1, userId: 1, readAt: 1 }, notices)
  await rows.createIndex({ kind: 1, fromId: 1, toId: 1, status: 1 }, requests)
  await rows.createIndex({ kind: 1, toId: 1, status: 1, createdAt: -1 }, requests)
  await rows.createIndex({ kind: 1, status: 1, expiresAt: 1 }, requests)
  await rows.createIndex({ kind: 1, id: 1 }, { ...requests, unique: true })
  if (await migrations.findOne({ _id: migrationId })) return

  // No collection drops or push delivery. Source ids make a retry after an
  // interruption safe, even if another process already handled a request.
  await rows.updateMany(
    { kind: { $exists: false }, userLow: { $exists: true }, userHigh: { $exists: true } },
    { $set: { kind: 'direct' } },
  )
  for (const [source, kind] of [['friend_requests', 'friend_request'], ['notifications', 'notification']] as const) {
    // A request used to generate a second notification. Its original request
    // is authoritative, including referral, escrow, read and expiry state.
    const match = kind === 'notification' ? { type: { $nin: ['friend_request', 'dm_request'] } } : {}
    await db.collection(source).aggregate([
      { $match: match },
      { $set: { kind, _id: { $concat: [source + ':', { $toString: '$_id' }] } } },
      { $merge: { into: MESSAGE_COLLECTION, on: '_id', whenMatched: 'keepExisting', whenNotMatched: 'insert' } },
    ]).toArray()
  }
  await migrations.updateOne(
    { _id: migrationId }, { $setOnInsert: { completedAt: new Date() } }, { upsert: true },
  )
}

export function pairKey(a: string, b: string): { userLow: string; userHigh: string } {
  return a < b ? { userLow: a, userHigh: b } : { userLow: b, userHigh: a }
}

export type DirectSummary = { lastAt: string; lastBody: string; unread: number }

export async function readDirectSummaries(
  db: Db,
  userId: string,
  peerIds: string[],
  reads: Map<string, string>,
  countOnly: boolean,
) {
  const byPeer = new Map<string, DirectSummary>()
  if (!peerIds.length) return byPeer
  const messages = db.collection(MESSAGE_COLLECTION)
  // Use the pair/time index for unread ranges. Badge refreshes fetch neither
  // message bodies nor profiles, and long threads stay inside MongoDB.
  for (let offset = 0; offset < peerIds.length; offset += 100) {
    const batch = peerIds.slice(offset, offset + 100)
    const ranges = batch.map((id) => ({
      ...pairKey(userId, id), senderId: id, createdAt: { $gt: reads.get(id) ?? '' },
    }))
    const unread = await messages.aggregate<{ _id: string; count: number }>([
      { $match: { kind: 'direct', $or: ranges } },
      { $group: { _id: '$senderId', count: { $sum: 1 } } },
    ]).toArray()
    for (const row of unread) byPeer.set(row._id, { lastAt: '', lastBody: '', unread: row.count })
  }
  if (!countOnly) {
    const latest = messages.aggregate<{ _id: string; last: { body: string; createdAt: string } }>([
      { $match: { kind: 'direct', $or: [
        { userLow: userId, userHigh: { $in: peerIds } },
        { userHigh: userId, userLow: { $in: peerIds } },
      ] } },
      { $group: {
        _id: { $cond: [{ $eq: ['$userLow', userId] }, '$userHigh', '$userLow'] },
        last: { $top: { sortBy: { createdAt: -1, _id: -1 }, output: { body: '$body', createdAt: '$createdAt' } } },
      } },
    ])
    for await (const { _id, last } of latest) {
      byPeer.set(_id, { lastBody: last.body, lastAt: last.createdAt, unread: byPeer.get(_id)?.unread ?? 0 })
    }
  }
  return byPeer
}
