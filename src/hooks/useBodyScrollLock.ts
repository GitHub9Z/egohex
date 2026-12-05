'use client'

import { useEffect } from 'react'

let lockCount = 0
let savedScrollY = 0

function lockBody() {
  if (lockCount === 0) {
    savedScrollY = window.scrollY
    document.documentElement.classList.add('egohex-scroll-lock')
    const body = document.body
    body.style.position = 'fixed'
    body.style.top = `-${savedScrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    body.style.width = '100%'
    body.style.overflow = 'hidden'
  }
  lockCount += 1
}

function unlockBody() {
  lockCount = Math.max(0, lockCount - 1)
  if (lockCount !== 0) return

  document.documentElement.classList.remove('egohex-scroll-lock')
  const body = document.body
  body.style.position = ''
  body.style.top = ''
  body.style.left = ''
  body.style.right = ''
  body.style.width = ''
  body.style.overflow = ''
  window.scrollTo(0, savedScrollY)
}

/** 弹层打开时锁住底层滚动（支持多层叠加计数） */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return
    lockBody()
    return () => unlockBody()
  }, [locked])
}