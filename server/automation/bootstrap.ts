import { startIndustryWorker } from '@server/industry/ingestBlog'
import { mongoEnabled } from '@server/db/mongo'
import { resolveLlmConfig } from '@server/llm/config'
import { startAutomationScheduler } from './scheduler'

const g = globalThis as { __egohexAutomationBootstrapped?: boolean }

/**
 * 懒启动后台调度（用户定时任务）。
 * 不能放在 instrumentation.ts 里：Next 会把那里的本地导入当外部模块 require，
 * 生产 .next 产物里找不到路径，register() 抛错会导致整站 500。
 * 这里由首次命中的 Route Handler 触发，幂等。
 */
export function ensureAutomationScheduler(): void {
  startIndustryWorker()
  if (g.__egohexAutomationBootstrapped) return
  g.__egohexAutomationBootstrapped = true
  if (process.env.AUTOMATION_ENABLED === 'false') return
  if (!mongoEnabled() || !resolveLlmConfig().apiKey) return
  try {
    startAutomationScheduler()
  } catch (e) {
    console.warn('[automation] scheduler bootstrap failed', e)
  }
}
