'use client'

import type { ReactNode } from 'react'
import { AuthProvider } from '@/context/AuthContext'
import { LocaleProvider } from '@/context/LocaleContext'
import { PwaBootstrap } from '@/components/PwaBootstrap'
import { PwaInstallHint } from '@/components/PwaInstallHint'
import { KeyboardInsetBootstrap } from '@/components/KeyboardInsetBootstrap'
import { PwaWelcome } from '@/components/PwaWelcome'
import { UrlDeepLinkBootstrap } from '@/components/UrlDeepLinkBootstrap'
import { H5TabBar } from '@/components/H5TabBar'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider>
      <AuthProvider>
        <PwaBootstrap />
        <KeyboardInsetBootstrap />
        <UrlDeepLinkBootstrap />
        <PwaWelcome />
        <PwaInstallHint />
        {children}
        <H5TabBar />
      </AuthProvider>
    </LocaleProvider>
  )
}