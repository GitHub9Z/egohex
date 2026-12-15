'use client'

import { useEffect, useState } from 'react'
import { fetchInboxUnread } from '@/api/messages'
import { useAuth } from '@/context/AuthContext'

const updated = 'egohex:messages-updated'

export function publishInboxUnread(userId: string, unreadCount: number) {
  window.dispatchEvent(new CustomEvent(updated, { detail: { userId, unreadCount } }))
}

export function useInboxUnread(enabled: boolean) {
  const { user } = useAuth()
  const userId = enabled ? user?.id : undefined
  const [count, setCount] = useState<{ userId: string; unreadCount: number } | null>(null)

  useEffect(() => {
    if (!userId) return
    let version = 0
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      const current = ++version
      void fetchInboxUnread().then((unreadCount) => {
        if (version === current) setCount({ userId, unreadCount })
      }).catch(() => {})
    }
    const onUpdated = (event: Event) => {
      if (!(event instanceof CustomEvent) || !event.detail) return refresh()
      if (event.detail.userId !== userId) return
      version++
      setCount(event.detail)
    }
    refresh()
    const timer = window.setInterval(refresh, 20_000)
    window.addEventListener(updated, onUpdated)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      version++
      window.clearInterval(timer)
      window.removeEventListener(updated, onUpdated)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [userId])

  return count && count.userId === userId ? count.unreadCount : 0
}
