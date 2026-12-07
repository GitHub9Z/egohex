/**
 * Next.js 启动钩子：启动统一的自动化调度（人设日报 + 用户任务）。
 * 只在 Node 运行时执行一次；构建阶段与 edge 运行时跳过。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  if (process.env.NODE_ENV !== 'production' && process.env.AUTOMATION_ENABLED !== 'true') return

  // 避免 dev 编译 instrumentation 时把 sharp 等 Node 依赖打进浏览器包
  const loadScheduler = new Function(
    'specifier',
    'return import(specifier)',
  ) as (specifier: string) => Promise<typeof import('./server/automation/scheduler')>
  const { startAutomationScheduler } = await loadScheduler('./server/automation/scheduler')
  startAutomationScheduler()
}
