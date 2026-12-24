import { browserCanvas, pixelPath } from './canvas'
import { FLOOR, hovering, rushing, type Run } from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import { RIDES, type Ride } from '@/lib/jetMounts'
import { activeSkill } from '@/lib/jetSkills'
import { plumeBrush } from './plumeBrush'
import { layers } from './pixelArt'
import { paintMount, saddleLift } from './mountArt'

const white = '#fffde1'
// Drawing scale of each species about the saddle. Cosmetic: hit boxes are shared.
const BUILD: Record<Ride['model'], number> = { bike: 0.9, mech: 1.24, ray: 1, drake: 1.1, gravity: 1, blink: 0.96 }

// One clock and one renderer for the runner in the feed and on the course.
export function pilotArt(
  ctx: CanvasRenderingContext2D,
  look: BeastLook,
  createCanvas = browserCanvas,
  plume = plumeBrush(look.back, createCanvas),
) {
  const art = layers(look)
  const sheet = createCanvas === browserCanvas ? undefined : createCanvas()
  const cell = 48
  if (sheet) {
    sheet.width = cell * art.length
    sheet.height = cell
  }
  const parts = art.map(({ layer, runs }, i) => {
    const offset = i * cell
    const paths = runs.map((r) => ({ color: r.color, paint: pixelPath(r.rects) }))
    const draw = (target: CanvasRenderingContext2D) => {
      for (const path of paths) {
        target.fillStyle = path.color
        path.paint(target)
      }
    }
    if (!sheet) return { layer, draw }
    const pen = sheet.getContext('2d')!
    pen.save()
    pen.translate(offset, 0)
    draw(pen)
    pen.restore()
    return {
      layer,
      draw: (target: CanvasRenderingContext2D) =>
        target.drawImage(sheet, offset, 0, cell, cell, 0, 0, cell, cell),
    }
  })
  function rect(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  function glint(x: number, y: number, c: string, n = 2) {
    rect(x - n, y, n * 2 + 1, 1, c)
    rect(x, y - n, 1, n * 2 + 1, c)
    rect(x, y, 1, 1, white)
  }
  function trail(x: number, y: number, t: number, power: number, colors: readonly string[], slope: number) {
    const length = 15 + power * 47
    ctx.save()
    ctx.translate(x, y)
    for (let j = 0; j < length; j++) {
      const f = j / length
      const cy = slope * j + Math.sin(t * 0.32 - j * 0.19) * f * 2
      const radius = (1 - f) * (3.4 + power * 4.2) + 0.6 * Math.sin(t * 0.93 - j * 0.46)
      if (radius <= 0) continue
      rect(-j, cy - radius, 2, Math.ceil(2 * radius), colors[0])
      if (radius > 1) rect(-j, cy - radius * 0.66, 2, Math.ceil(radius * 1.3), colors[1])
      if (radius > 2) rect(-j, cy - 1, 2, 2, colors[2])
      if (j < length * 0.35) rect(-j, cy, 2, 1, white)
    }
    for (let i = 0; i < 20; i++) {
      const f = ((t * 1.6 + i * 3.7) % 72) / 72
      const d = f * (length + 14)
      rect(-d, slope * d + (((i * 11) % 15) - 7) * f, 1 + Math.round(3 * (1 - f)), 1, colors[i % 3])
    }
    ctx.restore()
  }
  function ring(x: number, y: number, r: number, c: string) {
    for (let i = 0; i < 48; i++) {
      const a = (Math.PI * i) / 24
      rect(x + r * Math.sin(a) - 1, y + r * Math.cos(a) - 1, 3, 3, i % 3 ? c : white)
    }
  }
  // Skin trails: premium mounts leave sparks, stars, bubbles, leaves or light
  // in the air behind them. Fixed budget, positions derived from the clock.
  const styles = new Map<string, number>()
  function skinTrail(ride: Ride, t: number) {
    let style = styles.get(ride.id)
    if (style === undefined) {
      style = RIDES.filter((r) => r.model === ride.model).indexOf(ride)
      styles.set(ride.id, style)
    }
    const [, base, light, glow] = ride.paint
    if (!style) {
      if (ride.model === 'blink' || ride.model === 'ray')
        for (let j = 0; j < 9; j++) glint(-36 - j * 7, Math.sin(j + t * 0.1) * 17, j % 2 ? glow : white, 1)
      return
    }
    const n = style === 2 || style === 5 ? 12 : 9
    for (let j = 0; j < n; j++) {
      const u = (t * 0.022 + j / n) % 1
      const px = -40 - u * 110,
        py = Math.sin(j * 2.3 + t * 0.07) * 16 * (0.4 + u) + (j % 3) * 4 - 6
      const big = u < 0.35
      if (style === 1) rect(px, py, big ? 3 : 2, big ? 3 : 2, j % 2 ? glow : light)
      else if (style === 2) glint(px, py, j % 3 ? glow : white, big ? 3 : 1)
      else if (style === 3) {
        const r = big ? 3 : 2
        rect(px - r, py, 1, 1, light)
        rect(px + r, py, 1, 1, light)
        rect(px, py - r, 1, 1, light)
        rect(px, py + r, 1, 1, light)
        rect(px - 1, py - 1, 1, 1, white)
      } else if (style === 4) {
        rect(px, py, 4, 2, j % 2 ? base : light)
        rect(px + 1, py - 1, 2, 1, j % 2 ? light : glow)
      } else {
        rect(px, py, 10 * (1 - u) + 2, 1, j % 2 ? glow : light)
        if (j % 3 === 0) glint(px, py, white, big ? 3 : 2)
      }
    }
  }
  function burst(x: number, y: number, age: number, color: string) {
    if (age > 27) return
    for (let i = 0; i < 17; i++) {
      const d = ((i % 3) + 2) * Math.sqrt(age) * 2
      const angle = i * 2.4
      const size = age < 12 ? 3 : 1
      rect(x + d * Math.cos(angle), y + d * Math.sin(angle), size, size, i % 2 ? color : white)
    }
  }
  // Motion is visual only. The fixed-step replay never depends on a render frame.
  let pitch = 0,
    lean = 0,
    spool = 0,
    last = -1,
    roll = 0
  function pilot(
    s: Run,
    ride: Ride,
    x: number,
    y: number,
    t: number,
    offset: number,
    thrust: boolean,
    idle = 0,
    aftermath = 0,
  ) {
    const riding = s.mounted && !s.crashed
    const color = ride.paint[3]
    const scale = (idle ? 1.54 : 1) * (riding ? 0.8 : 0.94)
    const age = idle ? 100 : Math.max(0, t - s.boarded)
    const dt = last < 0 || t < last ? 1 : Math.min(4, t - last)
    last = t
    const tap = Math.max(0, t - s.tapped)
    const kick = Math.exp(-tap * 0.14) * Math.sin((tap + 1) * 0.43)
    const release = Math.max(0, t - s.released)
    const liftOff = Math.exp(-release * 0.19) * Math.sin(release * 0.41)
    const landing = Math.max(0, t - s.landed)
    const squash = Math.exp(-landing * 0.18) * Math.sin((landing + 1) * 0.39)
    const ground = !idle && s.y === FLOOR
    const diving = riding && ride.model === 'drake'
    const impulse = (kick - liftOff * 0.42) * (diving ? -1 : 1)
    const speed = Math.min(1, Math.max(-1, s.vy / 180))
    const tilt = idle ? -0.05 : speed * 0.21 - impulse * 0.25 + squash * 0.13
    pitch += (tilt - pitch) * (1 - Math.exp(-0.46 * dt))
    lean += (tilt * 1.35 - impulse * 0.23 - lean) * (1 - Math.exp(-0.26 * dt))
    spool += ((thrust ? 1 : 0) - spool) * (1 - Math.exp(-(thrust ? 0.65 : 0.28) * dt))
    const power = rushing(s) ? 1.18 : idle ? 0.82 : hovering(s) ? 0.55 : 0.09 + 0.91 * spool
    const flipped = riding && ride.model === 'gravity' && s.flipped
    const target = flipped ? Math.PI : 0
    roll = riding ? roll + (target - roll) * (1 - Math.exp(-0.38 * dt)) : 0
    ctx.save()
    if (s.crashed) {
      // Hit-stop, free fall, then two smaller bounces and a friction-limited roll.
      const f = Math.max(0, aftermath - 3)
      const startY = Math.min(FLOOR, y - (s.mounted ? (s.flipped ? -11 : 14) : 0))
      const gravity = 0.46,
        launch = 3.2
      const impact = (launch + Math.sqrt(launch ** 2 + 2 * gravity * (FLOOR - startY))) / gravity
      const landed = Math.max(0, f - impact)
      const bounce =
        landed < 13 ? 0.22 * landed * (13 - landed) : landed < 21 ? 0.18 * (landed - 13) * (21 - landed) : 0
      const height = landed > 0 ? FLOOR - bounce : startY - launch * f + gravity * f * f * 0.5
      const dx = Math.min(f, impact) * 1.18 + 39 * (1 - Math.exp(-landed * 0.08))
      const impactScale = landed > 0 ? Math.exp(-landed * 0.24) * Math.sin(landed * 0.64) : 0
      for (let i = 0; i < 13; i++) {
        const a = f - i * 1.4
        if (a > 0 && a < 23)
          rect(x + dx - a * 1.1, height - a * (0.32 + (i % 4) * 0.36), 3, 2, i % 2 ? '#ff7029' : white)
        if (landed > 0 && landed < 22) {
          const d = landed * (0.6 + i * 0.15)
          rect(x + dx - d, 226 - Math.sin(landed * 0.14) * (i % 5) * 3, 6, 2, i % 2 ? white : '#fdac46')
        }
      }
      ctx.translate(x + dx, height)
      ctx.scale(1 + impactScale * 0.25, 1 - impactScale * 0.25)
      const hitAngle = Math.min(f, impact) * 0.185
      const restAngle = Math.ceil(hitAngle / (2 * Math.PI)) * 2 * Math.PI + Math.PI * 0.5
      ctx.rotate(hitAngle + (restAngle - hitAngle) * (1 - Math.exp(-landed * 0.104)))
    } else {
      // Hovering at launch: a slow bob so the pilot reads as holding altitude.
      const hover = !idle && hovering(s) ? Math.sin(t * 0.11) * 2.5 : 0
      ctx.translate(x, y + 3 * squash + hover)
      ctx.scale(1 + 0.13 * squash, 1 - 0.19 * squash)
      if (riding) {
        // Turn about the saddle, keeping the head pointed in the direction of flight.
        const dir = Math.cos(roll)
        ctx.transform(1, 0, Math.sin(roll) * 0.18, dir, 0, 0)
        ctx.rotate(pitch * dir * 0.74)
        const spawn = Math.min(1, age / 13)
        // Species differ in build: the stone behemoth towers over the raptor.
        const size =
          (idle ? 1.03 : 0.68) *
          BUILD[ride.model] *
          (0.16 + 0.84 * (1 - (1 - spawn) ** 3) + Math.sin(spawn * Math.PI) * 0.12)
        const beat = Math.sin((t * Math.PI) / 18)
        const bob = ground ? Math.abs(Math.sin(offset * 0.12)) * -2 : beat * 1.5
        ctx.translate(0, bob)
        ctx.save()
        ctx.scale(size, size)
        if (ride.model === 'gravity' && s.tick - s.stroke < 16)
          ring(0, 0, 20 + Math.max(0, t - s.stroke) * 2, color)
        skinTrail(ride, t)
        if (diving && thrust && !idle) {
          ctx.save()
          ctx.translate(58, -6 + Math.sin((t * Math.PI) / 18 + 0.7) * 2)
          ctx.scale(-1, 1)
          trail(0, 0, t, 0.9, [ride.paint[1], ride.paint[2], color], 0.18)
          ctx.restore()
        }
        const grounded = ground && (ride.model === 'bike' || ride.model === 'mech')
        const pose = grounded ? offset * 0.5 : t + 7 * kick + 3 * liftOff
        // Held input: the drake dives breathing fire, the ray glides on
        // spread wings, the mech hovers on its vents while falling.
        const action =
          !idle &&
          thrust &&
          (diving || (!ground && (ride.model === 'ray' || (ride.model === 'mech' && s.vy >= 0))))
        // Dashing and phasing leave fading afterimages of the mount.
        const skill = idle ? null : activeSkill(s)
        if (skill === 'blink' || skill === 'bike') {
          for (let k = 3; k >= 1; k--) {
            ctx.save()
            ctx.globalAlpha = 0.34 - k * 0.08
            ctx.translate(-k * (skill === 'bike' ? 22 : 16), skill === 'blink' ? Math.sin(t * 0.2 + k) * 4 : 0)
            paintMount(ctx, ride, pose - k * 2, grounded, action, createCanvas, true)
            ctx.restore()
          }
        }
        paintMount(ctx, ride, pose, grounded, action, createCanvas)
        const seat = saddleLift(ride, pose, grounded, action)
        ctx.restore()
        ctx.translate(-size * 2, -size * (27 - seat) - Math.sin(Math.PI * spawn) * 6 + 2 * impulse)
        ctx.rotate((lean - pitch * 0.55) * dir)
      } else ctx.rotate(pitch)
    }
    ctx.scale(-scale, scale)
    ctx.translate(-18, -22)
    if (!s.crashed && !riding && (idle || thrust || rushing(s) || s.y < FLOOR)) {
      plume(ctx, Math.floor(t), Math.round(power * 50) / 50, 0.05 + speed * 0.08, 2.14)
    }
    for (const { layer, draw } of parts) {
      ctx.save()
      if (layer === 'head' && !s.crashed) {
        ctx.translate(18, 22)
        ctx.rotate((pitch - lean) * 0.62 + impulse * 0.075)
        ctx.translate(-18, -22 + 1.4 * squash)
      }
      if (layer.startsWith('foot')) {
        const sign = layer === 'foot-r' ? 1 : -1
        const stride = sign * Math.sin(t * (ground ? 0.5 : 0.15)) * (ground ? 3 : 1)
        ctx.translate(
          riding ? -3 + sign * 1.5 + 3 * impulse : stride,
          riding ? -2 + 2 * impulse : Math.min(0, stride),
        )
      }
      draw(ctx)
      ctx.restore()
    }
    ctx.restore()
    if (!idle && !s.crashed && landing < 14)
      for (let i = 0; i < 9; i++) {
        rect(x - 8 - landing * (2 + i * 0.3), 224 - Math.sin(landing * 0.21) * (i % 4) * 3, 6, 2, white)
      }
  }
  return { pilot, rect, glint, ring, burst }
}
