import type { Db } from 'mongodb'
import { OFFICIAL_COURSES, OFFICIAL_COURSE_AUTHOR } from '@/data/officialCourses'
import type { CourseDoc } from '@/types/course'

const seeded = new WeakSet<Db>()

/** Official presets live in the same `courses` collection and use the same CourseDoc fields as user courses. */
export async function ensureOfficialCourses(db: Db) {
  if (seeded.has(db)) return
  const col = db.collection<CourseDoc>('courses')
  const now = new Date().toISOString()
  for (const seed of OFFICIAL_COURSES) {
    const doc: CourseDoc = {
      ...seed,
      authorId: OFFICIAL_COURSE_AUTHOR,
      status: 'published',
      createdAt: now,
      updatedAt: now,
    }
    await col.updateOne({ id: seed.id }, { $setOnInsert: doc }, { upsert: true })
  }
  seeded.add(db)
}
