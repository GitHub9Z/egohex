/**
 * Next.js 启动钩子：启动统一的自动化调度（人设日报 + 用户任务）。
 * 只在 Node 运行时执行一次；构建阶段与 edge 运行时跳过。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  if (process.env.NODE_ENV !== 'production' && process.env.AUTOMATION_ENABLED !== 'true') return

  // 必须是字面量 import：webpack 才会把 scheduler 及其依赖打进 server 产物。
  // 用 new Function 拼字符串的动态导入在生产环境解析不到模块，会让 register() 抛错、整站 500。
  const { startAutomationScheduler } = await import('./server/automation/scheduler')
  startAutomationScheduler()
}
