import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchInbox } from '@/api/messages'
import { useLocale } from '@/context/LocaleContext'
import { useH5Stack } from '@/hooks/useH5Stack'
import { publishInboxUnread } from '@/hooks/useInboxUnread'
import type { InboxItem } from '@/types/messages'

export function useInbox(userId: string, active: boolean) {
  const { m } = useLocale()
  const [items, setItems] = useState<InboxItem[] | null>(null)
  const [inboxError, setInboxError] = useState<string | null>(null)
  const latest = useRef<ReturnType<typeof fetchInbox> | null>(null)
  const mounted = useRef(false)
  const loadInbox = useCallback((silent = false) => {
    if (!mounted.current) return
    const current = fetchInbox()
    latest.current = current
    if (!silent) setInboxError(null)
    void current.then((result) => {
      if (latest.current !== current) return
      setItems(result.items)
      setInboxError(null)
      publishInboxUnread(userId, result.unreadCount)
    }).catch((e) => {
      if (latest.current === current) setInboxError(e instanceof Error ? e.message : m.messages.loadFailed)
    }).finally(() => {
      if (latest.current === current) latest.current = null
    })
  }, [userId, m.messages.loadFailed])

  const h5 = useH5Stack()
  useEffect(() => {
    mounted.current = true
    if (!active) loadInbox(true)
    const refresh = () => {
      if (!latest.current && document.visibilityState === 'visible') loadInbox(true)
    }
    const timer = active && h5 ? undefined : window.setInterval(refresh, active ? 15_000 : 5_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      mounted.current = false
      latest.current = null
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [active, h5, loadInbox])

  return { items, inboxError, loadInbox }
}
