'use client'

import { useLayoutEffect } from 'react'

let lockCount = 0
let modalCount = 0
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

/** 安装提示也要锁滚动，但它应始终给用户主动打开的弹窗让位。 */
export function useBodyScrollLock(locked: boolean, layer: 'modal' | 'hint' = 'modal') {
  useLayoutEffect(() => {
    if (!locked) return
    lockBody()
    if (layer === 'hint') return unlockBody

    const root = document.documentElement
    modalCount += 1
    if (modalCount === 1) root.setAttribute('data-modal-open', '')
    return () => {
      modalCount -= 1
      if (modalCount === 0) root.removeAttribute('data-modal-open')
      unlockBody()
    }
  }, [locked, layer])
}
