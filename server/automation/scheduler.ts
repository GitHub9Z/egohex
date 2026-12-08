import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolveLlmConfig } from '@server/llm/config'
import { runTask } from './run'
import {
  ensurePersonaTasks,
  listDueTasks,
  listEnabledTasks,
  markBootstrap,
  shouldBootstrap,
} from './tasks'

const TICK_MS = 5 * 60 * 1000
const LOCK_TTL_MS = 10 * 60 * 1000
const MAX_TASKS_PER_TICK = 300

export type AutomationTickResult = {
  posted: number
  failed: number
  skipped?: string
  /** 今天已经发过、本次跳过的任务数 */
  skippedAlready?: number
  /** 本次是否刷新了人设任务（每小时一次） */
  bootstrapped?: { enabled: number; disabled: number }
  force?: boolean
}

async function acquireLock(key: string): Promise<boolean> {
  const db = await getDb()
  try {
    await db.collection('jobs').insertOne({
      _id: key as unknown as never,
      expiresAt: new Date(Date.now() + LOCK_TTL_MS),
    })
    return true
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return false
    throw e
  }
}

async function releaseLock(key: string): Promise<void> {
  const db = await getDb()
  await db.collection('jobs').deleteOne({ _id: key as unknown as never }).catch(() => {})
}

/**
 * 统一调度：人设日报与用户任务都在 automation_tasks 里，这里一起跑。
 * - 每小时刷新一次人设任务（新增人设自动补、不活跃的停用）
 * - force=true 忽略时间点（仍按任务+日期保证每天一篇），用于补发与验证
 * - dryRun=true 只统计到点任务数，不生成、不发
 */
export async function runAutomationTick(
  opts: { force?: boolean; dryRun?: boolean } = {},
): Promise<AutomationTickResult> {
  const result: AutomationTickResult = { posted: 0, failed: 0, force: opts.force }
  if (!mongoEnabled()) return { ...result, skipped: 'no-mongo' }
  if (!resolveLlmConfig().apiKey) return { ...result, skipped: 'no-llm' }

  const lockKey = 'automation-tick'
  if (!(await acquireLock(lockKey))) return { ...result, skipped: 'locked' }

  try {
    if (await shouldBootstrap()) {
      result.bootstrapped = await ensurePersonaTasks()
      await markBootstrap()
    }

    const tasks = opts.force ? await listEnabledTasks(MAX_TASKS_PER_TICK) : await listDueTasks(MAX_TASKS_PER_TICK)
    for (const task of tasks) {
      if (opts.dryRun) {
        result.posted += 1
        continue
      }
      const res = await runTask(task, { mode: 'publish' })
      if (res.ok) result.posted += 1
      else if ('already' in res && res.already) result.skippedAlready = (result.skippedAlready ?? 0) + 1
      else result.failed += 1
    }
    return result
  } finally {
    await releaseLock(lockKey)
  }
}

/** instrumentation 与 Route Handler 可能各有一份模块实例，用 globalThis 保证只起一个定时器 */
const g = globalThis as { __egohexAutomationTimer?: NodeJS.Timeout }

/** 进程内定时器：容器单实例部署时够用；多实例时靠 Mongo 锁与每日唯一索引兜底 */
export function startAutomationScheduler(): void {
  if (g.__egohexAutomationTimer) return
  if (process.env.AUTOMATION_ENABLED === 'false') return
  if (!mongoEnabled() || !resolveLlmConfig().apiKey) {
    console.warn('[automation] scheduler not started: mongo or llm key unavailable')
    return
  }
  const run = () => {
    void runAutomationTick().catch((e) => console.warn('[automation] tick failed', e))
  }
  // 启动后 45 秒先跑一次（含人设任务初始化），之后每 5 分钟检查
  setTimeout(run, 45_000)
  g.__egohexAutomationTimer = setInterval(run, TICK_MS)
  console.log('[automation] scheduler started, tick every 5min')
}
