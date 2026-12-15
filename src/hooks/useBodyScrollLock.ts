'use client'

import { useLayoutEffect } from 'react'

let lockCount = 0
let savedScrollY = 0

function lockBody() {
  if (lockCount === 0) {
    savedScrollY = window.scrollY
    const root = document.documentElement
    root.style.setProperty('--eh-locked-top', `${-savedScrollY}px`)
    root.classList.add('egohex-scroll-lock')
  }
  lockCount += 1
}

function unlockBody() {
  lockCount = Math.max(0, lockCount - 1)
  if (lockCount !== 0) return

  const root = document.documentElement
  root.classList.remove('egohex-scroll-lock')
  root.style.removeProperty('--eh-locked-top')
  if (window.scrollY !== savedScrollY) window.scrollTo(0, savedScrollY)
}

/** 弹层打开时锁住底层滚动（支持多层叠加计数） */
export function useBodyScrollLock(locked: boolean) {
  useLayoutEffect(() => {
    if (!locked) return
    lockBody()
    return () => unlockBody()
  }, [locked])
}
