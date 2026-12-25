export type CourseDoc = {
  id: string
  authorId: string
  title: string
  summary: string
  description: string
  coverUrl?: string
  videoUrl?: string
  /** 价格单位为火花；0 表示免费 */
  price: number
  category?: string
  status: 'published'
  createdAt: string
  updatedAt: string
}

export type CourseView = {
  id: string
  authorId: string
  authorName: string
  authorAvatar?: string
  title: string
  summary: string
  coverUrl?: string
  price: number
  category?: string
  createdAt: string
  updatedAt: string
  /** 当前用户是作者 */
  owned: boolean
  /** 当前用户已购买或已报名 */
  purchased: boolean
  /** 付费且当前用户尚未解锁 */
  locked: boolean
  description?: string
  videoUrl?: string
}

export type CoursePurchaseDoc = {
  id: string
  courseId: string
  userId: string
  authorId: string
  price: number
  createdAt: string
}

export type CreateCourseInput = {
  title?: string
  summary?: string
  description?: string
  coverUrl?: string
  videoUrl?: string
  price?: number | string
  category?: string
}

export type CourseListResult = {
  courses: CourseView[]
  nextCursor: string | null
}
