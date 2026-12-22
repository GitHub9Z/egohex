import { browserCanvas, pixelPath } from './canvas'
import { FLOOR, rushing, type Run } from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import type { Ride } from '@/lib/jetMounts'
import { JETS, jetRects } from './jets'
import { wake } from './jetEngines'
import { layers } from './pixelArt'
import { mountFrame, NOSE, SADDLE_Y } from './mountArt'

const white = '#fffde1'

// One clock and one renderer for the runner in the feed and on the course.
export function pilotArt(ctx: CanvasRenderingContext2D, look: BeastLook, createCanvas = browserCanvas) {
  const jet = JETS[look.back]
  const parts = layers(look).map(({ layer, runs }) => ({
    layer,
    paths: runs.map((r) => ({ color: r.color, paint: pixelPath(r.rects) })),
  }))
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
  function burst(x: number, y: number, age: number, color: string) {
    if (age > 27) return
    for (let i = 0; i < 17; i++) {
      const d = ((i % 3) + 2) * Math.sqrt(age) * 2
      const angle = i * 2.4
      const size = age < 12 ? 3 : 1
      rect(x + d * Math.cos(angle), y + d * Math.sin(angle), size, size, i % 2 ? color : white)
    }
  }
  let lastFlame = ''
  let plume: ReturnType<typeof pixelPath>[] = []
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
    const power = rushing(s) ? 1.18 : idle ? 0.82 : Math.round((0.16 + 0.84 * spool) * 10) / 10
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
      ctx.translate(x, y + 3 * squash)
      ctx.scale(1 + 0.13 * squash, 1 - 0.19 * squash)
      if (riding) {
        // Turn about the saddle, keeping the head pointed in the direction of flight.
        const dir = Math.cos(roll)
        ctx.transform(1, 0, Math.sin(roll) * 0.18, dir, 0, 0)
        ctx.rotate(pitch * dir * 0.74)
        const spawn = Math.min(1, age / 13)
        const size =
          (idle ? 1.03 : 0.68) * (0.16 + 0.84 * (1 - (1 - spawn) ** 3) + Math.sin(spawn * Math.PI) * 0.12)
        const beat = Math.sin((t * Math.PI) / 18)
        const bob = ground ? Math.abs(Math.sin(offset * 0.12)) * -2 : beat * 1.5
        ctx.translate(0, bob)
        ctx.save()
        ctx.scale(size, size)
        if (ride.model === 'gravity' && s.tick - s.stroke < 16)
          ring(0, 0, 20 + Math.max(0, t - s.stroke) * 2, color)
        if (ride.model === 'blink' || ride.model === 'ray')
          for (let j = 0; j < 9; j++) glint(-36 - j * 7, Math.sin(j + t * 0.1) * 17, j % 2 ? color : white, 1)
        if (diving && thrust && !idle) {
          ctx.save()
          ctx.translate(64, -15 + Math.sin((t * Math.PI) / 18 + 0.7) * 2)
          ctx.scale(-1, 1)
          trail(0, 0, t, 0.9, [ride.paint[1], ride.paint[2], color], 0.18)
          ctx.restore()
        }
        const grounded = ground && (ride.model === 'bike' || ride.model === 'mech')
        const pose = grounded ? offset * 0.34 : t + 7 * kick + 3 * liftOff
        const mount = mountFrame(ride, pose, grounded, diving && thrust && !idle, createCanvas)
        ctx.drawImage(mount, NOSE - mount.width, -SADDLE_Y)
        ctx.restore()
        ctx.translate(-size * 2, -size * 27 - Math.sin(Math.PI * spawn) * 6 + 2 * impulse)
        ctx.rotate((lean - pitch * 0.55) * dir)
      } else ctx.rotate(pitch)
    }
    ctx.scale(-scale, scale)
    ctx.translate(-18, -22)
    if (!s.crashed && !riding && (idle || thrust || rushing(s) || s.y < FLOOR)) {
      const origin = (jet.ports[0] + jet.ports[jet.ports.length - 1]) / 2
      wake(look.back, t, power, (dx, dy, w, h, c) => {
        rect(origin + dx * 0.67 - dy * 0.5, 35 + dx * 1.18 + dy * 0.58, w, h, jet.colors[c])
      })
      const key = Math.floor(t / 2) + '-' + power
      if (lastFlame !== key) {
        plume = jetRects(look.back, Math.floor(t / 2), power, 0.06, 2.6).map(pixelPath)
        lastFlame = key
      }
      // Widen around the plume axis, keeping the same ports and angle.
      ctx.save()
      ctx.translate(origin, 35)
      const width = 1.42 + 0.8 * power
      ctx.transform(width, 0, 0.38 * (1 - width), 1, 0, 0)
      ctx.translate(-origin, -35)
      plume.forEach((path, i) => {
        ctx.fillStyle = jet.colors[i]
        path(ctx)
      })
      ctx.restore()
    }
    for (const { layer, paths } of parts) {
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
      for (const path of paths) {
        ctx.fillStyle = path.color
        path.paint(ctx)
      }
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
