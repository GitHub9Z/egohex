import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { Metadata, ResizeOptions } from 'sharp'
import { getDb } from '@server/db/mongo'
import { fail } from '@server/errors'
import { deleteOssObject, headOssObject, ossConfigured, ossSignedPutUrl, ossSignedUrl, putOssObject } from './oss'

export type UploadKind = 'avatar' | 'cover' | 'post' | 'video'

type UploadDoc = {
  id: string
  ownerId: string
  kind: UploadKind
  /** 本地模式为相对 UPLOAD_ROOT 的路径；OSS 模式为对象 key */
  path: string
  storage?: 'local' | 'oss'
  width: number
  height: number
  bytes: number
  /** 直传先写 pending，完成校验后才可被博客引用 */
  status?: 'pending' | 'ready'
  createdAt: string
}

/** docker-compose 已把 ./server/data 挂进容器；宿主目录需要对容器内 uid 1001 可写 */
const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR?.trim() || path.join(process.cwd(), 'server/data/uploads'))

export const UPLOAD_MAX_BYTES = 6 * 1024 * 1024
export const VIDEO_MAX_BYTES = 120 * 1024 * 1024
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'heif', 'avif'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const RESIZE: Record<UploadKind, ResizeOptions> = {
  avatar: { width: 512, height: 512, fit: 'cover' },
  cover: { width: 1500, height: 500, fit: 'cover' },
  post: { width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true },
  video: { width: 1, height: 1, fit: 'inside' },
}

export function isUploadKind(v: unknown): v is UploadKind {
  return v === 'avatar' || v === 'cover' || v === 'post' || v === 'video'
}

export function uploadUrl(id: string) {
  return `/api/uploads/${id}`
}

export function uploadIdFromUrl(url: string): string | null {
  const m = /^\/api\/uploads\/([0-9a-f-]{36})$/i.exec(url.trim())
  return m && UUID_RE.test(m[1]!) ? m[1]!.toLowerCase() : null
}

async function col() {
  const db = await getDb()
  return db.collection<UploadDoc>('uploads')
}

async function writeLocalUpload(rel: string, data: Buffer): Promise<void> {
  const abs = path.join(UPLOAD_ROOT, rel)
  try {
    await mkdir(path.dirname(abs), { recursive: true })
    await writeFile(abs, data)
  } catch (e) {
    console.error('[upload] write failed', abs, e)
    fail(500, '图片保存失败，请联系运维检查上传目录权限')
  }
}

/**
 * 统一转成 webp：自动按 EXIF 转正后丢掉全部元数据（含 GPS），并按用途裁切/限尺寸。
 * 解码失败一律当作非图片拒绝，不信任客户端声明的 MIME。
 */
export async function saveUpload(ownerId: string, kind: UploadKind, input: Buffer) {
  if (input.byteLength > UPLOAD_MAX_BYTES) fail(413, '图片不能超过 6MB')

  let meta: Metadata
  try {
    meta = await sharp(input, { limitInputPixels: 40_000_000 }).metadata()
  } catch {
    fail(400, '无法识别的图片文件')
  }
  if (!meta.format || !ACCEPTED_FORMATS.has(meta.format)) fail(400, '仅支持 JPG、PNG、WebP、GIF、HEIC 图片')

  let working = input
  // sharp 的预编译包没有 HEVC 解码器，iPhone 的 HEIC 会在这里失败；先转成 JPEG 再处理
  const brand = input.subarray(8, 12).toString('ascii').toLowerCase()
  if (meta.format === 'heif' && ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs'].includes(brand)) {
    try {
      // 动态加载，避免 HEIC 解码器初始化失败拖垮普通 JPG/PNG 上传
      const { default: heicConvert } = await import('heic-convert')
      const jpeg = await heicConvert({ buffer: input, format: 'JPEG', quality: 0.92 })
      working = Buffer.from(jpeg)
      meta = await sharp(working, { limitInputPixels: 40_000_000 }).metadata()
    } catch (e) {
      console.error('[upload] heic decode failed', e)
      fail(400, '这张 HEIC 图片解码失败，请换成 JPG/PNG 再试')
    }
  }
  let data: Buffer
  let info: { width: number; height: number }
  try {
    const converted = await sharp(working, { limitInputPixels: 40_000_000, animated: false })
      .rotate()
      .resize(RESIZE[kind])
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true })
    data = converted.data
    info = converted.info
  } catch (e) {
    console.error('[upload] image convert failed', e)
    fail(400, '图片处理失败，请换一张图片再试')
  }

  const id = randomUUID()
  const day = new Date().toISOString().slice(0, 10)
  const useOss = ossConfigured()
  let rel = useOss ? `uploads/${day}/${id}.webp` : path.join(day, `${id}.webp`)
  let storage: 'local' | 'oss' = useOss ? 'oss' : 'local'
  if (useOss) {
    try {
      await putOssObject(rel, data, 'image/webp')
    } catch (e) {
      console.error('[upload] oss put failed, falling back to local', rel, e)
      storage = 'local'
      rel = path.join(day, `${id}.webp`)
      await writeLocalUpload(rel, data)
    }
  } else {
    await writeLocalUpload(rel, data)
  }

  await (await col()).insertOne({
    id,
    ownerId,
    kind,
    path: rel,
    storage,
    width: info.width,
    height: info.height,
    bytes: data.byteLength,
    createdAt: new Date().toISOString(),
  })
  return { id, url: uploadUrl(id), width: info.width, height: info.height }
}

/** 视频原样存 OSS/本地，不做转码；发布时只允许引用本人上传的 video */
export async function saveVideoUpload(ownerId: string, input: Buffer) {
  if (input.byteLength > VIDEO_MAX_BYTES) fail(413, '视频不能超过 120MB')
  const head = input.subarray(0, 16)
  const isMp4 = head.subarray(4, 8).toString('ascii') === 'ftyp'
  const isWebm = head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  if (!isMp4 && !isWebm) fail(400, '仅支持 MP4 或 WebM 视频')
  const ext = isMp4 ? 'mp4' : 'webm'
  const contentType = isMp4 ? 'video/mp4' : 'video/webm'
  const id = randomUUID()
  const day = new Date().toISOString().slice(0, 10)
  const useOss = ossConfigured()
  let rel = useOss ? `uploads/${day}/${id}.${ext}` : path.join(day, `${id}.${ext}`)
  let storage: 'local' | 'oss' = useOss ? 'oss' : 'local'
  if (useOss) {
    try {
      await putOssObject(rel, input, contentType)
    } catch (e) {
      console.error('[upload] oss video put failed, falling back to local', rel, e)
      storage = 'local'
      rel = path.join(day, `${id}.${ext}`)
      await writeLocalUpload(rel, input)
    }
  } else {
    await writeLocalUpload(rel, input)
  }
  await (await col()).insertOne({
    id,
    ownerId,
    kind: 'video',
    path: rel,
    storage,
    width: 0,
    height: 0,
    bytes: input.byteLength,
    status: 'ready',
    createdAt: new Date().toISOString(),
  })
  return { id, url: uploadUrl(id) }
}

export type DirectUploadKind = 'post' | 'video'

const DIRECT_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'])
const DIRECT_VIDEO_TYPES = new Set(['video/mp4', 'video/webm'])

function directExtension(kind: DirectUploadKind, contentType: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'image/avif': 'avif', 'image/heic': 'heic', 'image/heif': 'heif',
    'video/mp4': 'mp4', 'video/webm': 'webm',
  }
  return map[contentType] ?? (kind === 'video' ? 'mp4' : 'bin')
}

export function isDirectContentType(kind: DirectUploadKind, contentType: string): boolean {
  return kind === 'video' ? DIRECT_VIDEO_TYPES.has(contentType) : DIRECT_IMAGE_TYPES.has(contentType)
}

/** 图片/视频通用直传凭证；key 由服务端生成，前端无法指定对象路径 */
export async function createDirectUploadTicket(
  ownerId: string,
  kind: DirectUploadKind,
  contentType: string,
  expectedBytes = 0,
) {
  if (!ossConfigured()) fail(503, 'OSS 未配置，暂时使用普通上传')
  if (!isDirectContentType(kind, contentType)) fail(400, kind === 'video' ? '仅支持 MP4 或 WebM 视频' : '不支持的图片格式')
  const limit = kind === 'video' ? VIDEO_MAX_BYTES : UPLOAD_MAX_BYTES
  if (expectedBytes > limit) fail(413, kind === 'video' ? '视频不能超过 120MB' : '图片不能超过 6MB')
  const ext = directExtension(kind, contentType)
  const id = randomUUID()
  const day = new Date().toISOString().slice(0, 10)
  const key = `uploads/${day}/${id}.${ext}`
  await (await col()).insertOne({
    id,
    ownerId,
    kind,
    path: key,
    storage: 'oss',
    width: 0,
    height: 0,
    bytes: expectedBytes,
    status: 'pending',
    createdAt: new Date().toISOString(),
  })
  return {
    id,
    uploadUrl: ossSignedPutUrl(key, contentType),
    contentType,
    expiresIn: 600,
  }
}

export async function createVideoUploadTicket(ownerId: string, contentType: 'video/mp4' | 'video/webm') {
  return createDirectUploadTicket(ownerId, 'video', contentType)
}

/** 直传完成后由服务端 HEAD 对象，确认大小/类型再标记可用 */
export async function completeDirectUpload(ownerId: string, id: string) {
  if (!UUID_RE.test(id)) fail(400, '上传记录无效')
  const doc = await (await col()).findOne({ id, ownerId })
  if (!doc || (doc.kind !== 'video' && doc.kind !== 'post')) fail(404, '上传记录不存在')
  if (doc.status === 'ready') return { id: doc.id, url: uploadUrl(doc.id) }
  const head = await headOssObject(doc.path)
  if (!head) fail(400, '文件还没有上传完成')
  if (head.size <= 0) fail(400, '上传的文件为空')
  const limit = doc.kind === 'video' ? VIDEO_MAX_BYTES : UPLOAD_MAX_BYTES
  if (head.size > limit) {
    await deleteOssObject(doc.path)
    fail(413, doc.kind === 'video' ? '视频不能超过 120MB' : '图片不能超过 6MB')
  }
  const expected = doc.kind === 'video' ? 'video/' : 'image/'
  if (!head.contentType.startsWith(expected)) {
    await deleteOssObject(doc.path)
    fail(400, doc.kind === 'video' ? 'OSS 返回的文件不是视频' : 'OSS 返回的文件不是图片')
  }
  await (await col()).updateOne({ id, ownerId }, { $set: { bytes: head.size, status: 'ready' } })
  return { id, url: uploadUrl(id) }
}

export async function completeVideoUpload(ownerId: string, id: string) {
  const doc = await (await col()).findOne({ id, ownerId, kind: 'video' })
  if (!doc) fail(404, '上传记录不存在')
  return completeDirectUpload(ownerId, id)
}

export async function readUpload(id: string): Promise<{ redirect?: string; data?: Buffer } | null> {
  if (!UUID_RE.test(id)) return null
  const doc = await (await col()).findOne({ id: id.toLowerCase() })
  if (!doc || doc.status === 'pending') return null
  if (doc.storage === 'oss') {
    const redirect = ossSignedUrl(doc.path)
    return redirect ? { redirect } : null
  }
  const abs = path.resolve(UPLOAD_ROOT, doc.path)
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) return null
  try {
    return { data: await readFile(abs) }
  } catch {
    return null
  }
}

/** 只允许引用自己上传、且用途匹配的图片，防止盗用别人的图或塞入外链 */
export async function filterOwnedUploadUrls(
  ownerId: string,
  urls: string[],
  kinds: UploadKind[],
): Promise<string[]> {
  const ids = urls.map(uploadIdFromUrl).filter((x): x is string => Boolean(x))
  if (!ids.length) return []
  const rows = await (await col()).find({ id: { $in: ids }, ownerId, kind: { $in: kinds }, $or: [{ status: { $exists: false } }, { status: 'ready' }] }).toArray()
  const ok = new Set(rows.map((r) => r.id))
  return ids.filter((id) => ok.has(id)).map(uploadUrl)
}
