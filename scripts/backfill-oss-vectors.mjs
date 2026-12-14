import { createHash, createHmac } from 'node:crypto'
import { MongoClient } from 'mongodb'

const ak = (process.env.ALIYUN_OSS_ACCESS_KEY_ID || process.env.ALIYUN_SMS_ACCESS_KEY_ID || '').trim()
const sk = (process.env.ALIYUN_OSS_ACCESS_KEY_SECRET || process.env.ALIYUN_SMS_ACCESS_KEY_SECRET || '').trim()
const accountId = (process.env.ALIYUN_ACCOUNT_ID || '').trim()
const bucket = (process.env.OSS_VECTOR_BUCKET || '').trim()
const region = (process.env.OSS_VECTOR_REGION || 'cn-beijing').trim()
const postIndex = (process.env.OSS_VECTOR_POSTS_INDEX || 'postsindex').trim()
const peopleIndex = (process.env.OSS_VECTOR_PEOPLE_INDEX || 'peopleindex').trim()
const dimension = Number(process.env.EMBEDDING_DIMENSION || 1024)

if (!ak || !sk || !accountId || !bucket || !process.env.MONGODB_URI) {
  console.error('Missing OSS vector or MongoDB configuration')
  process.exit(2)
}

const hmac = (key, value) => createHmac('sha256', key).update(value).digest()
const sha256 = (value) => createHash('sha256').update(value).digest('hex')
const encode = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

async function putVectors(indexName, vectors) {
  if (!vectors.length) return
  const now = new Date()
  const iso = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const date = iso.slice(0, 8)
  const host = `${bucket}-${accountId}.${region}.oss-vectors.aliyuncs.com`
  const payload = JSON.stringify({ indexName, vectors })
  const headers = {
    'content-type': 'application/json',
    'x-oss-content-sha256': 'UNSIGNED-PAYLOAD',
    'x-oss-date': iso,
  }
  const canonicalHeaders = Object.entries(headers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}\n`)
    .join('')
  const scope = `${date}/${region}/oss/aliyun_v4_request`
  const canonicalUri = `/acs:ossvector:${region}:${accountId}:${bucket}/`.replace(/:/g, '%3A')
  const canonicalRequest = `POST\n${canonicalUri}\nputVectors\n${canonicalHeaders}\n\nUNSIGNED-PAYLOAD`
  const stringToSign = `OSS4-HMAC-SHA256\n${iso}\n${scope}\n${sha256(canonicalRequest)}`
  const kDate = hmac(`aliyun_v4${sk}`, date)
  const kRegion = hmac(kDate, region)
  const kOss = hmac(kRegion, 'oss')
  const kSigning = hmac(kOss, 'aliyun_v4_request')
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex')
  const res = await fetch(`https://${host}/?putVectors`, {
    method: 'POST',
    headers: { ...headers, Host: host, Authorization: `OSS4-HMAC-SHA256 Credential=${ak}/${scope},Signature=${signature}` },
    body: payload,
  })
  if (!res.ok) throw new Error(`${indexName} ${res.status} ${(await res.text()).slice(0, 300)}`)
}

function batches(rows, size) {
  const out = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}

const client = new MongoClient(process.env.MONGODB_URI)
await client.connect()
const db = client.db()
const postRows = await db.collection('post_embeddings').find({}).toArray()
const peopleRows = await db.collection('person_embeddings').find({}).toArray()

const postIds = postRows.map((row) => row.postId).filter(Boolean)
const postDocs = postIds.length
  ? await db.collection('posts').find({ id: { $in: postIds } }).project({ id: 1, authorId: 1, title: 1, kind: 1, visibility: 1, industryIds: 1, createdAt: 1 }).toArray()
  : []
const postMeta = new Map(postDocs.map((post) => [post.id, post]))

let postWritten = 0
let postSkipped = 0
for (const batch of batches(postRows, 100)) {
  const vectors = batch
    .filter((row) => Array.isArray(row.vector) && row.vector.length === dimension)
    .map((row) => {
      const meta = postMeta.get(row.postId)
      postWritten += 1
      return { key: String(row.postId), data: { float32: row.vector }, metadata: { postId: String(row.postId), authorId: String(meta?.authorId ?? ''), title: String(meta?.title ?? '').slice(0, 200), kind: String(meta?.kind ?? 'blog'), visibility: String(meta?.visibility ?? 'public'), industryId: String(meta?.industryIds?.[0] ?? ''), createdAt: Date.parse(meta?.createdAt ?? '') || 0 } }
    })
  postSkipped += batch.length - vectors.length
  await putVectors(postIndex, vectors)
  console.log(`posts ${postWritten}/${postRows.length}`)
}

let peopleWritten = 0
let peopleSkipped = 0
for (const batch of batches(peopleRows, 100)) {
  const vectors = batch
    .filter((row) => Array.isArray(row.vector) && row.vector.length === dimension)
    .map((row) => {
      peopleWritten += 1
      return { key: String(row.userId), data: { float32: row.vector }, metadata: { userId: String(row.userId), name: '' } }
    })
  peopleSkipped += batch.length - vectors.length
  await putVectors(peopleIndex, vectors)
  console.log(`people ${peopleWritten}/${peopleRows.length}`)
}

console.log(JSON.stringify({ posts: { total: postRows.length, written: postWritten, skipped: postSkipped }, people: { total: peopleRows.length, written: peopleWritten, skipped: peopleSkipped } }))
await client.close()
