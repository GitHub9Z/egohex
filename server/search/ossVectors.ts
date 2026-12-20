import { createHash, createHmac } from 'node:crypto'

type Cfg = { ak: string; sk: string; accountId: string; region: string; bucket: string; postIndex: string; peopleIndex: string }
function cfg(): Cfg | null {
  const ak = (process.env.ALIYUN_OSS_ACCESS_KEY_ID ?? process.env.ALIYUN_SMS_ACCESS_KEY_ID ?? '').trim()
  const sk = (process.env.ALIYUN_OSS_ACCESS_KEY_SECRET ?? process.env.ALIYUN_SMS_ACCESS_KEY_SECRET ?? '').trim()
  const accountId = (process.env.ALIYUN_ACCOUNT_ID ?? '').trim()
  const bucket = (process.env.OSS_VECTOR_BUCKET ?? '').trim()
  if (!ak || !sk || !accountId || !bucket) return null
  return { ak, sk, accountId, region: (process.env.OSS_VECTOR_REGION ?? 'cn-beijing').trim(), bucket, postIndex: (process.env.OSS_VECTOR_POSTS_INDEX ?? 'postsindex').trim(), peopleIndex: (process.env.OSS_VECTOR_PEOPLE_INDEX ?? 'peopleindex').trim() }
}
export function ossVectorsConfigured(): boolean { return cfg() !== null }
export function ossVectorsWriteEnabled(): boolean { return cfg() !== null && (process.env.OSS_VECTOR_WRITE_MODE ?? 'dual') !== 'off' }
export function ossVectorsReadEnabled(): boolean { return cfg() !== null && (process.env.OSS_VECTOR_READ_MODE ?? 'mongo') === 'oss' }

const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')
const hmac = (key: Buffer | string, s: string) => createHmac('sha256', key).update(s).digest()


async function request(op: 'putVectors' | 'queryVectors' | 'deleteVectors', body: unknown): Promise<Record<string, unknown> | null> {
  const c = cfg(); if (!c) return null
  const now = new Date(); const iso = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z'); const date = iso.slice(0, 8)
  const host = `${c.bucket}-${c.accountId}.${c.region}.oss-vectors.aliyuncs.com`
  const payload = JSON.stringify(body)
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-oss-content-sha256': 'UNSIGNED-PAYLOAD', 'x-oss-date': iso }
  const canonicalHeaders = Object.entries(headers).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => `${k}:${v}\n`).join('')
  const scope = `${date}/${c.region}/oss/aliyun_v4_request`
  const canonicalUri = `/acs:ossvector:${c.region}:${c.accountId}:${c.bucket}/`.replace(/:/g, '%3A')
  const canonicalRequest = `POST\n${canonicalUri}\n${op}\n${canonicalHeaders}\n\nUNSIGNED-PAYLOAD`
  const stringToSign = `OSS4-HMAC-SHA256\n${iso}\n${scope}\n${sha256(canonicalRequest)}`
  const kDate = hmac(`aliyun_v4${c.sk}`, date)
  const kRegion = hmac(kDate, c.region)
  const kOss = hmac(kRegion, 'oss')
  const kSigning = hmac(kOss, 'aliyun_v4_request')
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex')
  const authorization = `OSS4-HMAC-SHA256 Credential=${c.ak}/${scope},Signature=${signature}`
  try {
    const res = await fetch(`https://${host}/?${op}`, { method: 'POST', headers: { ...headers, Host: host, Authorization: authorization }, body: payload, signal: AbortSignal.timeout(8000) })
    if (!res.ok) { console.error('[oss-vectors]', op, res.status, (await res.text().catch(()=>'')).slice(0,300)); return null }
    return (await res.json().catch(() => ({}))) as Record<string, unknown>
  } catch (e) { console.error('[oss-vectors] network', e); return null }
}

export async function upsertPostVector(key: string, vector: number[], metadata: Record<string, unknown>): Promise<void> {
  const c = cfg(); if (!c || !ossVectorsWriteEnabled()) return
  await request('putVectors', { indexName: c.postIndex, vectors: [{ key, data: { float32: vector }, metadata }] })
}
export async function removePostVector(key: string): Promise<void> {
  const c = cfg()
  if (c && ossVectorsWriteEnabled()) await request('deleteVectors', { indexName: c.postIndex, keys: [key] })
}
export async function upsertPersonVector(key: string, vector: number[], metadata: Record<string, unknown>): Promise<void> {
  const c = cfg(); if (!c || !ossVectorsWriteEnabled()) return
  await request('putVectors', { indexName: c.peopleIndex, vectors: [{ key, data: { float32: vector }, metadata }] })
}
export async function queryPostVectors(vector: number[], topK = 12, filter?: Record<string, unknown>): Promise<{ id: string; similarity: number }[]> {
  const c = cfg(); if (!c || !ossVectorsReadEnabled()) return []
  const data = await request('queryVectors', { indexName: c.postIndex, queryVector: { float32: vector }, ...(filter ? { filter } : {}), returnDistance: true, returnMetadata: true, topK })
  const rows = (data?.vectors ?? []) as { key?: string; distance?: number }[]
  return rows.map((r) => ({ id: String(r.key ?? ''), similarity: 1 - Number(r.distance ?? 1) })).filter((r) => r.id)
}
