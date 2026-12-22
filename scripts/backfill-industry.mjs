import { getDb, closeDb, mongoEnabled } from './industry-db.mjs'
import { loadServerModules } from './load-server-modules.mjs'

const option = key => process.argv.slice(2).find(x => x.startsWith('--' + key + '='))?.split('=')[1]
const limit = Number(option('limit') ?? 100)
const after = option('after') ?? ''
const apply = process.argv.includes('--apply')
const enqueue = process.argv.includes('--queue-missing')
if (!mongoEnabled() || !Number.isSafeInteger(limit) || limit < 1 || limit > 5000) {
  throw new Error('需要 MONGODB_URI，--limit 范围为 1 至 5000')
}
if (apply && (!process.env.EMBEDDING_API_KEY?.trim() || !process.env.EMBEDDING_BASE_URL?.trim())) {
  throw new Error('请配置向量服务后再执行 --apply')
}

try {
  const db = await getDb()
  if (process.argv.includes('--audit')) {
    if (apply || enqueue) throw new Error('--audit 仅用于只读检查')
    loadServerModules(new Map([['@server/db/mongo', new URL('./industry-db.mjs', import.meta.url).href]]))
    const { auditIndustryEvents } = await import('../server/industry/audit.ts')
    console.log({ dryRun: true, ...await auditIndustryEvents(db) })
  } else if (enqueue) {
    loadServerModules(new Map([['@server/db/mongo', new URL('./industry-db.mjs', import.meta.url).href]]))
    const { queueMissingFacts } = await import('../server/industry/backfill.ts')
    console.log({ dryRun: !apply, ...await queueMissingFacts(db, { after, limit, apply }) })
  } else if (!apply) {
    const posts = await db.collection('posts').countDocuments({
      id: { $gt: after }, $or: [{ kind: 'blog' }, { kind: { $exists: false } }], repostOf: { $exists: false },
    })
    const legacyEvents = await db.collection('industry_events').countDocuments({
      industryIds: { $exists: false }, deletedAt: { $exists: false },
    })
    const [summary] = await db.collection('industry_events').aggregate([
      { $match: { deletedAt: { $exists: false } } },
      { $lookup: { from: 'event_evidence', localField: 'id', foreignField: 'eventId', as: 'links', pipeline: [
        { $match: { inactive: { $ne: true } } },
        { $lookup: { from: 'posts', localField: 'postId', foreignField: 'id', as: 'origin', pipeline: [
          { $match: { deletedAt: { $exists: false }, visibility: 'public' } }, { $project: { _id: 1 } },
        ] } },
        { $match: { 'origin.0': { $exists: true } } }, { $project: { 'matches.id': 1 } },
      ] } },
      { $group: { _id: null,
        withoutPublicSource: { $sum: { $cond: [{ $eq: [{ $size: '$links' }, 0] }, 1, 0] } },
        countMismatch: { $sum: { $cond: [{ $ne: [{ $size: '$links' }, '$evidenceCount'] }, 1, 0] } },
        unsupportedPrimary: { $sum: { $cond: [{ $anyElementTrue: [{ $map: { input: '$links', as: 'link',
          in: { $in: ['$industryId', { $ifNull: ['$$link.matches.id', ['$industryId']] }] } } }] }, 0, 1] } },
      } },
    ]).toArray()
    const jobs = await db.collection('posts').aggregate([
      { $match: { industryWork: { $exists: true } } },
      { $group: { _id: '$industryWork.status', count: { $sum: 1 } } },
    ]).toArray()
    console.log({ dryRun: true, remainingPosts: posts, nextBatch: Math.min(posts, limit), legacyEvents, summary, jobs })
  } else {
    loadServerModules(new Map([['@server/db/mongo', new URL('./industry-db.mjs', import.meta.url).href]]))
    const { backfillIndustryMatches } = await import('../server/industry/backfill.ts')
    let cursor = after
    for (;;) {
      const result = await backfillIndustryMatches(db, { after: cursor, limit })
      console.log(result)
      if (result.scanned < limit || !process.argv.includes('--all')) break
      cursor = result.after
    }
  }
} finally {
  await closeDb()
}
