'use client'

import { useEffect } from 'react'

const H5_MQ = '(max-width: 640px)'

/** 将虚拟键盘高度写入 --eh-keyboard-inset，供底栏输入区平滑避让 */
export function KeyboardInsetBootstrap() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return

    const mq = window.matchMedia(H5_MQ)
    let raf = 0

    const apply = () => {
      if (document.documentElement.hasAttribute('data-native-keyboard')) return
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (!mq.matches) {
          document.documentElement.style.setProperty('--eh-keyboard-inset', '0px')
          document.documentElement.style.setProperty('--eh-vv-offset-top', '0px')
          document.documentElement.style.removeProperty('--eh-vv-height')
          document.documentElement.removeAttribute('data-keyboard-open')
          return
        }
        const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
        const px = Math.round(inset)
        const offsetTop = Math.round(vv.offsetTop)
        const vvHeight = Math.round(vv.height)
        document.documentElement.style.setProperty('--eh-keyboard-inset', `${px}px`)
        document.documentElement.style.setProperty('--eh-vv-offset-top', `${offsetTop}px`)
        document.documentElement.style.setProperty('--eh-vv-height', `${vvHeight}px`)
        document.documentElement.toggleAttribute('data-keyboard-open', px > 48)
      })
    }

    vv.addEventListener('resize', apply)
    vv.addEventListener('scroll', apply)
    mq.addEventListener('change', apply)
    apply()

    return () => {
      vv.removeEventListener('resize', apply)
      vv.removeEventListener('scroll', apply)
      mq.removeEventListener('change', apply)
      cancelAnimationFrame(raf)
      document.documentElement.style.removeProperty('--eh-keyboard-inset')
      document.documentElement.style.removeProperty('--eh-vv-offset-top')
      document.documentElement.style.removeProperty('--eh-vv-height')
      document.documentElement.removeAttribute('data-keyboard-open')
    }
  }, [])

  return null
}