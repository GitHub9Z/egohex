import { getDb, closeDb, mongoEnabled } from './industry-db.mjs'
import { loadServerModules } from './load-server-modules.mjs'

const option = key => process.argv.slice(2).find(x => x.startsWith('--' + key + '='))?.split('=')[1]
const limit = Number(option('limit') ?? 100)
const after = option('after') ?? ''
const apply = process.argv.includes('--apply')
if (!mongoEnabled() || !Number.isSafeInteger(limit) || limit < 1 || limit > 5000) {
  throw new Error('需要 MONGODB_URI，--limit 范围为 1 至 5000')
}
if (apply && (!process.env.EMBEDDING_API_KEY?.trim() || !process.env.EMBEDDING_BASE_URL?.trim())) {
  throw new Error('请配置向量服务后再执行 --apply')
}

try {
  const db = await getDb()
  if (!apply) {
    const posts = await db.collection('posts').countDocuments({
      id: { $gt: after }, $or: [{ kind: 'blog' }, { kind: { $exists: false } }], repostOf: { $exists: false },
    })
    const legacyEvents = await db.collection('industry_events').countDocuments({
      industryIds: { $exists: false }, deletedAt: { $exists: false },
    })
    console.log({ dryRun: true, remainingPosts: posts, nextBatch: Math.min(posts, limit), legacyEvents })
  } else {
    loadServerModules(new Map([['@server/db/mongo', new URL('./industry-db.mjs', import.meta.url).href]]))
    const { backfillIndustryMatches } = await import('../server/industry/backfill.ts')
    let cursor = after
    do {
      const result = await backfillIndustryMatches(db, { after: cursor, limit })
      console.log(result)
      if (result.scanned < limit || !process.argv.includes('--all')) break
      cursor = result.after
    } while (true)
  }
} finally {
  await closeDb()
}
