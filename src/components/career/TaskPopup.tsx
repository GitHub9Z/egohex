'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { api } from '@/api/http'
import type { TaskReward } from '@/lib/starRewards'
import { PixelIcon } from '../star-beast/PixelIcon'
import './TaskPopup.css'

export function TaskPopup() {
  const { user } = useAuth()
  const path = usePathname()
  const userId = user?.id
  const [notice, setNotice] = useState<{ id?: string; items: TaskReward[] }>()
  const [host, setHost] = useState<Element | null>(null)
  const popup = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    let init = true
    const check = () => {
      if (!userId || document.hidden || document.querySelector('.jr[open]')) return
      void api<TaskReward[]>('/api/pet/tasks', { body: { action: 'notices', userId, init } })
        .then((items) => {
          init = false
          if (live && items.length) {
            setNotice({ id: userId, items })
            window.dispatchEvent(new Event('egohex:tasks-updated'))
          }
        })
        .catch(() => {})
    }
    const demo = (e: Event) => setNotice({ id: userId, items: (e as CustomEvent<TaskReward[]>).detail })
    window.addEventListener('egohex:demo-tasks', demo)
    window.addEventListener('egohex:check-tasks', check)
    document.addEventListener('visibilitychange', check)
    const first = setTimeout(check, 150)
    const timer = window.setInterval(check, 30000)
    return () => {
      live = false
      clearTimeout(first)
      clearInterval(timer)
      window.removeEventListener('egohex:demo-tasks', demo)
      window.removeEventListener('egohex:check-tasks', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [userId])
  useEffect(() => {
    if (!notice) return
    const sync = () => setHost(Array.from(document.querySelectorAll('dialog[open]')).at(-1) ?? document.body)
    sync()
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
    const dismiss = () => setNotice(undefined)
    const timer = setTimeout(dismiss, 4200)
    window.addEventListener('egohex:task-claimed', dismiss)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      window.removeEventListener('egohex:task-claimed', dismiss)
    }
  }, [notice])
  useEffect(() => {
    const node = popup.current
    if (!node?.isConnected || !node.showPopover) return
    node.showPopover()
    return () => {
      if (node.isConnected && node.matches(':popover-open')) node.hidePopover()
    }
  }, [notice, host, path])
  if (!host || !notice || notice.id !== userId || host.matches('.jr, .part-ranks')) return null
  const items = notice.items
  const title = items.length > 1 ? items[0].title + ' 等 ' + items.length + ' 项' : items[0].title
  const inGame = host instanceof HTMLDialogElement || path === '/pet-preview' || path === '/me/pet'
  return createPortal(
    <div data-quiet={inGame} ref={popup} className="eh-task-pop" popover="manual" role="status">
      <PixelIcon name="check" />
      <div>
        <strong>任务完成</strong>
        <span>{title}</span>
      </div>
      {inGame ? (
        <b>待领取</b>
      ) : (
        <Link href="/me/pet?tab=tasks" onClick={() => setNotice(undefined)}>
          去领取
        </Link>
      )}
      {!inGame && (
        <button type="button" aria-label="关闭任务提示" onClick={() => setNotice(undefined)}>
          <PixelIcon name="close" />
        </button>
      )}
    </div>,
    host,
  )
}
