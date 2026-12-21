import {
  CHARGE,
  FLOOR,
  HEIGHT,
  PILOT_X,
  arcVector,
  blinkTarget,
  type Power,
  speed,
  missileOffset,
  MISSILE_LOCK,
  LASER_ON,
  LASER_OFF,
  type Gate,
  type Run,
} from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import { JETS, jetPaths } from './jets'
import { skyway } from './skyway'
import { mountFrame } from './mountArt'
import { RIDES, type Ride } from '@/lib/jetMounts'
import { layers } from './pixelArt'

const ink = '#1b193b'
const white = '#fffde1'
const cyan = '#41fffc'
const amber = '#ffcf43'

// World units use the same grid as the simulation. Two device pixels per
// unit preserve small details like the helmet shine when the pilot banks.
export function runArt(canvas: HTMLCanvasElement, look: BeastLook) {
  const ctx = canvas.getContext('2d')!
  const sky = skyway(look.scene)
  const jet = JETS[look.back]
  const parts = layers(look).map(({ layer, runs }) => ({
    layer,
    paths: runs.map((r) => ({ color: r.color, path: new Path2D(r.d) })),
  }))
  let width = 0
  function resize() {
    width = Math.round((HEIGHT * canvas.clientWidth) / Math.max(1, canvas.clientHeight))
    const dpr = Math.min(4, Math.max(2, Math.round((canvas.clientHeight * (window.devicePixelRatio || 1)) / HEIGHT)))
    canvas.width = width * dpr
    canvas.height = HEIGHT * dpr
    ctx.scale(dpr, dpr)
    ctx.imageSmoothingEnabled = false
  }
  function rect(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  function glint(x: number, y: number, c: string, n = 2) {
    rect(x - n, y, n * 2 + 1, 1, c)
    rect(x, y - n, 1, n * 2 + 1, c)
    rect(x, y, 1, 1, white)
  }
  function coin(x: number, y: number, t: number) {
    const w = 1.5 + Math.round(3.5 * Math.abs(Math.cos(t * 0.073)))
    ctx.save()
    ctx.translate(x, y)
    for (let j = -6; j <= 6; j++) {
      const half = Math.round(w * Math.sqrt(1 - (j / 6.5) ** 2))
      rect(-half - 1, j, half * 2 + 2, 1, '#713327')
      rect(-half, j, half * 2, 1, j < -3 ? '#fff497' : j < 3 ? '#ffdc29' : '#f8960e')
      if (Math.abs(j) < 4 && half > 2) rect(-half + 1, j, 2 * half - 2, 1, '#e48204')
    }
    rect(-1, -3, 2, 6, '#fff964')
    rect(-w + 1, -3, 1, 3, white)
    if (t % 47 < 12) glint(-2, -4, white, 2)
    ctx.restore()
  }
  function capsule(x: number, y: number, t: number, ride: Ride) {
    ctx.save()
    ctx.translate(x, y + Math.sin(t * 0.13) * 2)
    ring(0, 0, 18, amber)
    for (let i = -16; i <= 16; i++) {
      const half = Math.round(Math.sqrt(272 - i * i))
      rect(-half, i, 2 * half, 1, i < -10 ? '#643f9f' : '#272455')
    }
    ctx.drawImage(mountFrame(ride, t), -17, -10, 34, 21)
    glint(11, -13, white, 3)
    glint(-14, 8, amber, 2)
    ctx.restore()
  }
  function rocket(x: number, y: number, t: number) {
    ctx.save()
    ctx.translate(x, y)
    rect(7, -3, 14 + (t % 6), 6, '#ff7622')
    rect(7, -1, 10 + (t % 4), 2, white)
    rect(5, -9, 8, 18, ink)
    rect(7, -8, 5, 16, '#fc455b')
    for (let j = -6; j <= 6; j++) {
      const left = -14 + Math.abs(j)
      rect(left, j, 10 - left, 1, ink)
      if (Math.abs(j) < 5) {
        rect(left + 2, j, 7 - left, 1, j < 1 ? '#ff5563' : '#c62850')
        rect(2, j, 4, 1, j < 1 ? white : '#b4a4c4')
      }
    }
    rect(-7, -3, 6, 4, ink)
    rect(-6, -2, 4, 1, amber)
    ctx.restore()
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
  function scenery(offset: number, t: number) {
    sky(ctx, width, offset)
    for (let i = 0; i < 22; i++) {
      const span = width + 36
      const x = ((((i * 137 - offset * (i % 3 === 0 ? 0.48 : 0.26)) % span) + span) % span) - 18
      const y = 12 + ((i * 61) % 200)
      if (i % 3) rect(x, y, 4 + (i % 10), 1, '#ffffff66')
      else glint(x, y, '#fffee9bb', Math.round(1 + Math.sin(t * 0.05 + i)))
    }
    // Rail with scrolling vents and running lights.
    rect(0, 229, width, 11, ink)
    rect(0, 230, width, 2, '#efecff')
    rect(0, 232, width, 3, '#9382cb')
    for (let x = -Math.round(offset % 44); x < width; x += 44) {
      rect(x, 230, 3, 5, '#4a3e76')
      rect(x + 6, 237, 17, 2, '#51497e')
      for (let n = 0; n < 3; n++) rect(x + 28 + 4 * n, 236, 2, 3, cyan)
    }
  }

  function emitter(x: number, y: number, t: number) {
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    for (let j = -9; j <= 9; j++) {
      const w = Math.min(9, 14 - Math.abs(j))
      rect(-w, j, w * 2 + 1, 1, ink)
      if (Math.abs(j) < 8) rect(2 - w, j, w * 2 - 3, 1, j < 0 ? '#ed3f53' : '#982d59')
      if (Math.abs(j) < 6) rect(4 - w, j, w * 2 - 7, 1, '#361d49')
    }
    rect(-3, -3, 7, 7, '#ff6c2a')
    rect(-2, -2, 5, 5, Math.floor(t / 5) % 3 ? white : amber)
    rect(-5, -7, 9, 1, '#ffc579')
    rect(-7, -4, 1, 5, '#ff9163')
    ctx.restore()
  }
  function arc(g: Gate, x: number, t: number) {
    const { dx, dy } = arcVector(g, t)
    const steps = Math.ceil(g.half * 2)
    for (let j = 0; j <= steps; j++) {
      const f = j / g.half - 1,
        u = x + dx * f,
        v = g.center + dy * f
      rect(u - 5, v - 5, 10, 10, '#f0245030')
      rect(u - 3, v - 3, 7, 7, '#bf164b')
      rect(u - 2, v - 2, 5, 5, '#ff4f24')
    }
    for (let j = 0; j <= steps; j++) {
      const f = j / g.half - 1,
        k = Math.round(Math.sin(j * 0.46 + Math.floor(t * 0.33)) * 1.9)
      const u = x + dx * f + (k * dy) / g.half,
        v = g.center + dy * f - (k * dx) / g.half
      rect(u - 1, v - 1, 3, 3, '#ffef6a')
      rect(u, v, 2, 2, white)
      if ((j + Math.floor(t * 0.48)) % 17 === 0) glint(u + k * 4, v - k * 4, white, 1)
    }
    emitter(x - dx, g.center - dy, t)
    emitter(x + dx, g.center + dy, t)
    if (g.kind === 'rotor') glint(x, g.center, white, 4)
  }
  function laser(g: Gate, dx: number, t: number) {
    if (dx > 151 || dx < LASER_OFF) return
    const y = g.center
    if (dx > LASER_ON) {
      for (let j = 0; j < width; j += 12) rect(j, y, 8, 2, Math.floor(t / 6) % 2 ? '#ef224a' : '#ff804e')
      for (let j = 0; j < 3; j++) rect(width - 38 + j * 7, y - 5, 3, 10, dx < 55 + j * 22 ? '#ee1747' : white)
    } else {
      rect(0, y - 10, width, 21, '#ff43694a')
      rect(0, y - 5, width, 11, '#de104d')
      rect(0, y - 3, width, 7, '#ff7031')
      rect(0, y - 1, width, 3, white)
      for (let j = 0; j < width; j += 27)
        glint(j + (Math.floor(t * 4) % 27), y + Math.round(5 * Math.sin(j + t)), white)
    }
    emitter(5, y, t)
    emitter(width - 7, y, t)
  }
  function warning(y: number, locked: boolean, t: number) {
    const col = locked ? '#ff214b' : '#ff8d25'
    for (let j = PILOT_X + 25; j < width - 20; j += 11) rect(j, y, 5, 1, col)
    rect(width - 29, y - 11, 26, 23, ink)
    rect(width - 27, y - 9, 22, 19, col)
    rect(width - 18, y - 7, 4, 8, white)
    rect(width - 18, y + 4, 4, 3, white)
    const w = locked ? 15 : 18 + Math.round(3 * Math.sin(t * 0.4))
    for (const dir of [-1, 1])
      for (const sign of [-1, 1]) {
        rect(PILOT_X + dir * w - (dir > 0 ? 6 : 0), y + sign * w, 8, 2, col)
        rect(PILOT_X + dir * w, y + sign * w - (sign > 0 ? 6 : 0), 2, 8, col)
      }
  }
  function gem(x: number, y: number, t: number) {
    const w = 5 + Math.round(Math.sin(t * 0.12))
    for (let i = 0; i < 10; i++) {
      const half = Math.round(((9 - i) * w) / 9)
      rect(x - half - 1, y - i, half * 2 + 3, 1, ink)
      rect(x - half - 1, y + i, half * 2 + 3, 1, ink)
      if (i > 7) continue
      rect(x - half, y - i, half * 2 + 1, 1, cyan)
      rect(x - half, y + i, half * 2 + 1, 1, '#0079ed')
      rect(x - half, y + i, half + 1, 1, '#29c6ff')
      rect(x, y - i, half + 1, 1, '#16b8ff')
      if (i < 6) rect(x - half + 1, y - i, 2, 1, white)
    }
    glint(x + 3, y - 5, white, Math.round(2 + Math.sin(t * 0.14)))
    glint(x - 6, y + 6, cyan, 1)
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
  function token(x: number, y: number, power: Power, t: number) {
    ctx.save()
    ctx.translate(x, y + Math.sin(t * 0.09))
    const shade = power === 'magnet' ? '#44f4ff' : power === 'rush' ? '#ff905b' : '#ffe146'
    for (let j = -12; j <= 12; j++) {
      const w = Math.min(12, 17 - Math.abs(j))
      rect(-w, j, 2 * w + 1, 1, ink)
      if (Math.abs(j) <= 10) rect(2 - w, j, 2 * w - 3, 1, shade)
      if (Math.abs(j) <= 8) rect(4 - w, j, 2 * w - 7, 1, '#2a2157')
    }
    const sprite =
      power === 'magnet'
        ? ['1100011', '1100011', '1100011', '1100011', '1100011', '0111110', '0011100']
        : power === 'double'
          ? ['0111100', '1100110', '0000110', '0001100', '0011000', '0110000', '1111110']
          : ['1101100', '0110110', '0011011', '0110110', '1101100']
    sprite.forEach((row, v) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] === '1') rect(i * 2 - 6, 2 * v - sprite.length, 2, 2, v < 2 ? white : shade)
    })
    glint(8, -9, white, 2 + Math.round(Math.sin(t * 0.1)))
    ctx.restore()
  }
  let lastFlame = ''
  let plume: Path2D[] = []
  function draw(s: Run, thrust: boolean, idle = 0, aftermath = 0, ride: Ride = RIDES[0], alpha = 1) {
    if (!width) resize()
    const f = s.tick && !s.ended ? Math.max(0, 1 - alpha) : 0
    const t = s.tick + idle + aftermath - f
    const x = idle ? width * 0.24 : PILOT_X
    const y = idle ? 137 + 4 * Math.sin(t * 0.065) : s.y - (s.vy * f) / 60
    const offset = idle ? 0 : s.scroll - (speed(s.tick) * f) / 60
    const riding = s.mounted
    scenery(offset, t)
    const color = ride.paint[3]
    if (!idle && s.power) {
      const tint = s.power === 'magnet' ? cyan : s.power === 'rush' ? '#ff7854' : amber
      for (let j = 0; j < 17; j++) {
        const px = width - ((t * 6.4 + j * 51) % width),
          py = (j * 47) % 229
        if (s.power === 'rush') rect(px, py, 18 + j, 1, tint + 'bb')
        else glint(px, py, tint, (j % 2) + 1)
      }
      ring(x, y, 30 + Math.round(Math.sin(t * 0.15) * 3), tint)
    }
    if (!idle && riding && s.model === 'blink') {
      const goal = blinkTarget(s.tick)
      for (let j = 0; j < 12; j++) rect(x + 42, y + ((goal - y) * j) / 12, 1, 2, color)
      ring(x + 42, goal, 9, s.tick - s.stroke < 19 ? '#5d597a' : color)
      glint(x + 42, goal, white, 3)
      const age = s.tick - s.stroke
      if (age < 15) {
        for (let j = 0; j < 40; j++)
          rect(x + Math.sin(j + t * 0.1) * age * 1.3, s.warpY + ((y - s.warpY) * j) / 40, 3, 2, j % 2 ? color : white)
        burst(x, s.warpY, age, color)
      }
    }
    const shock = s.tick - s.impact
    if (shock < 21) {
      for (const dir of [-1, 1])
        for (let j = 0; j < 21; j++) {
          const span = shock * 5 - j * 2
          rect(x + dir * span, 226 - (j % 6) * (21 - shock) * 0.21, 6, 3, j % 3 ? color : white)
        }
    }
    if (idle) {
      const x1 = width * 0.82
      const columns = Math.max(3, Math.floor((x1 - x - 86) / 19))
      for (let j = 0; j < columns; j++) {
        for (const h of [115, 131, 147]) coin(x + 52 + j * 19, h, Math.floor(t) + j * 4)
      }
      if (!riding) capsule(x1, 125, t, ride)
      else coin(x1, 125, t)
    } else {
      for (let i = s.first; i < s.pickups.length; i++) {
        const p = s.pickups[i]
        const px = p.x - offset
        if (px > width + 20) break
        if (p.taken) {
          const age = s.tick - p.taken + aftermath
          if (!p.power && !p.mount && age < 7) {
            const u = age / 7
            coin(px + (x - px) * u, p.y + (y - p.y) * u, Math.floor(t) + i * 4)
          } else if (age < 14) glint(x + 8, y - 12 - age, white, 3 - Math.floor(age / 5))
        } else if (p.power) token(px, p.y, p.power, t)
        else if (p.mount && !riding) capsule(px, p.y, t, ride)
        else coin(px, p.y, Math.floor(t) + Math.floor(p.x / 18) * 4)
      }
      for (let i = Math.max(0, s.next - 1); i < s.gates.length; i++) {
        const g = s.gates[i]
        const gx = g.x - offset
        if (gx > width + 45) break
        if (g.broken) continue
        const dx = gx - PILOT_X
        if (g.kind === 'rocket') {
          if (i === s.next && dx < 188 && g.lock >= 0) {
            const mx = PILOT_X + missileOffset(dx)
            if (dx > MISSILE_LOCK || mx > width) warning(g.lock, dx <= MISSILE_LOCK, t)
            else {
              if (dx > 30) warning(g.lock, true, t)
              rocket(mx, g.lock, Math.floor(t))
            }
          }
        } else if (g.kind === 'laser') laser(g, dx, t)
        else arc(g, gx, t)
        if (!g.picked && s.charge < CHARGE) gem(gx, g.y, t)
      }
    }
    const sinceBail = s.tick - s.bailed
    if (s.charge === CHARGE || sinceBail < 48)
      ring(x, y, (riding ? 32 : 23) + Math.round(Math.sin(t * 0.12)), sinceBail < 48 ? white : cyan)
    if (!idle && y > 157) {
      const w = (y - 152) * 0.25 * (riding ? 2.3 : 1)
      rect(x - w, 227, w * 2, 2, '#1a235b88')
    }
    const power = idle ? 0.83 : thrust ? 1 : 0.22
    const mech = riding && s.model === 'mech'
    const scale = (idle ? 1.54 : 1) * (mech ? 0.76 : riding ? 0.81 : 0.94)
    const angle = idle
      ? -0.07
      : s.crashed
        ? -0.4 + aftermath * 0.15
        : s.vy * (riding && ride.model === 'bike' ? 0.00088 : 0.0013)
    ctx.save()
    if (s.crashed) ctx.translate(x + aftermath * 1.6, Math.min(FLOOR, y - 2.6 * aftermath + 0.2 * aftermath ** 2))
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
      ctx.drawImage(mountFrame(ride, pose), -72, -44)
      ctx.restore()
      if (mech) ctx.translate(-2, -12 - size * 12)
      else ctx.translate(-size * 5, -size * (bike ? 26 : 23))
      ctx.rotate(bike ? 0.17 : ray ? -0.08 : 0)
    }
    ctx.scale(-scale, scale)
    ctx.translate(-18, -22)
    if (!riding && (idle || thrust || s.y < FLOOR)) {
      for (const port of jet.ports) {
        ctx.save()
        ctx.translate(port, 35)
        ctx.scale(-1, 1)
        trail(0, 0, t, power, jet.colors, thrust ? 0.38 : 0.21)
        ctx.restore()
      }
      const key = Math.floor(t / 3) + '-' + power
      if (lastFlame !== key) {
        plume = jetPaths(look.back, Math.floor(t / 3), power, 1.35, 1.7).map((d) => new Path2D(d))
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
    burst(x, y, s.tick - s.powered, white)
    burst(x, y, s.tick - s.revived, '#a9ff83')
    if (s.tick - s.stroke < 18 && riding && ride.model === 'gravity') burst(x, y, s.tick - s.stroke, color)
    if (s.tick - s.coinAt < 9) glint(x + 15, y - 14, amber, 3)
    burst(x, y, s.tick - s.pickup + aftermath, cyan)
    burst(x, y, s.tick - s.hit + aftermath, sinceBail < 30 ? amber : '#a391ff')
    burst(x, y, s.tick - s.boarded + aftermath, ride.paint[2])
    burst(x + 69, s.blastY, s.tick - s.blast + aftermath, amber)
    if (sinceBail < 24) {
      for (let j = 0; j < 12; j++) {
        const d = sinceBail * 2.4
        rect(
          x - d * 0.6 + Math.cos(3.47 * j) * d,
          y + Math.sin(j * 3.47) * d + d * d * 0.025,
          5,
          3,
          ride.paint[j % 4],
        )
      }
    }
    if (!idle && s.tick - s.landed < 14)
      for (let i = 0; i < 9; i++) {
        const age = s.tick - s.landed
        rect(x - 8 - age * (2 + i * 0.3), 224 - Math.sin(age * 0.21) * (i % 4) * 3, 6, 2, white)
      }
    if (s.crashed) burst(x, y, aftermath, '#ff7734')
  }
  return { draw, resize }
}
