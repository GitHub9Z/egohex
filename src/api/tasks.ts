import { api } from './http'

export type DailyTask = {
  id: 'checkin' | 'publish' | 'play' | 'interact'
  title: string
  description: string
  reward: number
  target: number
  progress: number
  completed: boolean
  claimed: boolean
}
export type DailyTasksResult = { dateKey: string; balance: number; tasks: DailyTask[] }

export const fetchDailyTasks = () => api<DailyTasksResult>('/api/tasks/daily')
export const claimDailyTask = (taskId: DailyTask['id']) =>
  api<DailyTasksResult>('/api/tasks/daily/claim', { body: { taskId } })
