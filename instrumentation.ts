/**
 * Next.js 启动钩子。
 *
 * 注意：这里**不能**直接 import 本地服务端模块并依赖它执行。
 * Next 会把 instrumentation 中的本地导入按外部模块 require
 * （生产报错：Cannot find module '/app/.next/server/server/...'），
 * register() 抛错会让整站 500。因此这里只做兜底尝试，失败必须吞掉；
 * 后台调度改由 Route Handler 懒启动（server/automation/bootstrap.ts）。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  if (process.env.NEXT_PHASE === 'phase-production-build') return
  if (process.env.NODE_ENV !== 'production' && process.env.AUTOMATION_ENABLED !== 'true') return

  try {
    const { ensureAutomationScheduler } = await import('./server/automation/bootstrap')
    ensureAutomationScheduler()
  } catch (e) {
    console.warn('[instrumentation] background jobs skipped:', e instanceof Error ? e.message : e)
  }
}
