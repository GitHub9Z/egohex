'use client'

import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { H5StackBack } from '@/components/H5StackBack'
import { EgohexLogo } from '@/components/EgohexLogo'
import { AppHeader } from '@/components/AppHeader'
import { AppBrand } from '@/components/AppBrand'
import { useLocale } from '@/context/LocaleContext'
import { useH5Stack } from '@/hooks/useH5Stack'
import '@/styles/social.css'

type PageShellProps = {
  title?: ReactNode
  backFallback?: string
  /** 顶栏「动态」入口高亮 */
  active?: 'feed'
  actions?: ReactNode
  children: ReactNode
  /** 页面底部浮层（如发布按钮），放在滚动容器外 */
  overlay?: ReactNode
  /** 移动端通栏：去掉主内容左右 padding，用于个人主页 */
  bleed?: boolean
  /** 移动端顶部贴住导航（封面页） */
  flushTop?: boolean
  /** 白色纸张背景（博客详情） */
  paper?: boolean
}

/** 独立页面外壳：body 全局禁止滚动，这里自建滚动容器 */
export function PageShell({ title, backFallback = '/feed', active, actions, children, overlay, bleed, flushTop, paper }: PageShellProps) {
  const router = useRouter()
  const { m } = useLocale()
  const h5 = useH5Stack()

  const goBack = () => {
    if (window.history.length > 1) router.back()
    else router.push(backFallback)
  }

  return (
    <div className={`page-shell${h5 ? ' page-shell--h5-app' : ''}${bleed ? ' page-shell--bleed' : ''}${flushTop ? ' page-shell--flush-top' : ''}${active === 'feed' ? ' page-shell--feed' : ''}${paper ? ' page-shell--paper' : ''}`}>
      {h5 ? (
        <header className="page-shell__bar page-shell__bar--h5">
          <span className="page-shell__h5-edge">
            {active === 'feed' ? null : <H5StackBack onClick={goBack} label={m.nav.back} />}
          </span>
          {active === 'feed' ? (
            <h2 className="page-shell__h5-title" aria-label={m.social.nav.feed}><EgohexLogo size={30} /></h2>
          ) : title ? (
            <h2 className="page-shell__h5-title">{title}</h2>
          ) : (
            <AppBrand />
          )}
          <span className="page-shell__h5-edge page-shell__h5-actions">{active !== 'feed' && actions}</span>
        </header>
      ) : (
        <AppHeader actions={active === 'feed' ? actions : null} />
      )}
      {h5 && active === 'feed' ? actions : null}
      <div className="page-shell__scroll">
        <main className="page-shell__main">
          {!h5 && active !== 'feed' && (
            <div className="page-shell__heading">
              <button type="button" className="page-shell__back" onClick={goBack} aria-label={m.nav.back}>
                <ChevronLeft size={20} aria-hidden />
              </button>
              {title ? <h1 className="page-shell__title">{title}</h1> : null}
              {actions && <div className="page-shell__actions">{actions}</div>}
            </div>
          )}
          {children}
        </main>
      </div>
      {overlay}
    </div>
  )
}
