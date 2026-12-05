'use client'

import { useEffect } from 'react'
import { useAuth } from '@/context/AuthContext'
import { registerAppServiceWorker, subscribeToDmPush, pushSupported } from '@/lib/push/client'

const AUTO_PUSH_KEY = 'egohex.push.autoRequested'

/** 注册 Service Worker；登录后若用户曾开启推送则尝试恢复订阅 */
export function PwaBootstrap() {
  const { user, loading } = useAuth()

  useEffect(() => {
    void registerAppServiceWorker()
  }, [])

  useEffect(() => {
    if (loading || !user || !pushSupported()) return
    if (localStorage.getItem(AUTO_PUSH_KEY) !== '1') return
    void subscribeToDmPush()
  }, [user, loading])

  return null
}