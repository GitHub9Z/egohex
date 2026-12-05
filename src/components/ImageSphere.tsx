import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useH5Stack } from '@/hooks/useH5Stack'
import { useNetworkPurchase } from '@/hooks/useNetworkPurchase'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { canOfferNetworkPurchase } from '@/lib/networkPurchaseUi'
import type { Person } from '../types/person'
import { randomSphereLayout } from '../lib/sphereLayout'
import { withPersonValue } from '../lib/personValue'
import { AvatarImage } from './AvatarImage'
import { PersonSpotlightCard } from './PersonSpotlightCard'
import './ImageSphere.css'

function rotateY(x: number, z: number, rad: number) {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { x: x * c + z * s, z: -x * s + z * c }
}

function rotateX(y: number, z: number, rad: number) {
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return { y: y * c - z * s, z: y * s + z * c }
}

/** 0 below edge0, 1 above edge1, smooth in between */
function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

type ImageSphereProps = {
  people: Person[]
  /** 无障碍：说明球面为示意展示 */
  ariaLabel?: string
  autoRotate?: boolean
  layoutSeed?: number
  dimmed?: boolean
  /** 检索结果等全屏层打开时关闭球面详情，避免盖住上层 */
  hideSpotlight?: boolean
  /** 从外链入（如推荐列表）打开名片 */
  openPersonId?: string | null
  onOpenPersonConsumed?: () => void
  personOverrides?: ReadonlyMap<string, Person>
  dmEligibleIds?: ReadonlySet<string>
  onOpenDm?: (peerId: string) => void
  onNetworkRefresh?: () => void
  onRequireAuth?: () => void
}

const SPHERE_SLOTS = 72
const SPHERE_RADIUS = 128
const AVATAR_SIZE = 24
const SPHERE_PERSPECTIVE = 1000
/** Near-face foreshortening from perspective + small hover buffer */
const PERSPECTIVE_PAD =
  (SPHERE_PERSPECTIVE / (SPHERE_PERSPECTIVE - SPHERE_RADIUS)) * 1.1
/** Design canvas so tiles stay inside the stage (radius + avatar + perspective spill) */
const DESIGN_SPAN = (SPHERE_RADIUS * 2 + AVATAR_SIZE) * PERSPECTIVE_PAD
/** z 从 0 跨过赤道时的淡入淡出宽度 */
const HEMISPHERE_FADE = 28

export function ImageSphere({
  people,
  ariaLabel = '示意人脉球',
  autoRotate = true,
  layoutSeed = 1,
  dimmed = false,
  hideSpotlight = false,
  openPersonId = null,
  onOpenPersonConsumed,
  personOverrides,
  dmEligibleIds,
  onOpenDm,
  onNetworkRefresh,
  onRequireAuth,
}: ImageSphereProps) {
  const { user } = useAuth()
  const containerRef = useRef<HTMLDivElement>(null)
  const rotX = useRef(0)
  const rotY = useRef(0)
  const velX = useRef(0)
  const velY = useRef(0)
  const dragging = useRef(false)
  const lastPos = useRef({ x: 0, y: 0 })
  const raf = useRef(0)

  const [, setTick] = useState(0)
  const [selected, setSelected] = useState<Person | null>(null)
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null)
  const [fitScale, setFitScale] = useState(1)

  const purchase = useNetworkPurchase(selected, user?.id, onNetworkRefresh)
  const h5Stack = useH5Stack()

  useBodyScrollLock(Boolean(selected))

  useEffect(() => {
    if (hideSpotlight || dimmed) setSelected(null)
  }, [hideSpotlight, dimmed])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const update = () => {
      const rect = el.getBoundingClientRect()
      const width = rect.width || el.clientWidth
      const height = rect.height || el.clientHeight
      const size = Math.min(width, height)
      if (size < 8) return
      setFitScale(Math.min(1, size / DESIGN_SPAN))
    }

    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const resolvePerson = useCallback(
    (p: Person) => withPersonValue(personOverrides?.get(p.id) ?? p),
    [personOverrides],
  )

  useEffect(() => {
    if (!openPersonId) return
    const base = people.find((p) => p.id === openPersonId)
    const override = personOverrides?.get(openPersonId)
    if (base) {
      setSelected(resolvePerson(base))
      onOpenPersonConsumed?.()
    } else if (override) {
      setSelected(withPersonValue(override))
      onOpenPersonConsumed?.()
    }
  }, [openPersonId, people, personOverrides, onOpenPersonConsumed, resolvePerson])

  const radius = SPHERE_RADIUS
  const imageSize = AVATAR_SIZE

  const slotCount = useMemo(() => {
    if (people.length === 0) return 0
    if (people.length <= 12) return Math.max(people.length, Math.min(SPHERE_SLOTS, people.length * 3))
    return Math.min(96, Math.max(SPHERE_SLOTS, people.length))
  }, [people.length])

  const items = useMemo(() => {
    if (people.length === 0 || slotCount === 0) return []
    const base = randomSphereLayout(slotCount, radius, layoutSeed)
    return base.map((p, i) => ({ ...p, slot: i, person: people[i % people.length]! }))
  }, [people, radius, layoutSeed, slotCount])

  const bump = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 16.67, 2)
      last = now

      if (!dragging.current) {
        if (autoRotate && Math.abs(velX.current) < 0.02 && Math.abs(velY.current) < 0.02) {
          velY.current = 0.002
        }
        velX.current *= 0.96
        velY.current *= 0.96
        rotX.current += velX.current * dt
        rotY.current += velY.current * dt
        rotX.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, rotX.current))
      }

      bump()
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf.current)
  }, [autoRotate, bump])

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.sphere-tile')) return
    dragging.current = true
    lastPos.current = { x: e.clientX, y: e.clientY }
    velX.current = 0
    velY.current = 0
    containerRef.current?.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current) return
    const dx = e.clientX - lastPos.current.x
    const dy = e.clientY - lastPos.current.y
    lastPos.current = { x: e.clientX, y: e.clientY }
    const sens = 0.004
    rotY.current += dx * sens
    rotX.current += dy * sens
    rotX.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, rotX.current))
    velX.current = dy * sens * 0.3
    velY.current = dx * sens * 0.3
    bump()
  }

  const onPointerUp = () => {
    dragging.current = false
  }

  const projected = items.map((item) => {
    const y1 = rotateX(item.y, item.z, rotX.current)
    const x1 = rotateY(item.x, y1.z, rotY.current)
    const y = y1.y
    const x = x1.x
    const z = x1.z
    const hemisphere = smoothstep(0, HEMISPHERE_FADE, z)
    const depth = Math.max(0, z)
    const depthMix = 0.55 + Math.min(1, depth / radius) * 0.45
    const opacity = hemisphere * depthMix
    const scale = (0.82 + Math.min(1, depth / radius) * 0.22) * (0.35 + 0.65 * hemisphere)
    const interactive = opacity > 0.12
    return { ...item, x, y, z, scale, opacity, interactive }
  })

  projected.sort((a, b) => a.z - b.z)

  return (
    <section
      className={`image-sphere-section${dimmed ? ' is-searching' : ''}`}
      aria-label={ariaLabel}
    >
      <div
        ref={containerRef}
        className="sphere-stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className="sphere-world" style={{ perspective: SPHERE_PERSPECTIVE }}>
          <div
            className="sphere-assembly"
            style={fitScale < 0.999 ? { transform: `scale(${fitScale})` } : undefined}
          >
            {projected.map((pt) => (
              <button
                key={pt.slot}
                type="button"
                className="sphere-tile"
                style={{
                  width: imageSize,
                  height: imageSize,
                  marginLeft: -imageSize / 2,
                  marginTop: -imageSize / 2,
                  transform: `translate3d(${pt.x}px, ${pt.y}px, ${pt.z}px) scale(${pt.scale * (hoveredSlot === pt.slot ? 1.12 : 1)})`,
                  opacity: pt.opacity,
                  pointerEvents: pt.interactive ? 'auto' : 'none',
                  zIndex: Math.round(pt.z + radius),
                }}
                onClick={() => setSelected(resolvePerson(pt.person))}
                onPointerEnter={() => pt.interactive ? setHoveredSlot(pt.slot) : undefined}
                onPointerLeave={() => setHoveredSlot(null)}
                tabIndex={pt.interactive ? 0 : -1}
                aria-hidden={!pt.interactive}
              >
                <AvatarImage src={pt.person.image} alt={pt.person.name} />
              </button>
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div
            className="spotlight-backdrop"
            data-h5-stack={h5Stack ? '' : undefined}
            initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
            animate={h5Stack ? { x: 0 } : { opacity: 1 }}
            exit={
              h5Stack
                ? { x: '100%', transition: h5StackExitTransition }
                : { opacity: 0 }
            }
            transition={h5Stack ? h5StackEnterTransition : undefined}
            onClick={h5Stack ? undefined : () => setSelected(null)}
          >
            <PersonSpotlightCard
              person={selected}
              stackMode={h5Stack}
              onClose={() => setSelected(null)}
              dmAvailable={Boolean(
                (selected.canDm ||
                  dmEligibleIds?.has(selected.id) ||
                  purchase.completed) &&
                  onOpenDm,
              )}
              onOpenDm={
                onOpenDm
                  ? () => {
                      onOpenDm(selected.id)
                      setSelected(null)
                    }
                  : undefined
              }
              purchase={
                canOfferNetworkPurchase(selected, user?.id)
                  ? {
                      offer: true,
                      needLogin: !user,
                      quote: purchase.quote,
                      loading: purchase.loading,
                      paying: purchase.paying,
                      error: purchase.error,
                      completed: purchase.completed,
                      pathNames: purchase.pathNames,
                      onPay: () => void purchase.pay(),
                      onNeedLogin: onRequireAuth,
                    }
                  : undefined
              }
            />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}