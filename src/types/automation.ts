import type { TagCategory } from '@/data/presetTags'
import type { PostVisibility } from '@/types/post'

export type AutomationFrequency = 'daily' | 'weekly'

/**
 * 任务归属于谁：
 * - user：用户自己在 /automations 建的，可编辑、限量
 * - persona：系统为每个 AI 人设自动建的行业日报，用户不可见、不可改
 * 两者共用一张表、一个调度器、一个执行器，只是生成方式不同。
 */
export type AutomationKind = 'user' | 'persona'

export type AutomationTaskDoc = {
  id: string
  kind: AutomationKind
  /** 任务的作者：用户任务=用户 id，人设任务=人设 id */
  userId: string
  /** 自定义提示词；人设任务由系统生成，保留下来便于统一维护与排查 */
  prompt: string
  frequency: AutomationFrequency
  /** 北京时间当天第几分钟（0–1439）；人设任务用 randomSlot 忽略它 */
  timeMinutes: number
  /** 人设任务：每天按 任务id+日期 哈希出随机时间 */
  randomSlot?: boolean
  /** 仅 weekly 用：0=周日 … 6=周六 */
  weekday?: number
  visibility: PostVisibility
  /** 是否先联网检索最新资讯，再把结果作为写作素材 */
  useNews: boolean
  tags: { category: TagCategory; tag: string }[]
  enabled: boolean
  createdAt: string
  updatedAt: string
  lastRunAt?: string
  lastRunDateKey?: string
  lastError?: string
}

/** 一次执行的占位记录：唯一索引保证同一任务同一天只发一篇 */
export type AutomationRunDoc = {
  taskId: string
  userId: string
  dateKey: string
  postId: string
  createdAt: string
}

export type ClientAutomationTask = Omit<AutomationTaskDoc, 'userId' | 'randomSlot'> & {
  /** 下一次预计执行时间（ISO），关闭时为 null */
  nextRunAt: string | null
  /** 今天是否已经跑过 */
  ranToday: boolean
}

export type AutomationInput = {
  prompt: string
  frequency: AutomationFrequency
  /** HH:MM（北京时间） */
  time: string
  weekday?: number
  visibility: PostVisibility
  useNews: boolean
  tags: { category: TagCategory; tag: string }[]
  enabled?: boolean
}

export type AutomationDraft = {
  prompt: string
  frequency: AutomationFrequency
  timeMinutes: number
  weekday?: number
  visibility: PostVisibility
  useNews: boolean
  tags: { category: TagCategory; tag: string }[]
  enabled: boolean
}

export const AUTOMATION_LIMITS = {
  prompt: 1000,
  tags: 3,
  /** 每个用户最多同时保留的任务数（不含系统人设任务） */
  tasksPerUser: 3,
  /** 全站每天最多由「用户任务」发布多少篇，兜住 LLM 成本 */
  dailyGlobal: 200,
  /** 预览（不发布）每天次数 */
  previewsPerDay: 10,
  /** 每天最多有多少个人设启用日报任务 */
  personaDaily: 20,
} as const
