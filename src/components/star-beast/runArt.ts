import { rule } from '@/lib/miniBalance'
import { courseSprites } from './courseSprites'
import { browserCanvas } from './canvas'
import {
  SUITS,
  RANKS,
  canMount,
  gateCard,
  guarding,
  rushing,
  HEIGHT,
  PILOT_X,
  arcVector,
  blinkTarget,
  type Power,
  worldSpeed,
  streamHeight,
  bikeBurst,
  missileOffset,
  type Gate,
  type Run,
} from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import { runEffects } from './runEffects'
import { lootArt } from './lootArt'
import { pilotArt } from './pilotArt'
import { skyway } from './skyway'
import { RIDES, type Ride } from '@/lib/jetMounts'

declare const RUNES_ONLY: boolean
const ink = '#1b193b'
const white = '#fffde1'
const cyan = '#41fffc'
const amber = '#ffcf43'

// World units use the same grid as the simulation. Two device pixels per
// unit preserve small details like the helmet shine when the pilot banks.
export function runArt(
  target: HTMLCanvasElement | { ctx: CanvasRenderingContext2D; worldWidth: number },
  look: BeastLook,
  options: {
    createCanvas?: typeof browserCanvas
    plume?: Parameters<typeof pilotArt>[3]
    sky?: ReturnType<typeof skyway>
    card?: (x: number, y: number, id: number | null, t: number) => void
    bonus?: (x: number, y: number, t: number) => void
  } = {},
) {
  const { createCanvas = browserCanvas } = options
  const ctx = 'worldWidth' in target ? target.ctx : target.getContext('2d')!
  const sprites = courseSprites(ctx, createCanvas)
  const brushes = pilotArt(ctx, look, createCanvas, options.plume)
  const { pilot, rect, glint, ring, burst } = brushes
  const defaults = typeof RUNES_ONLY !== 'undefined' && RUNES_ONLY ? undefined : webPickups(ctx, brushes)
  const card = options.card ?? defaults!.playingCard
  const bonus = options.bonus ?? defaults!.slotMachine
  const special = runEffects(ctx, brushes)
  const loot = lootArt(ctx, createCanvas)
  const sky = options.sky ?? skyway(look.scene, createCanvas)
  // Hosted games share the screen with their HUD. Only the standalone web
  // canvas needs its own backing store and pixel ratio.
  let width = 'worldWidth' in target ? target.worldWidth : 0
  function resize(viewWidth?: number, viewHeight?: number, pixelRatio?: number) {
    if ('worldWidth' in target) return
    const canvas = target
    const w = viewWidth ?? canvas.clientWidth,
      h = viewHeight ?? canvas.clientHeight,
      ratio = pixelRatio ?? (window.devicePixelRatio || 1)
    width = Math.round((HEIGHT * w) / Math.max(1, h))
    const dpr = Math.min(4, Math.max(2, Math.round((h * ratio) / HEIGHT)))
    canvas.width = width * dpr
    canvas.height = HEIGHT * dpr
    ctx.scale(dpr, dpr)
    ctx.imageSmoothingEnabled = false
  }
  function coin(x: number, y: number, t: number) {
    const spin = Math.abs(Math.cos(t * 0.095))
    const w = Math.round(1 + spin * 4)
    sprites.coin(x, y, w)
    if (t % 43 < 7) glint(x + w - 1, y - 4, white, 2)
  }
  const mark = ['01110', '11011', '00011', '00110', '00100', '00000', '00100']
  function die(x: number, y: number, t: number) {
    ctx.save()
    ctx.translate(x, y + Math.sin(t * 0.13) * 3)
    ctx.rotate(0.11 * Math.sin(t * 0.115))
    // Roll a pip-covered side past the front face.
    const side = Math.round(8 * Math.cos(t * 0.072))
    ctx.translate(-side / 2, 0)
    for (let j = 7; j >= 0; j--) {
      const sx = Math.round((side * j) / 7)
      rect(-15 + sx, -12 - j, 30, 28, ink)
      if (j < 6) {
        rect(-14 + sx, -12 - j, 28, 26, '#aefaff')
        rect(-14 + sx, -10 - j, 28, 24, '#5a2caa')
      }
    }
    for (const dx of [-6, 5]) rect(dx + side * 0.5, -16, 4, 2, '#432784')
    if (Math.abs(side) > 5)
      for (let k = 0; k < 3; k++)
        rect(Math.sign(side) * (14 + Math.abs(side) * 0.5) - 1, k * 6 - 8, 2, 3, white)
    rect(-15, -12, 30, 29, ink)
    rect(-13, -10, 26, 25, '#5a28b6')
    rect(-12, -10, 24, 22, '#9847ff')
    rect(-12, -10, 24, 2, white)
    rect(-12, -8, 2, 17, cyan)
    rect(10, -8, 2, 17, '#cf83ff')
    for (const u of [-9, 8]) for (const v of [-7, 9]) rect(u, v, 2, 2, white)
    mark.forEach((row, j) => {
      for (let i = 0; i < row.length; i++)
        if (row[i] === '1') {
          rect(i * 3 - 7, j * 3 - 7, 3, 4, ink)
          rect(i * 3 - 7, j * 3 - 8, 3, 3, j < 4 ? white : amber)
        }
    })
    for (let i = 0; i < 4; i++) {
      const a = t * 0.07 + Math.PI * 0.5 * i
      glint(Math.cos(a) * 22, Math.sin(a) * 22, i % 2 ? white : cyan, i % 2 ? 2 : 3)
    }
    ctx.restore()
  }
  function summon(x: number, y: number, age: number, ride: Ride) {
    if (age < 0 || age > 34) return
    const u = age / 34
    ctx.save()
    ctx.globalAlpha = 1 - u * u
    // A pillar of light where the mount steps out of the die.
    const pillar = Math.max(0, 1 - age / 20)
    if (pillar > 0) {
      rect(x - 10 * pillar, 0, 20 * pillar, 229, ride.paint[3] + '55')
      rect(x - 4 * pillar, 0, 8 * pillar, 229, '#ffffff88')
    }
    // Two magic circles turning against each other, runes on the outer one.
    const r1 = 16 + Math.sqrt(u) * 40,
      r2 = 10 + Math.sqrt(u) * 28
    for (let i = 0; i < 40; i++) {
      const a = (i * Math.PI) / 20 + u * 2.4
      rect(x + Math.cos(a) * r1 - 1, y + Math.sin(a) * r1 * 0.5 - 1, 2, 2, i % 5 ? ride.paint[3] : white)
    }
    for (let i = 0; i < 28; i++) {
      if (i % 4 === 3) continue
      const a = (i * Math.PI) / 14 - u * 3.2
      rect(x + Math.cos(a) * r2 - 1, y + Math.sin(a) * r2 * 0.5 - 1, 2, 2, i % 2 ? ride.paint[2] : white)
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + u * 2.4
      glint(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * 0.5, i % 2 ? white : ride.paint[3], 3)
    }
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4 + u * 1.6
      const radius = 16 + Math.sqrt(u) * (30 + 13 * (i % 3))
      const cx = x + Math.cos(a) * radius
      const cy = y + Math.sin(a) * radius * 0.82 - u * 10
      const tone = i % 2 ? ride.paint[2] : ride.paint[3]
      if (i % 3 === 0) glint(cx, cy, tone, 3)
      else rect(cx, cy, 2, 5, tone)
    }
    if (age < 12) {
      ctx.translate(x, y)
      ctx.rotate(u * Math.PI * 2)
      ctx.scale(1 - age / 12, 1 - age / 12)
      die(0, 0, age)
    }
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
    sprites.rail(offset, width)
  }

  const emitter = sprites.emitter
  function arc(g: Gate, x: number, t: number) {
    const { dx, dy } = arcVector(g, t)
    sprites.arc(x, g.center, dx, dy, g.half, t)
    const phase = Math.floor(t * 0.48) % 17
    for (let j = (17 - phase) % 17; j <= g.half * 2; j += 17) {
      const f = j / g.half - 1
      const k = Math.round(Math.sin(j * 0.46 + Math.floor(t * 0.33)) * 1.9)
      glint(x + dx * f + k * 4, g.center + dy * f - k * 4, white, 1)
    }
    emitter(x - dx, g.center - dy, t)
    emitter(x + dx, g.center + dy, t)
    if (g.kind === 'rotor') glint(x, g.center, white, 4)
  }
  function laser(g: Gate, dx: number, t: number) {
    if (dx > rule('laserWarn') || dx < -rule('laserOff')) return
    const y = g.center
    if (dx > rule('laserOn')) {
      const fraction = 1 - (dx - rule('laserOn')) / (rule('laserWarn') - rule('laserOn'))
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
  function shieldIcon(x: number, y: number, t: number) {
    ctx.save()
    ctx.translate(x, y + Math.sin(t * 0.12) * 2)
    for (let j = -14; j <= 14; j++) {
      const half = Math.round(j < -10 ? 5 + (j + 14) * 2 : j < 3 ? 13 : (14 - j) * 1.15)
      rect(-half, j, half * 2 + 1, 1, ink)
      if (j > -13 && half > 1) rect(2 - half, j, half * 2 - 3, 1, '#64fff0')
      if (j > -10 && half > 4) rect(4 - half, j, half * 2 - 7, 1, j < 0 ? '#047d9d' : '#115b96')
    }
    rect(-2, -8, 4, 13, white)
    rect(-6, -4, 12, 4, white)
    glint(10, -10, white, 3)
    ctx.restore()
  }
  const effects: Record<Power, string> = {
    magnet: cyan,
    rush: '#ff905b',
    double: amber,
    shield: '#54ffc2',
    slow: '#d6a4ff',
    stream: '#ff97cb',
    slot: amber,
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
      power === 'slow'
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
    const riding = s.mounted && !s.crashed
    scenery(offset, t)
    if (!idle) loot.portal(s, t, width, offset)
    const color = ride.paint[3]
    if (!idle && !s.crashed) special(s, x, y, t, width)
    if (!idle && !s.crashed && rushing(s)) {
      for (let i = 0; i < 25; i++) {
        const u = (t * 9 + i * 89) % (width + 76)
        rect(width - u, (i * 53) % 226, 17 + i * 2, i % 4 === 0 ? 2 : 1, i % 2 ? '#fff8baac' : '#ff95c3aa')
      }
      for (let j = -3; j <= 3; j++) {
        const d = Math.abs(j)
        rect(
          x - 90,
          y + j * 6 + Math.sin(t * 0.5 + j) * 2,
          86 - d * 9,
          4,
          d === 0 ? white : d === 1 ? amber : '#ff662299',
        )
      }
      ring(x, y, riding ? 42 : 30, amber)
      ring(x, y, (riding ? 46 : 34) + Math.sin(t * 0.3) * 2, white)
      // A bow shock of chevrons ahead of the nose.
      for (let k = 0; k < 3; k++) {
        const cx = x + (riding ? 58 : 34) + k * 7 - ((t * 2) % 7)
        for (let j = 0; j < 9; j++) {
          const d = j * 3
          const tone = k === 0 ? white : k === 1 ? amber : '#ff6622'
          rect(cx - d * 0.55, y - d, 3, 2, tone)
          rect(cx - d * 0.55, y + d, 3, 2, tone)
        }
      }
    }
    if (!idle && s.power && !s.crashed) {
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
        // A clock face: twelve ticks, two hands crawling round, and ripples
        // of slowed time spreading out.
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6
          rect(x + 37 * Math.cos(a) - 1, y + 37 * Math.sin(a) - 1, i % 3 ? 2 : 4, i % 3 ? 2 : 4, white)
        }
        for (const [len, speed, tone] of [
          [30, 0.02, white],
          [20, 0.0017, tint],
        ] as [number, number, string][]) {
          const a = t * speed - Math.PI / 2
          for (let d = 4; d < len; d += 2) rect(x + Math.cos(a) * d - 1, y + Math.sin(a) * d - 1, 2, 2, tone)
        }
        const ripple = (t - s.powered) % 40
        ring(x, y, 40 + ripple * 2.2, ripple < 20 ? tint : '#d6a4ff66')
      } else if (s.power === 'magnet') {
        // Field lines curving into the pilot from ahead, flowing inward.
        for (let k = 0; k < 4; k++) {
          const bend = (k - 1.5) * 34
          for (let j = 0; j < 12; j++) {
            const u = (j / 12 + t * 0.03) % 1
            const px = x + 18 + (1 - u) * 130,
              py = y + bend * (1 - u) * Math.sin(Math.PI * (1 - u) * 0.9)
            rect(px, py, u > 0.7 ? 3 : 2, 2, j % 3 ? tint : white)
          }
        }
      } else if (s.power === 'double') {
        // Gold coins circling the pilot, flashing in turn.
        for (let k = 0; k < 4; k++) {
          const a = t * 0.08 + (k * Math.PI) / 2
          const px = x + Math.cos(a) * 34,
            py = y + Math.sin(a) * 22
          const w = 2 + Math.round(Math.abs(Math.cos(t * 0.12 + k)) * 3)
          rect(px - w, py - 4, w * 2, 8, ink)
          rect(px - w + 1, py - 3, w * 2 - 2, 6, amber)
          rect(px - w + 1, py - 3, Math.max(1, w - 1), 2, white)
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
    if (!idle && riding && bikeBurst(s)) {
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
      ring(x + 42, goal, 9, s.stroke >= 0 && age < rule('blinkCooldown') ? '#5d597a' : color)
      if (s.stroke >= 0 && age < rule('blinkCooldown')) {
        rect(x + 32, goal + 13, 20, 3, ink)
        rect(x + 32, goal + 13, Math.round((20 * age) / rule('blinkCooldown')), 2, color)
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
    const shock = s.tick - s.impact + aftermath
    if (shock < 21) {
      for (const dir of [-1, 1])
        for (let j = 0; j < 21; j++) {
          const span = shock * 5 - j * 2
          rect(x + dir * span, 226 - (j % 6) * (21 - shock) * 0.21, 6, 3, j % 3 ? color : white)
        }
    }
    let popped: ReturnType<typeof loot.draw>
    if (idle) {
      const x1 = width * 0.82
      const columns = Math.max(3, Math.floor((x1 - x - 86) / 19))
      for (let j = 0; j < columns; j++) {
        for (const h of [115, 131, 147]) coin(x + 52 + j * 19, h, Math.floor(t) + j * 4)
      }
      if (!riding) die(x1, 125, t)
      else coin(x1, 125, t)
    } else {
      for (let i = s.first; i < s.pickups.length; i++) {
        const p = s.pickups[i]
        const px = p.x - offset
        if (px > width + 20) break
        if (p.taken) {
          const age = Math.max(0, t - p.taken)
          if (!p.power && !p.mount && age < 16) {
            const u = Math.min(1, age / 8)
            const tx = px + (x - px) * u
            const ty = p.y + (y - p.y) * u - Math.sin(Math.PI * u) * 8
            if (u < 1) {
              rect(tx - 3, ty - 2, 9, 4, amber)
              glint(tx, ty, white, 4)
            }
            for (let j = 0; j < 3; j++) {
              const a = i * 2.4 + j * 2.1
              const d = age * 1.75
              const size = age < 9 ? 3 : 1
              rect(tx + d * Math.cos(a), ty + d * Math.sin(a), size, size, j % 2 ? amber : white)
            }
          } else if (age < 14) glint(x + 8, y - 12 - age, white, 3 - Math.floor(age / 5))
        } else if (p.power === 'shield') {
          if (s.shield) glint(px, p.y, amber, 6)
          else shieldIcon(px, p.y, t)
        } else if (p.power === 'slot') bonus(px, p.y, t)
        else if (p.power) token(px, p.y, p.power, t)
        else if (p.mount && canMount(s, p.x)) die(px, p.y, t)
        else coin(px, p.y, Math.floor(t) + Math.floor(p.x / 18) * 4)
      }
      popped = loot.draw(s, t, width, offset, y)
      for (let i = Math.max(0, s.next - 1); i < s.gates.length; i++) {
        const g = s.gates[i]
        const gx = g.x - offset
        if (gx > Math.max(width + 45, PILOT_X + rule('laserWarn'))) break
        if (g.broken && (g.picked || gx < PILOT_X - 19)) continue
        const dx = gx - PILOT_X
        if (!g.broken) {
          if (g.kind === 'rocket') {
            if (i === s.next && dx < 188 && g.lock >= 0) {
              const mx = PILOT_X + missileOffset(dx)
              if (dx > rule('lock') || mx > width) warning(g.lock, dx <= rule('lock'), t)
              else {
                if (dx > 30) warning(g.lock, true, t)
                rocket(mx, g.lock, Math.floor(t))
              }
            }
          } else if (g.kind === 'laser') laser(g, g.x - s.scroll - PILOT_X, t)
          else arc(g, gx, t)
        }
        if (!g.picked) {
          if ((typeof RUNES_ONLY !== 'undefined' && RUNES_ONLY) || s.precision) {
            card(gx, g.y, null, t)
          } else {
            // The previous pickup can still change the next web card.
            const prev = s.gates[i - 1]
            const faceUp =
              i <= s.next || (i === s.next + 1 && (prev.picked || prev.x - s.scroll - PILOT_X < -19))
            card(gx, g.y, faceUp ? gateCard(g, s.hand) : null, t)
          }
        }
      }
    }
    if (s.slotAt > 0 && t - s.slotAt < 32) {
      const age = Math.max(0, t - s.slotAt)
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6
        const distance = 15 + age * 1.55
        glint(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance - age * 0.4,
          i % 2 ? amber : '#ff66a1',
          4 - Math.floor(age / 8),
        )
      }
    }
    const sinceBail = s.tick - s.bailed + aftermath
    if (!s.crashed && guarding(s)) ring(x, y, 41 + Math.sin(t * 0.23) * 3, white)
    if (!s.crashed && (s.shield || sinceBail < 36)) {
      const radius = (riding ? 32 : 23) + Math.round(Math.sin(t * 0.12))
      ring(x, y, radius, sinceBail < 36 ? white : cyan)
      // A bubble shine on the upper left and a glint running round it.
      for (let j = 0; j < 7; j++) {
        const a = Math.PI * 1.08 + j * 0.13
        rect(x + Math.cos(a) * (radius - 5), y + Math.sin(a) * (radius - 5), 2, 2, white)
      }
      const a = t * 0.07
      glint(x + Math.cos(a) * radius, y + Math.sin(a) * radius, white, 3)
    }
    if (!idle && y > 157) {
      const w = (y - 152) * 0.25 * (riding ? 2.3 : 1)
      rect(x - w, 227, w * 2, 2, '#1a235b88')
    }
    if (!idle && riding) summon(x, y, t - s.boarded, ride)
    pilot(s, ride, x, y, t, offset, thrust, idle, aftermath)
    if (popped) loot.droplets(popped, t, offset)
    burst(x, y, s.tick - s.powered + aftermath, white)
    burst(x, y, s.tick - s.nearBonus + aftermath, '#a9ff83')
    if (s.tick - s.stroke < 18 && riding && ride.model === 'gravity') burst(x, y, s.tick - s.stroke, color)
    const collected = Math.max(0, t - s.coinAt)
    if (!s.crashed && collected < 16 && s.streak) {
      glint(x + 15, y - 14, amber, Math.max(1, 5 - Math.floor(collected * 0.32)))
      if (s.streak >= 3) {
        ctx.save()
        ctx.translate(x - 26, Math.max(14, y - (riding ? 38 : 24) - collected * 0.45))
        ctx.rotate(-0.14)
        ctx.scale(1 + Math.exp(-collected * 0.3) * 0.24, 1 + Math.exp(-collected * 0.3) * 0.24)
        ctx.font = '900 12px monospace'
        ctx.textAlign = 'center'
        ctx.strokeStyle = ink
        ctx.lineWidth = 3
        const label = '×' + s.streak
        ctx.strokeText(label, 0, 0)
        ctx.fillStyle = collected < 3 ? white : amber
        ctx.fillText(label, 0, 0)
        ctx.restore()
      }
    }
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

function webPickups(ctx: CanvasRenderingContext2D, { rect, glint }: ReturnType<typeof pilotArt>) {
  function playingCard(x: number, y: number, id: number | null, t: number) {
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y + Math.sin(t * 0.09)))
    ctx.rotate(0.08 * Math.sin(t * 0.06))
    rect(-9, -12, 18, 25, ink)
    rect(-10, -10, 20, 21, ink)
    rect(-8, -10, 16, 21, '#cca497')
    rect(-8, -10, 16, 19, '#fff9e8')
    if (id === null) {
      rect(-7, -9, 14, 17, '#6453cd')
      for (let j = -6; j <= 6; j += 4) {
        for (let k = -4; k <= 4; k += 4) rect(k - 1, j - 1, 2, 2, '#c4c6ff')
      }
      ctx.restore()
      return
    }
    const suit = Math.floor(id / 13)
    ctx.fillStyle = suit % 2 ? '#df1742' : ink
    ctx.textAlign = 'center'
    ctx.font = 'bold 10px sans-serif'
    ctx.fillText(RANKS[id % 13], 0, -1)
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText(SUITS[suit], 0, 8)
    if (t % 36 < 6) glint(7, -9, amber, 2)
    ctx.restore()
  }

  function slotMachine(x: number, y: number, t: number) {
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y + Math.sin(t * 0.1) * 2))
    const flash = Math.floor(t / 7)
    rect(-13, -11, 26, 24, ink)
    rect(-10, -14, 20, 4, ink)
    rect(-8, -12, 16, 4, '#ed3759')
    rect(-11, -9, 22, 20, '#9f214d')
    rect(-11, -9, 22, 15, amber)
    rect(-10, -7, 20, 12, ink)
    // Three ivory reels, individually lit red sevens and a chrome lever.
    for (let i = 0; i < 3; i++) {
      const left = -9 + i * 6
      rect(left, -6, 5, 10, white)
      rect(left, 2, 5, 2, '#f1c8ad')
      const red = flash % 3 === i ? '#ff6028' : '#cf1643'
      rect(left + 1, -4, 3, 1, red)
      rect(left + 3, -3, 1, 2, red)
      rect(left + 2, -1, 1, 2, red)
      rect(left + 1, 1, 1, 1, red)
    }
    rect(-7, 7, 14, 2, ink)
    rect(-5, 7, 10, 1, amber)
    rect(13, -4, 4, 11, ink)
    rect(14, -3, 1, 8, '#adbdff')
    rect(12, -8, 7, 6, ink)
    rect(13, -7, 5, 4, '#ff325c')
    rect(14, -7, 2, 1, white)
    for (let i = 0; i < 5; i++) rect(-7 + 3 * i, -12, 2, 2, (flash + i) % 2 ? amber : white)
    glint(-12, -10, white, 2 + (flash % 3))
    glint(10, 10, amber, 3)
    ctx.restore()
  }
  return { playingCard, slotMachine }
}
