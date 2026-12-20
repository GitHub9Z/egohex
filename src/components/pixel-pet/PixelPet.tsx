'use client'

import { useEffect, useRef } from 'react'
import { useLocale } from '@/context/LocaleContext'
import { getPetBreed, PET_STAGES, type PublicPet } from '@/lib/pixelPet'
import { createPetBehavior, finishGround, type GroundPose, type Travel } from './petBehavior'
import { measurePostRoute } from './postPetRoute'
import { climbPath, finishStep, type SurfaceFrame, type Surfaces } from './petClimb'
import { GROUND, HEIGHT, WIDTH, motionSeconds, petFrame, type Mood, type Motion, type MotionMode } from './petRig'
import './PixelPet.css'

export type Landscape = (ctx: CanvasRenderingContext2D, ground: number, motion: Motion, time: number) => void

// Rotating individual 1px runs with Canvas antialiasing opens seams. At a
// corner, sample the rig on the destination grid and paint solid pixels only.
function paintCorner(ctx: CanvasRenderingContext2D, pixels: Uint8Array, scale: number,
  point: { x: number; y: number; angle: number; facing: number }) {
  const cos = Math.cos(point.angle) / scale
  const sin = Math.sin(point.angle) / scale
  const extent = Math.ceil(Math.hypot(WIDTH / 2, GROUND + 1) * scale)
  const maxX = Math.min(ctx.canvas.width, Math.ceil(point.x + extent))
  const maxY = Math.min(ctx.canvas.height, Math.ceil(point.y + extent))
  for (let y = Math.max(0, Math.floor(point.y - extent)); y < maxY; y++) {
    const dy = y + .5 - point.y
    let start = -1
    for (let x = Math.max(0, Math.floor(point.x - extent)); x <= maxX; x++) {
      const dx = x + .5 - point.x
      const u = Math.floor(WIDTH / 2 + point.facing * (cos * dx + sin * dy))
      const v = Math.floor(GROUND + 1 + cos * dy - sin * dx)
      if (x < maxX && u >= 0 && u < WIDTH && v >= 0 && v < HEIGHT && pixels[v * WIDTH + u]) {
        if (start < 0) start = x
      } else if (start >= 0) {
        ctx.fillRect(start, y, x - start, 1)
        start = -1
      }
    }
  }
}

type PixelPetProps = {
  pet: Omit<PublicPet, 'form'> & Partial<Pick<PublicPet, 'form'>>
  size?: number
  mood?: Mood
  motion?: MotionMode
  reaction?: Motion
  inPost?: boolean
  inStage?: boolean
  className?: string
  still?: boolean
  landscape?: Landscape
}

export function PixelPet({
  pet, size = 112, mood = 'idle', motion = 'idle', className = '', still = false, landscape, reaction, inPost = false, inStage = false,
}: PixelPetProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lastReaction = useRef<Motion | undefined>(undefined)
  const lastGround = useRef<GroundPose | undefined>(undefined)
  const lastContact = useRef<SurfaceFrame | undefined>(undefined)
  const lifetime = useRef(0)
  const travel = useRef<Travel>({ x: inPost ? .9 : .5, facing: inPost ? -1 : 1 })
  const { m } = useLocale()
  const breed = getPetBreed(pet.breed)
  const { outfit, accessory, form } = pet
  const stage = PET_STAGES.find(item => item.id === form)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const position = travel.current
    // Changing clothes or selecting a motion must not replay a previous tap.
    const response = lastReaction.current === reaction ? undefined : reaction
    lastReaction.current = reaction
    const behavior = createPetBehavior(breed.species, form, motionSeconds, motion, position, response)
    const scale = form === 'baby' ? .78 : form === 'junior' ? .9 : 1
    const roam = !!landscape || inStage
    let elapsed = 0
    let lastTick = 0
    const button = inPost ? el.parentElement : null
    const space = button?.parentElement
    let route: ReturnType<typeof measurePostRoute>
    let area: Surfaces | undefined
    let climb: ReturnType<typeof climbPath>
    let tripMode: 'climb' | 'jump' | undefined
    let tripRepeats = false
    let settling: ReturnType<typeof finishStep> | undefined
    const prior = lastContact.current
    const stopping = !still && lastGround.current && !reduced.matches
      ? finishGround(lastGround.current, position, motionSeconds) : undefined
    const started = lifetime.current
    let unit = scale
    let ready = !landscape && !inStage && !space
    let lane = 0
    let frame = 0
    let previous = -1
    let stepping = false
    let lastAction: Motion | undefined
    let visible = still || !!landscape || inStage

    function beginTrip(mode: 'climb' | 'jump', repeat: boolean) {
      tripMode = mode
      tripRepeats = repeat
      climb = undefined
      if (!area || !el || (mode === 'jump' && !area.gutter)) return
      const initial = route?.at(position.x, elapsed)
      const size = unit * WIDTH
      const x = initial && route ? initial.x + route.width / 2
        : size / 2 + (el.width - size) * (roam ? position.x : .5)
      climb = climbPath(area, unit, x, initial?.y ?? area.floor, mode === 'jump', repeat, position.facing)
      return climb?.duration
    }

    function draw(freeze = false) {
      if (!ctx || !el || !ready) return
      const clock = started + elapsed
      lifetime.current = clock
      const exit = !freeze && settling && elapsed < settling.duration ? settling.at(elapsed) : undefined
      const braking = !freeze && stopping && elapsed < stopping.duration
      const pose: GroundPose = exit ? { action: exit.action, time: elapsed, gait: exit.gait, turn: exit.turn }
        : braking ? stopping.at(elapsed, lane)
        : behavior(Math.max(0, elapsed - (settling?.duration ?? stopping?.duration ?? 0)), lane, beginTrip)
      if (freeze && motion === 'auto' && !response) pose.action = 'idle'
      const { action } = pose
      const traveling = !!exit || (action === tripMode && !!climb)
      const fast = traveling || braking || stepping || pose.turn || action === 'run' || action === 'jump'
      const fps = fast ? 60 : action === 'idle' ? 10 : 30
      const step = Math.floor(elapsed * fps)
      if (step === previous && lastAction === action) return
      previous = step
      lastAction = action
      const time = freeze && action !== 'idle' ? motionSeconds[action] * .48 : pose.time
      const contact = exit ?? (traveling ? climb?.at(time) : undefined)
      lastContact.current = contact
      lastGround.current = contact || freeze ? undefined : pose
      let hop = 0
      let jumpPhase = contact?.jump
      const ground = landscape ? el.height - 11 : inStage ? el.height - 5 : GROUND
      let left = Math.round((el.width - WIDTH * scale) * (roam ? position.x : .5))
      let baseline = button ? el.height - 1 : ground
      if (button && route) {
        const point = contact ? { x: contact.x - route.width / 2, y: contact.y, hop: 0 } : route.at(position.x, elapsed)
        const { x, y } = point
        hop = point.hop
        stepping = hop > 0
        if (!contact && (action === 'walk' || action === 'run' || action === 'idle')) jumpPhase = point.jump
        button.style.setProperty('--pet-x', x + 'px')
        button.style.setProperty('--pet-y', y + 'px')
        button.style.setProperty('--pet-angle', (contact?.angle ?? 0) + 'rad')
        button.style.setProperty('--pet-facing', String(contact?.facing ?? position.facing))
        button.style.pointerEvents = contact?.action === 'jump' ? 'none' : ''
      }
      ctx.clearRect(0, 0, el.width, el.height)
      ctx.fillStyle = '#000'
      landscape?.(ctx, ground, contact ? 'climb' : roam ? 'idle' : action, time)
      const stride = contact ? contact.cycle * motionSeconds[contact.action] : time
      const pixels = petFrame(breed, { outfit, accessory, form }, contact?.action ?? action,
        stride, mood, contact?.gait ?? pose.gait, contact?.grip, contact?.turn ?? pose.turn, clock, hop, pose.weight, jumpPhase)
      if (contact?.grip && !button) {
        paintCorner(ctx, pixels, scale, contact)
        return
      }
      if (contact && !button) {
        ctx.save()
        ctx.translate(Math.round(contact.x), Math.round(contact.y))
        ctx.rotate(contact.angle)
        ctx.scale(contact.facing, 1)
        left = -Math.round(WIDTH * scale / 2)
        baseline = -1
      }
      const mirror = !contact && roam && position.facing < 0
      for (let y = 0; y < HEIGHT; y++) {
        const row = baseline - Math.round((GROUND - y) * scale)
        const height = Math.round((GROUND - y) * scale) - Math.round((GROUND - y - 1) * scale)
        if (!height) continue
        let x = 0
        while (x < WIDTH) {
          if (!pixels[y * WIDTH + x]) {
            x++
            continue
          }
          const from = x++
          while (x < WIDTH && pixels[y * WIDTH + x]) x++
          const startX = Math.round(from * scale)
          const endX = Math.round(x * scale)
          ctx.fillRect(left + (mirror ? Math.round(WIDTH * scale) - endX : startX), row, endX - startX, height)
        }
      }
      if (contact && !button) ctx.restore()
      if (route && contact?.action === 'jump') {
        // Keep existing post content in front of the flight without adding
        // wrappers, changing its stacking order or intercepting any clicks.
        const dx = WIDTH / route.width
        const dy = HEIGHT / route.height
        for (const box of route.blockers) {
          const x = contact.facing > 0 ? box.left - contact.x : contact.x - box.right
          ctx.clearRect(Math.floor(WIDTH / 2 + x * dx), Math.floor(HEIGHT + (box.top - contact.y) * dy),
            Math.ceil((box.right - box.left) * dx) + 1, Math.ceil((box.bottom - box.top) * dy) + 1)
        }
      }
    }

    function tick(now: number) {
      if (lastTick) elapsed += Math.min(.1, Math.max(0, now - lastTick) / 1000)
      lastTick = now
      draw()
      frame = requestAnimationFrame(tick)
    }

    function sync() {
      cancelAnimationFrame(frame)
      if (!visible) return
      previous = -1
      lastTick = 0
      if (still || reduced.matches) draw(true)
      else tick(performance.now())
    }

    const resize = (landscape || inStage || space) ? new ResizeObserver(() => {
      if (landscape || inStage) {
        const ratio = el.height / Math.max(1, el.clientHeight)
        // Assigning the same width also clears a canvas. Keep the last frame
        // while a new motion or outfit reconnects the observers.
        const width = Math.max(WIDTH, Math.round(el.clientWidth * ratio))
        if (el.width !== width) el.width = width
        lane = roam ? Math.max(0, el.width / scale - WIDTH) : 0
        const status = el.parentElement?.querySelector('.pet-scene__status')
        const ceiling = status ? (status.getBoundingClientRect().bottom - el.getBoundingClientRect().top) * ratio + 2 : 2
        area = { left: 0, right: el.width, floor: el.height - (landscape ? 10 : 4), ceiling, rightSide: true }
      } else if (space && button) {
        route = measurePostRoute(button, space)
        button.style.setProperty('--pet-visible', route ? 'visible' : 'hidden')
        unit = (route?.width ?? 0) * scale / WIDTH
        area = route?.surfaces
        lane = route && unit ? route.length / unit : 0
      }
      if (!ready && prior && area && unit && !reduced.matches) {
        const span = el.width - WIDTH * scale
        const destination = prior.flight?.to.x ?? prior.x
        position.x = route ? route.fractionAt(destination)
          : Math.min(1, Math.max(0, (destination - WIDTH * scale / 2) / Math.max(1, span)))
        const goal = route?.at(position.x, 0)
        const x = goal && route ? goal.x + route.width / 2 : WIDTH * scale / 2 + span * position.x
        settling = finishStep(prior, x, goal?.y ?? area.floor, unit, area.floor, area.blockers)
        position.facing = settling.facing
      }
      if (tripMode) beginTrip(tripMode, tripRepeats)
      ready = !inPost || !!route
      sync()
    }) : undefined
    resize?.observe(space ?? el)
    const card = space?.closest('.post-card')
    if (card && resize) {
      resize.observe(card)
      resize.observe(el)
      card.querySelectorAll('.post-card__industry, .post-card__actions, .post-card__action, .post-card__rich').forEach(node => resize.observe(node))
    }
    const observer = !still && new IntersectionObserver(entries => {
      // Quick scrolling can queue both an exit and a re-entry for this canvas.
      visible = entries[entries.length - 1].isIntersecting
      sync()
    })
    if (observer) observer.observe(el)
    reduced.addEventListener('change', sync)
    sync()
    return () => {
      cancelAnimationFrame(frame)
      if (observer) observer.disconnect()
      resize?.disconnect()
      reduced.removeEventListener('change', sync)
    }
  }, [accessory, breed, form, landscape, mood, motion, inPost, inStage, outfit, reaction, still])

  return (
    <canvas
      ref={canvas}
      className={`pixel-pet ${className}`}
      width={WIDTH}
      height={landscape ? 120 : inStage ? 104 : HEIGHT}
      style={landscape ? undefined : inStage ? { width: '100%', height: '100%' } : { width: size }}
      role="img"
      aria-hidden={still || undefined}
      aria-label={`${m.pixelPet.breedName(breed.nameZh, breed.nameEn)} · ${stage ? m.pixelPet.breedName(stage.nameZh, stage.nameEn) : m.pixelPet.level(pet.level)}`}
    />
  )
}
