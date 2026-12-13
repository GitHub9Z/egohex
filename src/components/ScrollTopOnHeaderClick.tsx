'use client'

import { useEffect } from 'react'

const INTERACTIVE = 'a,button,input,textarea,select,[role="button"],[contenteditable="true"]'

/** 点击顶部导航空白区域时回到当前页面的滚动容器顶部 */
export function ScrollTopOnHeaderClick() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      const header = target.closest('header')
      if (!header || target.closest(INTERACTIVE)) return

      const dmFeed = header.closest('.dm-chat')?.querySelector('.dm-chat__feed')
      const pageScroll = header.closest('.page-shell')?.querySelector('.page-shell__scroll')
      const hubPanel = header.closest('.profile-hub')?.querySelector<HTMLElement>('.profile-hub__panel')
      const scroller = dmFeed ?? pageScroll ?? hubPanel
      if (scroller instanceof HTMLElement) {
        scroller.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])

  return null
}
