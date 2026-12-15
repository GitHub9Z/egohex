import Link from 'next/link'
import { EgohexLogo } from '@/components/EgohexLogo'

export default function NotFound() {
  return (
    <main className="grid h-dvh place-items-center overflow-auto bg-[var(--surface-subtle)] p-6 text-center">
      <div>
        <div className="mx-auto mb-6 grid size-24 place-items-center rounded-full bg-[var(--eh-brand-soft)]">
          <EgohexLogo size={52} />
        </div>
        <h1 className="text-2xl font-semibold">页面不存在</h1>
        <p className="mt-2 text-[var(--text-secondary)]">你访问的链接可能已失效。</p>
        <Link href="/app" className="mt-7 inline-flex rounded-full bg-[var(--eh-brand)] px-6 py-3 text-white">
          返回首页
        </Link>
      </div>
    </main>
  )
}
