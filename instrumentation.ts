/**
 * Next.js 启动钩子：在 Node 运行时启动每日日报的定时器。
 * 只在服务端执行一次；构建阶段与 edge 运行时会跳过。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  if (process.env.NODE_ENV !== 'production' && process.env.DAILY_DIGEST_ENABLED !== 'true') return

  const [{ startDigestScheduler }, { startAutomationScheduler }] = await Promise.all([
    import('./server/news/scheduler'),
    import('./server/automation/scheduler'),
  ])
  startDigestScheduler()
  startAutomationScheduler()
}
