import { randomUUID } from 'node:crypto'
import { industryNode } from '@/data/industryTaxonomy'
import { getDb } from '@server/db/mongo'
import { ensureCourseIndexes } from './indexes'
import { ensureOfficialCourses } from './official'
import { fail } from '@server/errors'
import { collection as petCollection } from '@server/pet/records'
import { getPetWallet } from '@server/pet/store'
import { getUserCardsByIds, type UserCardDoc } from '@server/profile/cardRepository'
import { filterOwnedUploadUrls } from '@server/uploads/store'
import type {
  CourseDoc,
  CourseListResult,
  CoursePurchaseDoc,
  CourseView,
  CreateCourseInput,
} from '@/types/course'

const COURSES = 'courses'
const PURCHASES = 'course_purchases'
export const MAX_COURSE_PRICE = 100_000

const coursesCol = async () => (await getDb()).collection<CourseDoc>(COURSES)
const purchasesCol = async () => (await getDb()).collection<CoursePurchaseDoc>(PURCHASES)

function text(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function parsePrice(value: unknown) {
  const price = Number(value ?? 0)
  if (!Number.isFinite(price) || !Number.isInteger(price) || price < 0 || price > MAX_COURSE_PRICE)
    fail(400, `课程价格需为 0 到 ${MAX_COURSE_PRICE} 的整数火花`)
  return price
}

async function cleanCourseInput(authorId: string, input: Partial<CreateCourseInput>) {
  const title = text(input.title, 80)
  const summary = text(input.summary, 200)
  const description = text(input.description, 5000)
  const category = text(input.category, 24)
  const price = parsePrice(input.price)
  if (!title) fail(400, '请填写课程标题')
  const rawCover = text(input.coverUrl, 500)
  const rawVideo = text(input.videoUrl, 500)
  if (!description && !rawVideo) fail(400, '请填写课程介绍或上传课程视频')
  let coverUrl: string | undefined
  if (rawCover) {
    const [owned] = await filterOwnedUploadUrls(authorId, [rawCover], ['post', 'cover'])
    if (!owned) fail(400, '课程封面无效，请重新上传')
    coverUrl = owned
  }
  let videoUrl: string | undefined
  if (rawVideo) {
    const [owned] = await filterOwnedUploadUrls(authorId, [rawVideo], ['video'])
    if (!owned) fail(400, '课程视频无效，请重新上传')
    videoUrl = owned
  }
  return {
    title,
    summary,
    description,
    ...(coverUrl ? { coverUrl } : {}),
    ...(videoUrl ? { videoUrl } : {}),
    price,
    ...(category ? { category } : {}),
  }
}

function toView(
  doc: CourseDoc,
  viewerId: string | null,
  cards: Map<string, UserCardDoc>,
  purchased: boolean,
  includeContent: boolean,
): CourseView {
  const card = cards.get(doc.authorId)
  const owned = !!viewerId && viewerId === doc.authorId
  const locked = doc.price > 0 && !owned && !purchased
  const official = doc.official === true
  return {
    id: doc.id,
    authorId: doc.authorId,
    authorName: official ? doc.provider || 'EgoHex 官方' : card?.displayName || 'EgoHex 用户',
    ...(card?.image && !official ? { authorAvatar: card.image } : {}),
    title: doc.title,
    summary: doc.summary,
    ...(doc.coverUrl ? { coverUrl: doc.coverUrl } : {}),
    price: doc.price,
    ...(doc.category ? { category: doc.category } : {}),
    official,
    ...(doc.provider ? { provider: doc.provider } : {}),
    ...(doc.industryId ? { industryId: doc.industryId, industryName: industryNode(doc.industryId)?.name } : {}),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    owned,
    purchased,
    locked,
    ...(includeContent && !locked
      ? {
          description: doc.description,
          ...(doc.videoUrl ? { videoUrl: doc.videoUrl } : {}),
          ...(doc.externalUrl ? { externalUrl: doc.externalUrl } : {}),
        }
      : {}),
  }
}

async function hydrateCourses(
  docs: CourseDoc[],
  viewerId: string | null,
  includeContent: boolean,
): Promise<CourseView[]> {
  if (!docs.length) return []
  const ids = docs.map((doc) => doc.id)
  const [cards, purchases] = await Promise.all([
    getUserCardsByIds(docs.map((doc) => doc.authorId)),
    viewerId
      ? (await purchasesCol())
          .find({ userId: viewerId, courseId: { $in: ids } }, { projection: { courseId: 1 } })
          .toArray()
      : Promise.resolve([]),
  ])
  const bought = new Set(purchases.map((row) => row.courseId))
  return docs.map((doc) => toView(doc, viewerId, cards, bought.has(doc.id), includeContent))
}

export async function createCourse(authorId: string, input: Partial<CreateCourseInput>) {
  const cleaned = await cleanCourseInput(authorId, input)
  const now = new Date().toISOString()
  const doc: CourseDoc = {
    id: randomUUID(),
    authorId,
    ...cleaned,
    status: 'published',
    createdAt: now,
    updatedAt: now,
  }
  await (await coursesCol()).insertOne(doc)
  return getCourse(doc.id, authorId)
}

export async function updateCourse(id: string, authorId: string, input: Partial<CreateCourseInput>) {
  const col = await coursesCol()
  const doc = await col.findOne({ id })
  if (!doc) fail(404, '课程不存在')
  if (doc.authorId !== authorId) fail(403, '只能编辑自己上传的课程')
  const merged: Partial<CreateCourseInput> = {
    title: input.title ?? doc.title,
    summary: input.summary ?? doc.summary,
    description: input.description ?? doc.description,
    coverUrl: input.coverUrl ?? doc.coverUrl ?? '',
    videoUrl: input.videoUrl ?? doc.videoUrl ?? '',
    price: input.price ?? doc.price,
    category: input.category ?? doc.category ?? '',
  }
  const cleaned = await cleanCourseInput(authorId, merged)
  const next: CourseDoc = { ...doc, ...cleaned, updatedAt: new Date().toISOString() }
  if (!cleaned.coverUrl) delete next.coverUrl
  if (!cleaned.videoUrl) delete next.videoUrl
  if (!cleaned.category) delete next.category
  await col.replaceOne({ id, authorId }, next)
  return getCourse(id, authorId)
}

export async function deleteCourse(id: string, authorId: string) {
  const col = await coursesCol()
  const doc = await col.findOne({ id })
  if (!doc) fail(404, '课程不存在')
  if (doc.authorId !== authorId) fail(403, '只能删除自己上传的课程')
  await col.deleteOne({ id, authorId })
  return { ok: true }
}

export async function getCourse(id: string, viewerId: string | null): Promise<CourseView> {
  await ensureOfficialCourses(await getDb())
  const doc = await (await coursesCol()).findOne({ id, status: 'published' })
  if (!doc) fail(404, '课程不存在或已下架')
  const [cards, purchase] = await Promise.all([
    getUserCardsByIds([doc.authorId]),
    viewerId
      ? (await purchasesCol()).findOne({ courseId: id, userId: viewerId }, { projection: { _id: 1 } })
      : Promise.resolve(null),
  ])
  return toView(doc, viewerId, cards, !!purchase, true)
}

export async function listCourses(
  viewerId: string | null,
  opts: {
    mine?: boolean
    enrolled?: boolean
    official?: boolean
    author?: string
    cursor?: string
    limit?: number
  } = {},
): Promise<CourseListResult> {
  if ((opts.mine || opts.enrolled) && !viewerId) fail(401, '请先登录')
  await ensureOfficialCourses(await getDb())
  const filter: Record<string, unknown> = { status: 'published' }
  if (opts.official) filter.official = true
  if (opts.mine) filter.authorId = viewerId
  if (opts.author) filter.authorId = opts.author
  if (opts.enrolled) {
    const rows = await (await purchasesCol())
      .find({ userId: viewerId! }, { projection: { courseId: 1 } })
      .toArray()
    const ids = rows.map((row) => row.courseId)
    if (!ids.length) return { courses: [], nextCursor: null }
    filter.id = { $in: ids }
  }
  if (opts.cursor) filter.createdAt = { $lt: opts.cursor }
  const limit = Math.min(50, Math.max(1, Math.round(opts.limit ?? 20)))
  const docs = await (await coursesCol())
    .find(filter)
    .sort({ createdAt: -1, id: -1 })
    .limit(limit + 1)
    .toArray()
  const hasMore = docs.length > limit
  const page = docs.slice(0, limit)
  return {
    courses: await hydrateCourses(page, viewerId, false),
    nextCursor: hasMore ? (page.at(-1)?.createdAt ?? null) : null,
  }
}

const locks = new Map<string, Promise<void>>()

async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(userId) ?? Promise.resolve()
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const queued = previous.then(() => gate)
  locks.set(userId, queued)
  await previous
  try {
    return await fn()
  } finally {
    release()
    if (locks.get(userId) === queued) locks.delete(userId)
  }
}

export async function purchaseCourse(courseId: string, userId: string): Promise<CourseView> {
  await ensureCourseIndexes(await getDb())
  await ensureOfficialCourses(await getDb())
  return withUserLock(userId, async () => {
    const course = await (await coursesCol()).findOne({ id: courseId, status: 'published' })
    if (!course) fail(404, '课程不存在或已下架')
    if (course.authorId === userId) return getCourse(courseId, userId)
    const purchases = await purchasesCol()
    const existing = await purchases.findOne({ courseId, userId }, { projection: { _id: 1 } })
    if (existing) return getCourse(courseId, userId)
    if (course.price > 0) {
      const wallet = await getPetWallet(userId)
      if (wallet.available < course.price) fail(409, '火花不足，无法解锁课程')
    }
    const now = new Date().toISOString()
    const purchase: CoursePurchaseDoc = {
      id: randomUUID(),
      courseId,
      userId,
      authorId: course.authorId,
      price: course.price,
      createdAt: now,
    }
    try {
      await purchases.insertOne(purchase)
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return getCourse(courseId, userId)
      throw error
    }
    if (course.price > 0) {
      const pets = await petCollection()
      let buyerUpdated = false
      try {
        await pets.updateOne(
          { userId },
          {
            $push: {
              coursePurchases: {
                courseId,
                authorId: course.authorId,
                price: course.price,
                createdAt: now,
              },
            },
            $set: { updatedAt: now },
          },
          { upsert: true },
        )
        buyerUpdated = true
        await pets.updateOne(
          { userId: course.authorId },
          {
            $push: {
              courseSales: {
                courseId,
                buyerId: userId,
                price: course.price,
                createdAt: now,
              },
            },
            $set: { updatedAt: now },
          },
          { upsert: true },
        )
      } catch (error) {
        await purchases.deleteOne({ courseId, userId }).catch(() => {})
        if (buyerUpdated)
          await pets
            .updateOne(
              { userId },
              { $pull: { coursePurchases: { courseId, createdAt: now } } },
            )
            .catch(() => {})
        throw error
      }
    }
    return getCourse(courseId, userId)
  })
}
