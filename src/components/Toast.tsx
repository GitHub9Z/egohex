'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import { useH5Stack } from '@/hooks/useH5Stack'
import { isH5TabRoute } from '@/lib/h5Nav'
import './Toast.css'

const TOAST_DURATION = 2200

type ToastContextValue = {
  /** 轻提示：复制成功、分享成功等一次性反馈 */
  toast: (message: ReactNode) => void
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} })

export function useToast(): ToastContextValue {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<{ message: ReactNode; key: number } | null>(null)
  const [mounted, setMounted] = useState(false)
  const h5 = useH5Stack()
  const pathname = usePathname() ?? '/'
  const aboveTabBar = Boolean(h5) && isH5TabRoute(pathname)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!current) return
    const timer = window.setTimeout(() => setCurrent(null), TOAST_DURATION)
    return () => window.clearTimeout(timer)
  }, [current])

  const toast = useCallback((message: ReactNode) => {
    const text = typeof message === 'string' ? message.trim() : message
    if (!text) return
    setCurrent((prev) => ({ message: text, key: (prev?.key ?? 0) + 1 }))
  }, [])

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted && current
        ? createPortal(
            <div
              key={current.key}
              className={`eh-toast${aboveTabBar ? ' eh-toast--above-tab' : ''}`}
              role="status"
              aria-live="polite"
            >
              {current.message}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  )
}
