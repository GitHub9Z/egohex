'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import './ImageLightbox.css'

const MAX_SCALE = 4

function clampScale(n: number) {
  return Math.min(MAX_SCALE, Math.max(1, n))
}

/** 大图预览：滚轮 / 双指缩放，放大后可拖动，打开时锁住底层页面滚动 */
export function ImageLightbox({ src, alt = '', onClose }: { src: string; alt?: string; onClose: () => void }) {
  const [mounted, setMounted] = useState(false)
  const [scale, setScale] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null)
  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)

  useEscapeKey(true, onClose)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const scroller = document.querySelector<HTMLElement>('.page-shell__scroll')
    const prevBody = document.body.style.overflow
    const prevScroller = scroller?.style.overflow ?? ''
    document.body.style.overflow = 'hidden'
    document.body.classList.add('eh-lightbox-open')
    if (scroller) scroller.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevBody
      document.body.classList.remove('eh-lightbox-open')
      if (scroller) scroller.style.overflow = prevScroller
    }
  }, [])

  const distance = () => {
    const [a, b] = [...pointers.current.values()]
    if (!a || !b) return 0
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  const onPointerDown = (e: React.PointerEvent) => {
    // 点空白处关闭：放在 pointerdown 判断，避免 pointer capture 把 click target 改成容器
    if (e.target === e.currentTarget && scale === 1) {
      onClose()
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      pinchStart.current = { dist: distance(), scale }
      dragStart.current = null
    } else if (pointers.current.size === 1 && scale > 1) {
      dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })

    if (pointers.current.size >= 2 && pinchStart.current) {
      const next = clampScale((pinchStart.current.scale * distance()) / (pinchStart.current.dist || 1))
      setScale(next)
      if (next === 1) setOffset({ x: 0, y: 0 })
      return
    }
    if (dragStart.current) {
      setOffset({
        x: dragStart.current.ox + (e.clientX - dragStart.current.x),
        y: dragStart.current.oy + (e.clientY - dragStart.current.y),
      })
    }
  }

  const endPointer = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinchStart.current = null
    if (pointers.current.size === 0) dragStart.current = null
  }

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    const next = clampScale(scale - e.deltaY * 0.0015)
    setScale(next)
    if (next === 1) setOffset({ x: 0, y: 0 })
  }

  const toggleZoom = () => {
    if (scale > 1) {
      setScale(1)
      setOffset({ x: 0, y: 0 })
    } else {
      setScale(2)
    }
  }

  if (!mounted) return null

  return createPortal(
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
      onWheel={onWheel}
      onDoubleClick={toggleZoom}
    >
      <button type="button" className="lightbox__close" aria-label="关闭" onClick={onClose}>
        <X size={20} strokeWidth={1.75} aria-hidden />
      </button>
      <img
        src={src}
        alt={alt}
        draggable={false}
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          cursor: scale > 1 ? 'grab' : 'zoom-in',
        }}
      />
    </div>,
    document.body,
  )
}
