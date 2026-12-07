import { getDb, mongoEnabled } from '@server/db/mongo'
import { resolveLlmConfig } from '@server/llm/config'
import { runTask } from './run'
import { listDueTasks } from './tasks'

const TICK_MS = 5 * 60 * 1000
const LOCK_TTL_MS = 10 * 60 * 1000

export type AutomationTickResult = {
  posted: number
  failed: number
  skipped?: string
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

/** 跑一次：找出到点且今天没跑过的用户任务，逐个生成并发博客 */
export async function runUserAutomationTick(): Promise<AutomationTickResult> {
  const result: AutomationTickResult = { posted: 0, failed: 0 }
  if (!mongoEnabled()) return { ...result, skipped: 'no-mongo' }
  if (!resolveLlmConfig().apiKey) return { ...result, skipped: 'no-llm' }

  const key = `automation-tick:${new Date().toISOString().slice(0, 10)}:${Math.floor(Date.now() / TICK_MS)}`
  if (!(await acquireLock(`automation-tick`))) return { ...result, skipped: 'locked' }

  try {
    const tasks = await listDueTasks(200)
    for (const task of tasks) {
      const res = await runTask(task, { mode: 'publish' })
      if (res.ok) result.posted += 1
      else result.failed += 1
    }
    return result
  } finally {
    await releaseLock('automation-tick')
    void key
  }
}

let timer: NodeJS.Timeout | null = null

/** 与日报共用进程启动时机；同样每 5 分钟检查一次 */
export function startAutomationScheduler(): void {
  if (timer) return
  if (process.env.AUTOMATION_ENABLED === 'false') return
  if (!mongoEnabled() || !resolveLlmConfig().apiKey) {
    console.warn('[automation] scheduler not started: mongo or llm key unavailable')
    return
  }
  const run = () => {
    void runUserAutomationTick().catch((e) => console.warn('[automation] tick failed', e))
  }
  setTimeout(run, 60_000)
  timer = setInterval(run, TICK_MS)
  console.log('[automation] scheduler started, tick every 5min')
}
