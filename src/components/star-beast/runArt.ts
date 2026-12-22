import {
  CHARGE,
  HEIGHT,
  PILOT_X,
  arcVector,
  blinkTarget,
  BLINK_COOLDOWN,
  type Power,
  worldSpeed,
  streamHeight,
  bikeBurst,
  missileOffset,
  MISSILE_LOCK,
  LASER_WARN,
  LASER_ON,
  LASER_OFF,
  type Gate,
  type Run,
} from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import { pilotArt } from './pilotArt'
import { skyway } from './skyway'
import { mountFrame } from './mountArt'
import { RIDES, type Ride } from '@/lib/jetMounts'

const ink = '#1b193b'
const white = '#fffde1'
const cyan = '#41fffc'
const amber = '#ffcf43'

// World units use the same grid as the simulation. Two device pixels per
// unit preserve small details like the helmet shine when the pilot banks.
export function runArt(canvas: HTMLCanvasElement, look: BeastLook) {
  const ctx = canvas.getContext('2d')!
  const { pilot, rect, glint, ring, burst } = pilotArt(ctx, look)
  const sky = skyway(look.scene)
  let width = 0
  function resize() {
    width = Math.round((HEIGHT * canvas.clientWidth) / Math.max(1, canvas.clientHeight))
    const dpr = Math.min(
      4,
      Math.max(2, Math.round((canvas.clientHeight * (window.devicePixelRatio || 1)) / HEIGHT)),
    )
    canvas.width = width * dpr
    canvas.height = HEIGHT * dpr
    ctx.scale(dpr, dpr)
    ctx.imageSmoothingEnabled = false
  }
  function ember(x: number, y: number, t: number) {
    const sway = Math.round(Math.sin(t * 0.22))
    rect(x - 3, y - 4, 7, 10, '#973335')
    rect(x - 5, y - 2, 11, 6, '#973335')
    rect(x - 4, y - 4, 2, 4, '#973335')
    rect(x - 1 + sway, y - 7, 3, 6, '#973335')
    rect(x - 4, y - 1, 9, 4, '#ff881a')
    rect(x - 2, y - 3, 6, 8, '#ffb41e')
    rect(x + sway, y - 6, 1, 4, '#ffe24b')
    rect(x - 3, y - 3, 1, 4, '#ffe857')
    rect(x - 1, y - 2, 3, 6, '#fff38c')
    rect(x - 2, y + 1, 5, 3, '#fff38c')
    rect(x, y, 1, 4, white)
    if (t % 47 < 8) glint(x + 3, y - 4, white, 1)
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
    if (dx > LASER_WARN || dx < LASER_OFF) return
    const y = g.center
    if (dx > LASER_ON) {
      const fraction = 1 - (dx - LASER_ON) / (LASER_WARN - LASER_ON)
      const hot = fraction > 0.69
      const color = hot ? '#ff3b46' : '#ffb441'
      // The band matches the full damage lane. Its edges fill inwards as the
      // emitters charge. A hollow dashed core is always safe.
      rect(0, y - 16, width, 32, hot ? '#64072888' : '#35112e75')
      for (const side of [-1, 1]) {
        const edge = y + side * 15
        rect(0, edge - 1, width, 3, '#3e1236')
        rect(0, edge, width, 1, color)
        const fill = Math.floor((width * fraction) / 2)
        rect(0, edge - 1, fill, 3, color)
        rect(width - fill, edge - 1, fill, 3, color)
      }
      for (let j = -20; j < width; j += 20) {
        const px = j + (Math.floor(t / 2) % 20)
        rect(px - 1, y - 2, 14, 5, '#591032')
        rect(px, y - 1, 12, 3, color)
      }
      for (const cx of [28, width - 28]) {
        rect(cx - 10, y - 12, 21, 25, ink)
        rect(cx - 8, y - 10, 17, 21, color)
        rect(cx - 2, y - 8, 5, 10, ink)
        rect(cx - 2, y + 4, 5, 4, ink)
      }
    } else {
      rect(0, y - 16, width, 32, '#6b062ccc')
      rect(0, y - 13, width, 27, '#fd174c')
      rect(0, y - 9, width, 19, '#ff6329')
      rect(0, y - 6, width, 13, '#ffcb38')
      rect(0, y - 4, width, 9, white)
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
  const effects: Record<Power, string> = {
    magnet: cyan,
    rush: '#ff905b',
    double: amber,
    shield: '#54ffc2',
    slow: '#d6a4ff',
    stream: '#ff97cb',
  }
  function token(x: number, y: number, power: Power, t: number) {
    ctx.save()
    ctx.translate(x, y + Math.sin(t * 0.09))
    const shade = effects[power]
    for (let j = -12; j <= 12; j++) {
      const w = Math.min(12, 17 - Math.abs(j))
      rect(-w, j, 2 * w + 1, 1, ink)
      if (Math.abs(j) <= 10) rect(2 - w, j, 2 * w - 3, 1, shade)
      if (Math.abs(j) <= 8) rect(4 - w, j, 2 * w - 7, 1, '#2a2157')
    }
    const sprite =
      power === 'shield'
        ? ['0011100', '1111111', '1100011', '1100011', '0100010', '0010100', '0001000']
        : power === 'slow'
          ? ['1111111', '0100010', '0010100', '0001000', '0011100', '0111110', '1111111']
          : power === 'stream'
            ? ['0001000', '0011100', '0011100', '1111111', '0011100', '0011100', '0001000']
            : power === 'magnet'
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
  function draw(s: Run, thrust: boolean, idle = 0, aftermath = 0, ride: Ride = RIDES[0], alpha = 1) {
    if (!width) resize()
    const f = s.tick && !s.ended ? Math.max(0, 1 - alpha) : 0
    const t = s.tick + idle + aftermath - f
    const x = idle ? width * 0.24 : PILOT_X
    const y = idle ? 137 + 4 * Math.sin(t * 0.065) : s.y - (s.vy * f) / 60
    const offset = idle ? 0 : s.scroll - (worldSpeed(s) * f) / 60
    const riding = s.mounted
    scenery(offset, t)
    const color = ride.paint[3]
    if (!idle && s.power) {
      const tint = effects[s.power]
      if (s.power === 'stream') {
        const age = t - s.powered
        for (let at = 12 * Math.ceil(age / 12); at < Math.min(204, age + 120); at += 12) {
          const px = x + ((at - age) * worldSpeed(s)) / 60
          const py = streamHeight(s, at)
          glint(px, py, ink, 6)
          glint(px, py, tint, 5)
          glint(px, py, white, 2)
        }
      } else if (s.power === 'slow') {
        rect(0, 0, width, 229, '#6729c429')
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6
          rect(x + 37 * Math.cos(a), y + 37 * Math.sin(a), 2, 2, white)
        }
      }
      for (let j = 0; j < 17; j++) {
        const px = width - ((t * 6.4 + j * 51) % width),
          py = (j * 47) % 229
        if (s.power === 'rush') rect(px, py, 18 + j, 1, tint + 'bb')
        else glint(px, py, tint, (j % 2) + 1)
      }
      ring(x, y, 30 + Math.round(Math.sin(t * 0.15) * 3), tint)
    }
    if (!idle && bikeBurst(s)) {
      for (let j = 0; j < 12; j++) {
        const a = (j - 5.5) * 0.21
        rect(x + 35 * Math.cos(a), y + 29 * Math.sin(a), 6, 4, j % 2 ? amber : white)
        rect(x - 45 - ((j * 19 + t * 7) % 70), y + 3 * j - 20, 28, 2, j % 2 ? color : white)
      }
    }
    if (!idle && riding && s.model === 'blink') {
      const goal = blinkTarget(s.tick)
      for (let j = 0; j < 12; j++) rect(x + 42, y + ((goal - y) * j) / 12, 1, 2, color)
      const age = s.tick - s.stroke
      ring(x + 42, goal, 9, age < BLINK_COOLDOWN ? '#5d597a' : color)
      if (age < BLINK_COOLDOWN) {
        rect(x + 32, goal + 13, 20, 3, ink)
        rect(x + 32, goal + 13, Math.round((20 * age) / BLINK_COOLDOWN), 2, color)
      } else glint(x + 42, goal, white, 3)
      if (age < 15) {
        for (let j = 0; j < 40; j++)
          rect(
            x + Math.sin(j + t * 0.1) * age * 1.3,
            s.warpY + ((y - s.warpY) * j) / 40,
            3,
            2,
            j % 2 ? color : white,
          )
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
        for (const h of [115, 131, 147]) ember(x + 52 + j * 19, h, Math.floor(t) + j * 4)
      }
      if (!riding) capsule(x1, 125, t, ride)
      else ember(x1, 125, t)
    } else {
      for (let i = s.first; i < s.pickups.length; i++) {
        const p = s.pickups[i]
        const px = p.x - offset
        if (px > width + 20) break
        if (p.taken) {
          const age = s.tick - p.taken + aftermath
          if (!p.power && !p.mount && age < 7) {
            const u = age / 7
            ember(px + (x - px) * u, p.y + (y - p.y) * u, Math.floor(t) + i * 4)
          } else if (age < 14) glint(x + 8, y - 12 - age, white, 3 - Math.floor(age / 5))
        } else if (p.power === 'shield' && (s.shieldUsed || s.charge === CHARGE)) glint(px, p.y, amber, 6)
        else if (p.power) token(px, p.y, p.power, t)
        else if (p.mount && !riding) capsule(px, p.y, t, ride)
        else ember(px, p.y, Math.floor(t) + Math.floor(p.x / 18) * 4)
      }
      for (let i = Math.max(0, s.next - 1); i < s.gates.length; i++) {
        const g = s.gates[i]
        const gx = g.x - offset
        if (gx > Math.max(width + 45, PILOT_X + LASER_WARN)) break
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
        } else if (g.kind === 'laser') laser(g, g.x - s.scroll - PILOT_X, t)
        else arc(g, gx, t)
        if (!g.picked && !s.shieldUsed && s.charge < CHARGE) gem(gx, g.y, t)
      }
    }
    const sinceBail = s.tick - s.bailed
    if (s.charge === CHARGE || sinceBail < 36)
      ring(x, y, (riding ? 32 : 23) + Math.round(Math.sin(t * 0.12)), sinceBail < 36 ? white : cyan)
    if (!idle && y > 157) {
      const w = (y - 152) * 0.25 * (riding ? 2.3 : 1)
      rect(x - w, 227, w * 2, 2, '#1a235b88')
    }
    pilot(s, ride, x, y, t, offset, thrust, idle, aftermath)
    burst(x, y, s.tick - s.powered, white)
    burst(x, y, s.tick - s.nearBonus, '#a9ff83')
    if (s.tick - s.stroke < 18 && riding && ride.model === 'gravity') burst(x, y, s.tick - s.stroke, color)
    if (s.tick - s.coinAt < 9) glint(x + 15, y - 14, amber, 3)
    burst(x, y, s.tick - s.pickup + aftermath, cyan)
    burst(x, y, s.tick - s.hit + aftermath, sinceBail < 30 ? amber : '#a391ff')
    burst(x, y, s.tick - s.boarded + aftermath, ride.paint[2])
    const elapsed = s.tick - s.blast + aftermath
    if (elapsed < 21) {
      const bx = s.blastX - elapsed * 1.1
      burst(bx, s.blastY, elapsed, amber)
      ring(bx, s.blastY, 6 + elapsed * 1.45, elapsed < 6 ? white : amber)
      for (let j = 0; j < 10; j++) {
        const angle = (j * Math.PI) / 5
        rect(
          bx + Math.cos(angle) * elapsed * 1.7,
          s.blastY + Math.sin(angle) * elapsed * 2 + elapsed * 0.4,
          5,
          3,
          j % 2 ? white : '#ff755e',
        )
      }
    }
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
    if (s.crashed) burst(x, y, aftermath, '#ff7734')
  }
  return { draw, resize }
}
