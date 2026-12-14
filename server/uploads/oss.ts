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

/** 私有 bucket 的临时读地址；每次访问 /api/uploads/<id> 重新签发 */
export function ossSignedUrl(key: string, ttlSeconds = 3600): string {
  const c = cfg()
  if (!c) return ''
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds
  const resource = `/${c.bucket}/${key}`
  const signature = createHmac('sha1', c.keySecret).update(`GET\n\n\n${expires}\n${resource}`).digest('base64')
  const base = ossObjectUrl(key)
  const q = `OSSAccessKeyId=${encodeURIComponent(c.keyId)}&Expires=${expires}&Signature=${encodeURIComponent(signature)}`
  return `${base}${base.includes('?') ? '&' : '?'}${q}`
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
