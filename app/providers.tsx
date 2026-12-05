'use client'

import type { ReactNode } from 'react'
import { AuthProvider } from '@/context/AuthContext'
import { LocaleProvider } from '@/context/LocaleContext'
import { PwaBootstrap } from '@/components/PwaBootstrap'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider>
      <AuthProvider>
        <PwaBootstrap />
        {children}
      </AuthProvider>
    </LocaleProvider>
  )
}