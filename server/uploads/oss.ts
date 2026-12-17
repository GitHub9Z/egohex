import { createHash, createHmac } from 'node:crypto'

/** 阿里云 OSS 直传：图片处理完统一放对象存储，公网走 bucket 域名或自定义 CDN */
type OssConfig = {
  bucket: string
  endpoint: string
  keyId: string
  keySecret: string
  publicBase: string
}

function cfg(): OssConfig | null {
  const bucket = (process.env.ALIYUN_OSS_BUCKET ?? '').trim()
  const endpoint = (process.env.ALIYUN_OSS_ENDPOINT ?? '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '')
  const keyId = (process.env.ALIYUN_OSS_ACCESS_KEY_ID ?? process.env.ALIYUN_SMS_ACCESS_KEY_ID ?? '').trim()
  const keySecret = (
    process.env.ALIYUN_OSS_ACCESS_KEY_SECRET ?? process.env.ALIYUN_SMS_ACCESS_KEY_SECRET ?? ''
  ).trim()
  if (!bucket || !endpoint || !keyId || !keySecret) return null
  const publicBase = (process.env.ALIYUN_OSS_PUBLIC_BASE ?? '').trim().replace(/\/+$/, '')
  return { bucket, endpoint, keyId, keySecret, publicBase: publicBase || `https://${bucket}.${endpoint}` }
}

export function ossConfigured(): boolean {
  return cfg() !== null
}

export function ossObjectUrl(key: string): string {
  const c = cfg()
  if (!c) return ''
  return `${c.publicBase}/${key.split('/').map(encodeURIComponent).join('/')}`
}

/**
 * 私有 bucket 的临时读地址。过期时间按 30 分钟取整，同一窗口内签出的 URL 完全相同，
 * 浏览器才能复用 OSS 返回的 immutable 缓存；有效期始终 ≥ ttlSeconds。
 */
export function ossSignedUrl(key: string, ttlSeconds = 3600): string {
  const c = cfg()
  if (!c) return ''
  const step = 1800
  const expires = (Math.floor(Date.now() / 1000 / step) + 1) * step + ttlSeconds
  const resource = `/${c.bucket}/${key}`
  const signature = createHmac('sha1', c.keySecret).update(`GET\n\n\n${expires}\n${resource}`).digest('base64')
  const base = ossObjectUrl(key)
  const q = `OSSAccessKeyId=${encodeURIComponent(c.keyId)}&Expires=${expires}&Signature=${encodeURIComponent(signature)}`
  return `${base}${base.includes('?') ? '&' : '?'}${q}`
}

/** 生成浏览器可用的 OSS PUT 预签名地址；不要把 Secret 返回给前端 */
export function ossSignedPutUrl(key: string, contentType: string, ttlSeconds = 600): string {
  const c = cfg()
  if (!c) return ''
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds
  const resource = `/${c.bucket}/${key}`
  const signature = createHmac('sha1', c.keySecret)
    .update(`PUT\n\n${contentType}\n${expires}\n${resource}`)
    .digest('base64')
  // 直传必须走 bucket endpoint，不能走可能配置了 CDN/自定义域名的 publicBase
  const url = `https://${c.bucket}.${c.endpoint}/${key.split('/').map(encodeURIComponent).join('/')}`
  const q = `OSSAccessKeyId=${encodeURIComponent(c.keyId)}&Expires=${expires}&Signature=${encodeURIComponent(signature)}`
  return `${url}?${q}`
}

/** 直传完成后的服务端校验：对象必须真实存在 */
export async function headOssObject(key: string): Promise<{ size: number; contentType: string } | null> {
  const c = cfg()
  if (!c) return null
  const date = new Date().toUTCString()
  const resource = `/${c.bucket}/${key}`
  const signature = createHmac('sha1', c.keySecret).update(`HEAD\n\n\n${date}\n${resource}`).digest('base64')
  const url = `https://${c.bucket}.${c.endpoint}/${key.split('/').map(encodeURIComponent).join('/')}`
  const res = await fetch(url, {
    method: 'HEAD',
    headers: { Date: date, Authorization: `OSS ${c.keyId}:${signature}` },
    signal: AbortSignal.timeout(15_000),
  })
  if (!res.ok) return null
  return {
    size: Number(res.headers.get('content-length') ?? 0),
    contentType: (res.headers.get('content-type') ?? '').toLowerCase(),
  }
}

export async function deleteOssObject(key: string): Promise<void> {
  const c = cfg()
  if (!c) return
  const date = new Date().toUTCString()
  const resource = `/${c.bucket}/${key}`
  const signature = createHmac('sha1', c.keySecret).update(`DELETE\n\n\n${date}\n${resource}`).digest('base64')
  const url = `https://${c.bucket}.${c.endpoint}/${key.split('/').map(encodeURIComponent).join('/')}`
  await fetch(url, {
    method: 'DELETE',
    headers: { Date: date, Authorization: `OSS ${c.keyId}:${signature}` },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => {})
}

export async function putOssObject(key: string, body: Buffer, contentType: string): Promise<void> {
  const c = cfg()
  if (!c) throw new Error('OSS 未配置')
  const date = new Date().toUTCString()
  const contentMd5 = createHash('md5').update(body).digest('base64')
  const resource = `/${c.bucket}/${key}`
  const stringToSign = `PUT\n${contentMd5}\n${contentType}\n${date}\n${resource}`
  const signature = createHmac('sha1', c.keySecret).update(stringToSign).digest('base64')
  const url = `https://${c.bucket}.${c.endpoint}/${key.split('/').map(encodeURIComponent).join('/')}`
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Date: date,
      'Content-Type': contentType,
      'Content-MD5': contentMd5,
      'Cache-Control': 'public, max-age=31536000, immutable',
      Authorization: `OSS ${c.keyId}:${signature}`,
    },
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(180_000),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`OSS 上传失败 (${res.status}) ${detail.slice(0, 200)}`)
  }
}
