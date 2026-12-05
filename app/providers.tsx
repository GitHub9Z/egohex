'use client'

import type { ReactNode } from 'react'
import { AuthProvider } from '@/context/AuthContext'
import { LocaleProvider } from '@/context/LocaleContext'
import { PwaBootstrap } from '@/components/PwaBootstrap'
import { PwaInstallHint } from '@/components/PwaInstallHint'
import { KeyboardInsetBootstrap } from '@/components/KeyboardInsetBootstrap'
import { PwaWelcome } from '@/components/PwaWelcome'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider>
      <AuthProvider>
        <PwaBootstrap />
        <KeyboardInsetBootstrap />
        <PwaWelcome />
        <PwaInstallHint />
        {children}
      </AuthProvider>
    </LocaleProvider>
  )
}