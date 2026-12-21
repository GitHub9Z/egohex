'use client'

import type { ReactNode } from 'react'
import { AuthProvider } from '@/context/AuthContext'
import { PeopleSearchProvider } from '@/context/PeopleSearchContext'
import { LocaleProvider } from '@/context/LocaleContext'
import { PwaBootstrap } from '@/components/PwaBootstrap'
import { PwaInstallHint } from '@/components/PwaInstallHint'
import { KeyboardInsetBootstrap } from '@/components/KeyboardInsetBootstrap'
import { PwaWelcome } from '@/components/PwaWelcome'
import { NativeBootstrap } from '@/components/NativeBootstrap'
import { UrlDeepLinkBootstrap } from '@/components/UrlDeepLinkBootstrap'
import { H5AppShell } from '@/components/H5AppShell'
import { H5TabBar } from '@/components/H5TabBar'
import { ModuleTour } from '@/components/ModuleTour'
import {TaskPopup} from '@/components/career/TaskPopup'
import { ToastProvider } from '@/components/Toast'
import { AnalyticsBootstrap } from '@/components/AnalyticsBootstrap'
import { ScrollTopOnHeaderClick } from '@/components/ScrollTopOnHeaderClick'

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LocaleProvider>
      <AuthProvider>
        <ToastProvider>
        <TaskPopup />
        <AnalyticsBootstrap />
        <ScrollTopOnHeaderClick />
        <PwaBootstrap />
        <KeyboardInsetBootstrap />
        <UrlDeepLinkBootstrap />
        <PwaWelcome />
      <NativeBootstrap />
        <PwaInstallHint />
        <PeopleSearchProvider>
          <H5AppShell>{children}</H5AppShell>
        </PeopleSearchProvider>
        <H5TabBar />
        <ModuleTour />
        </ToastProvider>
      </AuthProvider>
    </LocaleProvider>
  )
}
