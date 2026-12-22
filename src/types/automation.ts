import type { AgentSource } from '@/lib/agentBrand'
import type { TagCategory } from '@/data/presetTags'
import type { LinkCard, PostVisibility } from '@/types/post'

export type AutomationPreview = { title: string; body: string; linkCards?: LinkCard[] }

export type AutomationFrequency = 'daily' | 'weekly' | 'once'

/**
 * 任务归属：
 * - user：用户自己在 /automations 建的，可编辑、限量
 * - external：仅保存配置，启停与执行由外部 Agent 管理
 * - persona：历史遗留（已停用的系统日报），不再新建
 */
export type AutomationKind = 'user' | 'persona' | 'external'

export type AutomationTaskDoc = {
  id: string
  kind: AutomationKind
  userId: string
  prompt: string
  agent?: AgentSource
  frequency: AutomationFrequency
  /** 北京时间当天第几分钟（0–1439） */
  timeMinutes: number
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
  /** 旧记录无 state，同已占用处理。 */
  state?: 'running' | 'failed' | 'published'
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
  agent?: AgentSource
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
  agent?: AgentSource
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
  /** 每个用户最多同时保留的任务数 */
  tasksPerUser: 3,
  /** 全站每天最多由自动化任务发布多少篇，兜住 LLM 成本 */
  dailyGlobal: 200,
  /** 预览（不发布）每天次数 */
  previewsPerDay: 10,
} as const
