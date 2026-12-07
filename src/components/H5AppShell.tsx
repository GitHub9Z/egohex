'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { isH5TabRoute } from '@/lib/h5Nav'
import './H5AppShell.css'

/** 底栏主路径外壳：布局仅靠 CSS @media，避免 useH5Stack 首屏 false 导致高度坍缩 */
export function H5AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/'

  if (!isH5TabRoute(pathname)) return children

  return (
    <div className="h5-app-shell h5-app-shell--tab-root">
      <main className="h5-app-shell__main">{children}</main>
    </div>
  )
}