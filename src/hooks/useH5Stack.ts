'use client'

import { useEffect, useState } from 'react'

const H5_STACK_MQ = '(max-width: 640px)'

/** 手机 / 窄屏：弹层以 App 页面栈展示（全屏右滑入） */
export function useH5Stack(): boolean {
  const [active, setActive] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(H5_STACK_MQ)
    const sync = () => setActive(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  return active
}