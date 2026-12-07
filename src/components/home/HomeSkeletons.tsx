import { useEffect, useMemo, useRef, useState } from 'react'
import { Skeleton } from '@/components/ui/Skeleton'
import { randomSphereLayout } from '@/lib/sphereLayout'
import {
  SPHERE_AVATAR_SIZE as AVATAR_SIZE,
  SPHERE_HEMISPHERE_FADE as HEMISPHERE_FADE,
  SPHERE_RADIUS,
  round2,
  sphereFitScale,
} from '@/lib/sphereGeometry'
import './HomeSkeletons.css'

const SPHERE_SKEL_SLOTS = 24

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function SphereSkeleton() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [fitScale, setFitScale] = useState(1)

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const update = () => {
      const rect = el.getBoundingClientRect()
      const size = Math.min(rect.width || el.clientWidth, rect.height || el.clientHeight)
      if (size < 8) return
      setFitScale(sphereFitScale(size))
    }

    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const dots = useMemo(() => {
    const radius = SPHERE_RADIUS
    const layout = randomSphereLayout(SPHERE_SKEL_SLOTS, radius, 1)
  // 轻微倾角，避免完全正面显得呆板
    const rotX = 0.22
    const rotY = -0.35
    return layout
      .map((item, slot) => {
        const y1y = item.y * Math.cos(rotX) - item.z * Math.sin(rotX)
        const y1z = item.y * Math.sin(rotX) + item.z * Math.cos(rotX)
        const x1x = item.x * Math.cos(rotY) + y1z * Math.sin(rotY)
        const z = -item.x * Math.sin(rotY) + y1z * Math.cos(rotY)
        const x = x1x
        const y = y1y
        const hemisphere = smoothstep(0, HEMISPHERE_FADE, z)
        const depth = Math.max(0, z)
        const depthMix = 0.55 + Math.min(1, depth / radius) * 0.45
        const opacity = hemisphere * depthMix
        const scale = (0.82 + Math.min(1, depth / radius) * 0.22) * (0.35 + 0.65 * hemisphere)
        return {
          slot,
          x: round2(x),
          y: round2(y),
          z: round2(z),
          scale: round2(scale),
          opacity: round2(opacity),
        }
      })
      .filter((d) => d.opacity > 0.08)
      .sort((a, b) => a.z - b.z)
  }, [])

  return (
    <div ref={containerRef} className="sphere-stage sphere-skel-stage" aria-hidden>
      <div className="sphere-skel-world">
        <div
          className="sphere-skel-assembly"
          style={Math.abs(fitScale - 1) > 0.001 ? { transform: `scale(${fitScale})` } : undefined}
        >
          {dots.map((pt) => (
            <Skeleton
              key={pt.slot}
              round
              className="sphere-skel-dot"
              style={{
                width: AVATAR_SIZE,
                height: AVATAR_SIZE,
                marginLeft: -AVATAR_SIZE / 2,
                marginTop: -AVATAR_SIZE / 2,
                transform: `translate3d(${pt.x}px, ${pt.y}px, ${pt.z}px) scale(${pt.scale})`,
                opacity: pt.opacity,
                zIndex: Math.round(pt.z + SPHERE_RADIUS),
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

export function RecommendStripSkeleton() {
  return (
    <div className="recommend-skel" aria-hidden>
      <div className="recommend-skel__toolbar">
        <div className="recommend-skel__tabs">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="recommend-skel__tab" />
          ))}
        </div>
        <Skeleton className="recommend-skel__shuffle" />
      </div>
      <ul className="recommend-skel__list">
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i}>
            <div className="recommend-skel__card">
              <Skeleton round className="recommend-skel__avatar" />
              <div className="recommend-skel__body">
                <Skeleton className="recommend-skel__name" />
                <Skeleton className="recommend-skel__role" />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}