import type { Db } from 'mongodb'

const COURSES = 'courses'
const PURCHASES = 'course_purchases'

/** Called by server/db/indexes.ts; keep this module free of the mongo singleton import. */
export async function ensureCourseIndexes(db: Db) {
  await db.collection(COURSES).createIndex({ status: 1, createdAt: -1, id: -1 })
  await db.collection(COURSES).createIndex({ authorId: 1, createdAt: -1 })
  await db.collection(PURCHASES).createIndex({ courseId: 1, userId: 1 }, { unique: true })
  await db.collection(PURCHASES).createIndex({ userId: 1, createdAt: -1 })
}
