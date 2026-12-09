import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useH5Stack } from '@/hooks/useH5Stack'
import { useNetworkPurchase } from '@/hooks/useNetworkPurchase'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { canOfferNetworkPurchase } from '@/lib/networkPurchaseUi'
import type { Person } from '../types/person'
import { projectSphereTiles } from '../lib/sphereProjection'
import { randomSphereLayout } from '../lib/sphereLayout'
import {
  SPHERE_AVATAR_SIZE as AVATAR_SIZE,
  SPHERE_HEMISPHERE_FADE as HEMISPHERE_FADE,
  SPHERE_PERSPECTIVE,
  SPHERE_RADIUS,
  sphereFitScale,
} from '../lib/sphereGeometry'
import { withPersonValue } from '../lib/personValue'
import { AvatarImage } from './AvatarImage'
import { PersonSpotlightCard } from './PersonSpotlightCard'
import './ImageSphere.css'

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
  /** 点击球上的人：优先交给外部跳转用户主页 */
  onSelectPerson?: (personId: string) => void
  onNetworkRefresh?: () => void
  onRequireAuth?: () => void
  /** 纯展示：不可点击打开名片 */
  decorative?: boolean
}

const SPHERE_SLOTS = 48
const SPHERE_SLOTS_H5 = 32
/** 位移小于该值的按下-抬起视为点击，否则视为拖动旋转 */
const TAP_SLOP_PX = 6
/** 背面半透明的头像不响应点击，避免点到被前排遮住的人 */
const TAP_MIN_OPACITY = 0.45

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
  onSelectPerson,
  onNetworkRefresh,
  onRequireAuth,
  decorative = false,
}: ImageSphereProps) {
  const { user } = useAuth()
  const containerRef = useRef<HTMLDivElement>(null)
  const rotX = useRef(0)
  const rotY = useRef(0)
  const velX = useRef(0)
  const velY = useRef(0)
  const dragging = useRef(false)
  /** 鼠标停在球上时暂停自转，否则头像会从指针下溜走，点不准 */
  const hovering = useRef(false)
  const lastPos = useRef({ x: 0, y: 0 })
  const downPos = useRef<{ x: number; y: number } | null>(null)
  const raf = useRef(0)
  const startLoopRef = useRef<() => void>(() => {})

  const [selected, setSelected] = useState<Person | null>(null)
  const [fitScale, setFitScale] = useState(1)
  const [sphereDragging, setSphereDragging] = useState(false)
  const tileRefs = useRef<Map<number, HTMLDivElement>>(new Map())
  const itemsRef = useRef<
    { slot: number; x: number; y: number; z: number; person: Person }[]
  >([])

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
      setFitScale(sphereFitScale(size))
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

  const slotCap = h5Stack ? SPHERE_SLOTS_H5 : SPHERE_SLOTS

  const slotCount = useMemo(() => {
    if (people.length === 0) return 0
    if (people.length <= 12) {
      return Math.max(people.length, Math.min(slotCap, people.length * 3))
    }
    return Math.min(96, Math.max(slotCap, people.length))
  }, [people.length, slotCap])

  const items = useMemo(() => {
    if (people.length === 0 || slotCount === 0) return []
    const base = randomSphereLayout(slotCount, radius, layoutSeed)
    return base.map((p, i) => ({ ...p, slot: i, person: people[i % people.length]! }))
  }, [people, radius, layoutSeed, slotCount])

  itemsRef.current = items

  const paintTiles = useCallback(() => {
    const list = itemsRef.current
    if (list.length === 0) return
    const projected = projectSphereTiles(list, rotX.current, rotY.current, radius, HEMISPHERE_FADE)
    for (const pt of projected) {
      const el = tileRefs.current.get(pt.slot)
      if (!el) continue
      el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, ${pt.z}px) scale(${pt.scale})`
      el.style.opacity = String(pt.opacity)
      el.style.zIndex = String(pt.drawZ)
    }
  }, [radius])

  useLayoutEffect(() => {
    paintTiles()
  }, [items, fitScale, paintTiles])

  useEffect(() => {
    // 结果层盖住时停转；搜索中（dimmed）改为加速自转，作为「正在检索」动效
    if (hideSpotlight) return

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const searching = dimmed
    let last = performance.now()

    const loop = (now: number) => {
      if (document.visibilityState === 'hidden') {
        raf.current = requestAnimationFrame(loop)
        return
      }

      const dt = Math.min((now - last) / 16.67, 2)
      last = now

      if (!dragging.current) {
        if (!reduceMotion.matches) {
          if (searching) {
            // 检索中：稳定高速绕 Y 轴旋转，略带俯仰抖动，传达「扫描」感
            velY.current = 0.038
            velX.current = Math.sin(now / 900) * 0.004
          } else if (
            autoRotate &&
            !hovering.current &&
            Math.abs(velX.current) < 0.02 &&
            Math.abs(velY.current) < 0.02
          ) {
            velY.current = 0.002
          }
        }
        if (!searching) {
          velX.current *= 0.96
          velY.current *= 0.96
        }
        rotX.current += velX.current * dt
        rotY.current += velY.current * dt
        rotX.current = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, rotX.current))
      }

      const motion =
        searching ||
        dragging.current ||
        Math.abs(velX.current) + Math.abs(velY.current) > 0.00025 ||
        (autoRotate && !reduceMotion.matches)

      if (motion) {
        paintTiles()
        raf.current = requestAnimationFrame(loop)
      }
    }

    const kick = () => {
      cancelAnimationFrame(raf.current)
      last = performance.now()
      raf.current = requestAnimationFrame(loop)
    }
    startLoopRef.current = kick
    if (
      searching ||
      autoRotate ||
      Math.abs(velX.current) + Math.abs(velY.current) > 0.00025
    ) {
      kick()
    }
    return () => cancelAnimationFrame(raf.current)
  }, [autoRotate, dimmed, hideSpotlight, paintTiles])

  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true
    setSphereDragging(true)
    startLoopRef.current()
    lastPos.current = { x: e.clientX, y: e.clientY }
    downPos.current = { x: e.clientX, y: e.clientY }
    velX.current = 0
    velY.current = 0
    containerRef.current?.setPointerCapture(e.pointerId)
  }

  /** 舞台持有 pointer capture，事件目标恒为舞台，按坐标找最上层的可见头像 */
  const personAtPoint = (x: number, y: number): Person | null => {
    for (const el of document.elementsFromPoint(x, y)) {
      if (!(el instanceof HTMLElement) || !el.classList.contains('sphere-tile')) continue
      if (Number(el.style.opacity || 1) < TAP_MIN_OPACITY) continue
      const slot = Number(el.dataset.slot)
      return itemsRef.current.find((it) => it.slot === slot)?.person ?? null
    }
    return null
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
    paintTiles()
  }

  const onPointerUp = (e: React.PointerEvent) => {
    dragging.current = false
    setSphereDragging(false)
    paintTiles()
    const start = downPos.current
    downPos.current = null
    if (e.type !== 'pointerup' || !start) return
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) return
    if (decorative) return
    const hit = personAtPoint(e.clientX, e.clientY)
    if (hit) {
      velX.current = 0
      velY.current = 0
      if (onSelectPerson) {
        onSelectPerson(hit.id)
        return
      }
      setSelected(resolvePerson(hit))
    }
  }

  return (
    <section
      className={`image-sphere-section${dimmed ? ' is-searching' : ''}`}
      aria-label={ariaLabel}
      aria-busy={dimmed || undefined}
    >
      <div className="sphere-arena">
        {dimmed ? (
          <div className="sphere-search-fx" aria-hidden>
            <span className="sphere-search-fx__ring sphere-search-fx__ring--a" />
            <span className="sphere-search-fx__ring sphere-search-fx__ring--b" />
            <span className="sphere-search-fx__scan" />
          </div>
        ) : null}
        <div
          ref={containerRef}
          className={`sphere-stage${sphereDragging ? ' sphere-stage--dragging' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') hovering.current = true
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'mouse') return
            hovering.current = false
            startLoopRef.current()
          }}
        >
        <div className="sphere-world" style={{ perspective: SPHERE_PERSPECTIVE }}>
          <div
            className="sphere-assembly"
            style={Math.abs(fitScale - 1) > 0.001 ? { transform: `scale(${fitScale})` } : undefined}
          >
            {items.map((pt) => (
              <div
                key={pt.slot}
                className="sphere-tile"
                role="presentation"
                aria-hidden
                data-slot={pt.slot}
                title={pt.person.name}
                ref={(el) => {
                  if (el) tileRefs.current.set(pt.slot, el)
                  else tileRefs.current.delete(pt.slot)
                }}
                style={{
                  width: imageSize,
                  height: imageSize,
                  marginLeft: -imageSize / 2,
                  marginTop: -imageSize / 2,
                }}
              >
                <AvatarImage src={pt.person.image} alt="" />
              </div>
            ))}
          </div>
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
              canRequestDm={Boolean(user && selected.id !== user.id && (selected.source ?? 'local') === 'local')}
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