'use client'

import { EgohexLogo } from '@/components/EgohexLogo'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid h-dvh place-items-center overflow-auto bg-[var(--surface-subtle)] p-6 text-center">
      <div role="alert">
        <div className="mx-auto mb-6 grid size-24 place-items-center rounded-full bg-[var(--eh-brand-soft)]">
          <EgohexLogo size={52} />
        </div>
        <h1 className="text-2xl font-semibold">页面加载失败</h1>
        <p className="mt-2 text-[var(--text-secondary)]">请检查网络连接，或稍后重试。</p>
        <button type="button" onClick={reset} className="mt-7 rounded-full bg-[var(--eh-brand)] px-6 py-3 text-white">
          重新加载
        </button>
      </div>
    </main>
  )
}
