'use client'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { PixelIcon } from './PixelIcon'
import { eventName, type Award } from './rewardEvent'
import './SparkReward.css'

// A native dialog sits in the browser's top layer. Attach the effect to the
// active dialog so it also follows the rotated playfield on a portrait phone.
export function SparkReward() {
  const anchor = useRef<HTMLSpanElement>(null)
  const serial = useRef(0)
  const [queue, setQueue] = useState<(Award & { key: number })[]>([])
  const [host, setHost] = useState<Element | null>(null)
  const active = queue[0]
  useLayoutEffect(() => {
    const lab = anchor.current!.parentElement!
    function target() {
      setHost(lab.querySelector('dialog[open]') ?? lab)
    }
    function receive(e: Event) {
      target()
      const item = { ...(e as CustomEvent<Award>).detail, key: ++serial.current }
      setQueue((prev) => [...prev, item])
    }
    window.addEventListener(eventName, receive)
    return () => window.removeEventListener(eventName, receive)
  }, [])
  useEffect(() => {
    if (!active) return
    const lab = anchor.current!.parentElement!
    const observer = new MutationObserver(() => setHost(lab.querySelector('dialog[open]') ?? lab))
    observer.observe(lab, { childList: true, subtree: true, attributeFilter: ['open'] })
    const timer = window.setTimeout(() => setQueue((prev) => prev.slice(1)), 1650)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [active])
  return (
    <>
      <span hidden ref={anchor} />
      {active &&
        host &&
        createPortal(
          <div key={active.key} className="spark-award" role="status" aria-live="polite" aria-atomic="true">
            <div className="spark-emission">
              {Array.from({ length: 20 }, (_, i) => (
                <i
                  aria-hidden="true"
                  key={i}
                  style={{ '--angle': i * 18 + 'deg', '--reach': (i % 3) * 16 + 78 + 'px' } as CSSProperties}
                />
              ))}
            </div>
            <div className="spark-medal">
              <PixelIcon name="star" />
              <strong>
                +{active.amount} <small>火花</small>
              </strong>
              <span>{active.title} · 已到账</span>
            </div>
          </div>,
          host,
        )}
    </>
  )
}
