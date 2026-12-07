'use client'

import { Suspense, useLayoutEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { captureDmDeepLinkFromUrl } from '@/lib/dmDeepLink'

function UrlDeepLinkBootstrapInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const query = searchParams.toString()

  useLayoutEffect(() => {
    captureDmDeepLinkFromUrl()
  }, [pathname, query])

  return null
}

/** 客户端路由（如底部 Tab）每次带 ?hub= 时写入 session 并通知首页 */
export function UrlDeepLinkBootstrap() {
  return (
    <Suspense fallback={null}>
      <UrlDeepLinkBootstrapInner />
    </Suspense>
  )
}