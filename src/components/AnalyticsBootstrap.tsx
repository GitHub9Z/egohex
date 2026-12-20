'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { trackPageview } from '@/lib/analytics'

export function AnalyticsBootstrap() {
  const pathname = usePathname()

  useEffect(() => {
    if (pathname && pathname !== '/admin' && !pathname.startsWith('/admin/')) trackPageview(pathname)
  }, [pathname])

  return null
}
