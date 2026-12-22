import { FLOOR, type Run } from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import type { Ride } from '@/lib/jetMounts'
import { JETS, jetPaths } from './jets'
import { wake } from './jetEngines'
import { layers } from './pixelArt'
import { mountFrame } from './mountArt'

const white = '#fffde1'

// One clock and one renderer for the runner in the feed and on the course.
export function pilotArt(ctx: CanvasRenderingContext2D, look: BeastLook) {
  const jet = JETS[look.back]
  const parts = layers(look).map(({ layer, runs }) => ({
    layer,
    paths: runs.map((r) => ({ color: r.color, path: new Path2D(r.d) })),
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
      const radius = (1 - f) * (2 + power * 2) + 0.6 * Math.sin(t * 0.93 - j * 0.46)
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
  let plume: Path2D[] = []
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
    const riding = s.mounted
    const color = ride.paint[3]
    const shock = s.tick - s.impact
    const power = idle ? 0.83 : thrust ? 1 : 0.22
    const mech = riding && s.model === 'mech'
    const scale = (idle ? 1.54 : 1) * (mech ? 0.76 : riding ? 0.81 : 0.94)
    const angle = idle
      ? -0.07
      : s.crashed
        ? -0.4 + aftermath * 0.15
        : s.vy * (riding && ride.model === 'bike' ? 0.00088 : 0.0013)
    ctx.save()
    if (s.crashed)
      ctx.translate(x + aftermath * 1.6, Math.min(FLOOR, y - 2.6 * aftermath + 0.2 * aftermath ** 2))
    else ctx.translate(x, y)
    ctx.rotate(mech ? angle * 0.23 : angle)
    if (riding && s.model === 'gravity' && s.flipped && !idle) ctx.scale(1, -1)
    if (riding) {
      const age = s.tick - s.boarded
      const size = (idle ? 1.04 : 0.69) * Math.min(1, 0.2 + age / 10)
      const bike = ride.model === 'bike',
        ray = ride.model === 'ray'
      ctx.save()
      ctx.translate(0, mech ? -12 : bike ? -4 : 1)
      ctx.scale(size, size)
      if (mech) {
        if (!idle && s.y < FLOOR && thrust) {
          for (const dx of [-16, 16]) {
            ctx.save()
            ctx.translate(dx, 36)
            ctx.rotate(-Math.PI / 2)
            trail(0, 0, t, 0.71, ride.paint, -0.13)
            ctx.restore()
          }
        }
        if (shock < 8) {
          ctx.translate(0, 6 - shock * 0.7)
          ctx.scale(1.03, 0.87 + shock * 0.016)
        }
      } else if (s.model === 'gravity') {
        for (const dir of [-1, 1]) trail(-51, dir * 7, t, 1, [ride.paint[1], color, white], 0.01)
        if (s.tick - s.stroke < 16) ring(-28, 0, 18 + (s.tick - s.stroke) * 2, color)
      } else if (s.model === 'blink') {
        for (let j = 0; j < 5; j++) glint(-35 - j * 8, Math.sin(j + t * 0.09) * 21, j % 2 ? color : white)
      } else if (bike) {
        trail(-45, -1, t, thrust ? 1 : 0.65, ride.paint, 0.045)
        trail(-42, 4, t, 0.55, ride.paint, 0.02)
        if (s.tick - s.landed < 7) ctx.scale(1.02, 0.92)
      } else if (ray) {
        for (let j = 0; j < 13; j++) {
          const q = (t * 2 + 13 * j) % 70
          glint(-20 - q, Math.sin(q * 0.09 + j) * 16, ride.paint[2 + (j % 2)], 1)
        }
      } else if (thrust && !idle) {
        ctx.save()
        ctx.translate(56, -2)
        ctx.scale(-1, 1)
        trail(0, 0, t, 1, [ride.paint[1], ride.paint[2], ride.paint[3]], -0.12)
        ctx.restore()
      }
      // The flap is time-locked to each tap. Wheel rotation follows travel.
      const pose = bike ? offset * 0.34 + idle : ray && s.tick - s.stroke < 24 ? (s.tick - s.stroke) * 1.5 : t
      const mount = mountFrame(ride, pose)
      ctx.drawImage(mount, 72 - mount.width, -44)
      ctx.restore()
      if (mech) ctx.translate(-2, -12 - size * 12)
      else ctx.translate(-size * 5, -size * (bike ? 26 : 23))
      ctx.rotate(bike ? 0.17 : ray ? -0.08 : 0)
    }
    ctx.scale(-scale, scale)
    ctx.translate(-18, -22)
    if (!riding && (idle || thrust || s.y < FLOOR)) {
      const origin = (jet.ports[0] + jet.ports[jet.ports.length - 1]) / 2
      wake(look.back, t, power, (dx, dy, w, h, c) => {
        rect(origin + dx, 35 + dy, w, h, jet.colors[c])
      })
      const key = Math.floor(t / 3) + '-' + power
      if (lastFlame !== key) {
        plume = jetPaths(look.back, Math.floor(t / 3), power, 1.65, 1.38).map((d) => new Path2D(d))
        lastFlame = key
      }
      plume.forEach((path, i) => {
        ctx.fillStyle = jet.colors[i]
        ctx.fill(path)
      })
    }
    for (const { layer, paths } of parts) {
      if (mech && layer !== 'head') continue
      ctx.save()
      if (layer.startsWith('foot')) {
        const stride =
          (layer === 'foot-r' ? 1 : -1) *
          Math.round(Math.sin(t * (s.y === FLOOR ? 0.5 : 0.15)) * (s.y === FLOOR ? 3 : 1))
        ctx.translate(riding ? -3 : stride, riding ? -2 : Math.min(0, stride))
      }
      for (const path of paths) {
        ctx.fillStyle = path.color
        ctx.fill(path.path)
      }
      ctx.restore()
    }
    ctx.restore()
    if (!idle && s.tick - s.landed < 14)
      for (let i = 0; i < 9; i++) {
        const age = s.tick - s.landed
        rect(x - 8 - age * (2 + i * 0.3), 224 - Math.sin(age * 0.21) * (i % 4) * 3, 6, 2, white)
      }
  }
  return { pilot, rect, glint, ring, burst }
}
