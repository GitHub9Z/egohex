import type { CourseListResult, CourseView, CreateCourseInput } from '@/types/course'
import { api } from './http'

export function fetchCourses(params: {
  mine?: boolean
  enrolled?: boolean
  official?: boolean
  author?: string
  cursor?: string
} = {}) {
  const query = new URLSearchParams()
  if (params.mine) query.set('mine', '1')
  if (params.enrolled) query.set('enrolled', '1')
  if (params.official) query.set('official', '1')
  if (params.author) query.set('author', params.author)
  if (params.cursor) query.set('cursor', params.cursor)
  const suffix = query.toString()
  return api<CourseListResult>(`/api/courses${suffix ? `?${suffix}` : ''}`)
}

export const fetchCourse = (id: string) =>
  api<{ course: CourseView }>(`/api/courses/${encodeURIComponent(id)}`).then((data) => data.course)

export const createCourse = (input: CreateCourseInput) =>
  api<{ course: CourseView }>('/api/courses', { body: input }).then((data) => data.course)

export const updateCourse = (id: string, input: CreateCourseInput) =>
  api<{ course: CourseView }>(`/api/courses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: input,
  }).then((data) => data.course)

export const purchaseCourse = (id: string) =>
  api<{ course: CourseView }>(`/api/courses/${encodeURIComponent(id)}/purchase`, {
    method: 'POST',
  }).then((data) => data.course)

export const deleteCourse = (id: string) =>
  api<{ ok: boolean }>(`/api/courses/${encodeURIComponent(id)}`, { method: 'DELETE' })
