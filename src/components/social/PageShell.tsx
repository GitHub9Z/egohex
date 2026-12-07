'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { AccountMenu } from '@/components/AccountMenu'
import { AppBrand } from '@/components/AppBrand'
import { useLocale } from '@/context/LocaleContext'
import '@/styles/social.css'

type PageShellProps = {
  title?: string
  /** 顶栏「动态」入口高亮 */
  active?: 'feed'
  actions?: ReactNode
  children: ReactNode
  /** 页面底部浮层（如发布按钮），放在滚动容器外 */
  overlay?: ReactNode
}

/** 独立页面外壳：body 全局禁止滚动，这里自建滚动容器 */
export function PageShell({ title, active, actions, children, overlay }: PageShellProps) {
  const router = useRouter()
  const { m } = useLocale()

  const goBack = () => {
    if (window.history.length > 1) router.back()
    else router.push('/')
  }

  return (
    <div className="page-shell">
      <header className="page-shell__bar">
        <button type="button" className="page-shell__back" onClick={goBack} aria-label={m.nav.back}>
          <ChevronLeft size={20} strokeWidth={2} aria-hidden />
        </button>
        {title ? <h1 className="page-shell__title">{title}</h1> : <AppBrand />}
        <span className="page-shell__spacer" />
        {actions}
        {active !== 'feed' ? (
          <Link href="/feed" className="page-shell__nav-link">
            {m.social.nav.feed}
          </Link>
        ) : null}
        <AccountMenu onRequestSignIn={() => router.push('/?auth=1')} />
      </header>
      <div className="page-shell__scroll">
        <main className="page-shell__main">{children}</main>
      </div>
      {overlay}
    </div>
  )
}
