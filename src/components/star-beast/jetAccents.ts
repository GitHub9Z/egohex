import type { Jet } from './jets'
import { ENGINES, type JetSpan } from './jetEngines'

// Offsets in a stamp are in square pixels, independent of plume stretch.
export type JetStamp = (
  x: number,
  y: number,
  dx: number,
  dy: number,
  w: number,
  h: number,
  ink: number,
) => void
const rim = 5,
  lit = 6,
  accent = 7,
  white = 8
const tau = Math.PI * 2
const { sin, cos, abs } = Math
const glyphs = {
  cross: ['..22..', '..23..', '223333', '233332', '..32..', '..22..'],
  smile: ['.22222.', '23...32', '2.3.3.2', '2.....2', '2.3.3.2', '2..3..2', '.22222.'],
  snow: ['...3...', '23.3.32', '.23232.', '..343..', '.23232.', '23.3.32', '...3...'],
  bloom: ['..22...', '..24.22', '22.2.32', '233432.', '..32.22', '.23..32', '.22....'],
  hex: ['..222..', '.2...2.', '2..3..2', '2.343.2', '2..3..2', '.2...2.', '..222..'],
  moon: ['..333..', '.33....', '33.....', '34.....', '33....3', '.33333.', '..333..'],
  slice: ['...4...', '..222..', '.24222.', '2222422', '3333333', '.11111.'],
  feather: ['....33', '...344', '..234.', '.23422', '2342..', '342...', '3.....'],
  lotus: ['....3....', '...232...', '22.242.22', '232232232', '.2223222.', '..33333..'],
  heart: ['.22.22.', '2422222', '2222222', '.22222.', '..232..', '...2...'],
  skull: ['.33333.', '3343333', '3113113', '3113113', '.33133.', '..3.3..'],
  mail: ['333333333', '243111342', '224313422', '222343222', '224222422', '333333333'],
  note: ['..3333', '..3..3', '..3..3', '..3.33', '.33.33', '333...', '33....'],
  moth: ['33...33', '243.342', '2233322', '.23232.', '..232..', '.22322.', '.3...3.'],
  crown: ['3...3...3', '33.343.33', '233333332', '.2233322.', '.3334333.'],
  cap: ['..222..', '.24222.', '2222242', '2422222', '.33333.', '..343..', '..333..'],
  egg: ['..22..', '.2422.', '242222', '223232', '233332', '.2332.'],
  eye: ['...333...', '.3322233.', '332141233', '.3322233.', '...333...'],
  carrot: ['..3.3..', '...3.3.', '.22222.', '.24222.', '..222..', '..24...', '..2....'],
} as const
type Glyph = keyof typeof glyphs

export function jetAccents(skin: Jet, tick: number, span: JetSpan, stamp: JetStamp) {
  const { beat } = ENGINES[skin]
  const phase = (tick * tau) / beat
  const sway = phase * 0.36
  const flow = (i: number, count: number, speed = 1) => ((tick * speed) / (beat + 25) + i / count) % 1
  function glyph(icon: Glyph, x: number, y: number, scale = 1, dir = 1) {
    const rows = glyphs[icon]
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j]
      for (let i = 0; i < row.length; ) {
        let end = i + 1
        while (row[end] === row[i]) end++
        if (row[i] !== '.') {
          const dx = dir * (i + end - row.length) * 0.5 * scale
          const dy = (j - rows.length / 2) * scale
          stamp(x, y, dx, dy - 0.8, (end - i) * scale + 1.6, scale + 1.6, rim)
          stamp(x, y, dx, dy, (end - i) * scale, scale, 4 + Number(row[i]))
        }
        i = end
      }
    }
  }
  function star(x: number, y: number, r = 3, c = accent) {
    stamp(x, y, 0, 0, 2 * r + 1, 1, c)
    stamp(x, y, 0, -r, 1, 2 * r + 1, c)
    stamp(x, y, 0, -1, 2, 2, white)
  }
  function halo(x: number, y: number, r: number, h: number, angle = 0, c = accent) {
    const steps = Math.ceil(Math.max(r, h) * 3.2) + 8
    for (let i = 0; i < steps; i++) {
      const a = (tau * i) / steps
      const dx = r * cos(a),
        dy = h * sin(a)
      stamp(
        x,
        y,
        dx * cos(angle) - dy * sin(angle),
        dx * sin(angle) + dy * cos(angle),
        2,
        1.6,
        i === 20 ? white : c,
      )
    }
  }
  function jewel(x: number, y: number, r: number, ink = accent) {
    for (let k = -r; k <= r; k++) stamp(x, y, 0, k, 1 + 2 * (r - abs(k)), 1.1, k < 0 ? lit : ink)
    stamp(x, y, -1, -1, 2, 2, white)
  }
  function orb(x: number, y: number, r: number, c = lit) {
    halo(x, y, r, r, 0, c)
    stamp(x, y, -r / 2, -r * 0.66, 2, 2, white)
  }
  function burst(x: number, y: number, age: number, spokes: number, spin = 0) {
    const r = 2 + age * 13
    for (let i = 0; i < spokes; i++) {
      const a = (tau * i) / spokes + spin
      const size = 2.6 - age * 1.5
      for (let j = 0; j < 3; j++) {
        const d = r - j * 1.8
        stamp(
          x,
          y,
          d * cos(a),
          d * sin(a) + age * age * 3,
          size,
          size,
          j === 0 ? white : j === 1 ? accent : lit,
        )
      }
    }
  }
  function helix(radius: number, twists: number, length: number, c: number, phaseOffset = 0) {
    for (let y = 2; y < length; y++) {
      const a = (twists * tau * y) / length - sway + phaseOffset
      const w = sin(a) * radius * Math.min(1, y / 12)
      span(w, y, 2.7 + cos(a), 1.5, c)
      if (cos(a) > 0.75) span(w - 0.5, y, 1, 1.4, white)
    }
  }
  function wing(n: number, curve: number, reach: number) {
    for (const d of [-1, 1])
      for (let j = 0; j < n; j++) {
        const length = reach - j * 4 + 1.7 * sin(sway + j * 0.72)
        for (let y = 2; y < length; y += 2) {
          const u = y / length
          const x = d * (2 + u * (6 + j * 3) + curve * sin(u * Math.PI))
          span(x, y, 1 + 3 * (1 - u), 2.3, j % 2 ? lit : accent)
          if (u < 0.55) span(x - d, y, 1, 2.3, white)
        }
      }
  }
  function shards(n: number, spread: number, h: number, speed = 1) {
    for (let i = 0; i < n; i++) {
      const u = flow(i, n, speed)
      const x = (i % 2 ? -1 : 1) * (3 + (i % 5) * 1.7 + u * spread)
      const y = 5 + 43 * u
      span(x, y, 1 + 1.6 * (1 - u), h * (1 - u) + 1, i % 3 ? accent : lit)
      if (u < 0.65) span(x, y, 1, 1, white)
    }
  }

  // Advect the embers down the edge. Stable phase offsets avoid per-frame noise.
  for (let i = 0; i < 12; i++) {
    const u = flow(i, 12, 1.6)
    const x = (i % 2 ? 1 : -1) * (3 + ((i * 7) % 11) + u * 4 + 1.8 * sin(6 * u + i))
    span(x, 4 + u * 45, 2.3 - 1.5 * u, 1 + 1.3 * (1 - u), i % 4 === 0 ? white : i % 3 ? lit : accent)
  }
  switch (skin) {
    case 'polar':
      for (const d of [-1, 1])
        for (let y = 3; y < 30; y++) {
          const u = y / 30
          span(d * (4 + u * 4 + 2 * sin(y * 0.32 - phase)), y, 4 * (1 - u) + 1, 1.5, y < 18 ? accent : lit)
        }
      shards(9, 6, 3, 1.7)
      break
    case 'solar':
      for (let j = 0; j < 5; j++) {
        const u = flow(j, 5, 1.4)
        const x = (j % 2 ? -1 : 1) * 9 * sin(Math.PI * u)
        for (let k = 0; k < 8; k++)
          span(x + 2 * sin(k * 0.55 - phase + u * 7), 3 + 36 * u + k, 6 - k * 0.7, 1.6, k < 3 ? accent : lit)
      }
      break
    case 'flare':
      for (const d of [-1, 1]) {
        const u = flow(d > 0 ? 1 : 0, 2, 1.7)
        for (let y = 1; y < 42 * u; y++) span(d * (4 + y * 0.27), y, 2, 1.3, accent)
        star(d * (4 + 11 * u), 3 + 42 * u, 4)
      }
      break
    case 'steam':
      for (let i = 0; i < 7; i++) {
        const u = flow(i, 7, 0.8),
          x = sin(i * 2.3 + u * 4) * u * 10,
          y = 5 + u * 38,
          r = Math.round(2 + u * 5)
        for (let j = -r; j <= r; j++)
          stamp(x, y, 0, j, 2 * Math.sqrt(r * r - j * j) + 1, 1.2, j < 0 ? lit : accent)
        stamp(x, y, -2, -r + 1, r, 2, white)
      }
      break
    case 'tide':
    case 'samurai':
      for (const d of [-1, 1]) {
        for (let y = 3; y < 45; y++) {
          const k = y * 0.37 - sway + d
          const x = d * ((skin === 'samurai' ? 5 : 0) + y * 0.22 + 3.1 * Math.asin(sin(k)) + sin(2.5 * k))
          span(x, y, 3.5, 1.4, accent)
          span(x - 0.6, y, 1.6, 1.3, white)
        }
        if (skin === 'samurai') halo(0, 12 + 19 * flow(0, 1), 15, 4, d * 0.27)
        else star(d * 11, 29 + 5 * sin(sway + d))
      }
      break
    case 'prism':
      star(0, 14 + sin(sway) * 2, 6)
      for (const d of [-1, 1])
        for (let i = 0; i < 3; i++) {
          const u = flow(i, 3)
          jewel(d * (2 + u * 11), 17 + 28 * u, 2)
        }
      break
    case 'kiln':
      for (let i = 0; i < 7; i++) {
        const u = flow(i, 7),
          x = (i % 2 ? -1 : 1) * (6 + u * 11),
          y = 6 + 39 * u * u
        span(x, y, 5 - 3 * u, 3, lit)
        span(x - 0.6, y, 2, 2, accent)
        span(x, y, 1, 1, white)
      }
      break
    case 'rescue':
      for (let i = 0; i < 4; i++) glyph('cross', (i % 2 ? -1 : 1) * 10, 8 + 37 * flow(i, 4), 1.45)
      break
    case 'sprout':
      for (let i = 0; i < 5; i++) {
        const u = flow(i, 5, 1.2)
        span(0, 7 + 36 * u, 19 - 10 * u, 1.6, accent)
      }
      glyph('smile', 0, 23 + 3 * sin(sway), 1.65)
      break
    case 'frost':
      shards(9, 5, 6)
      for (let i = 0; i < 3; i++) glyph('snow', (i % 2 ? 1 : -1) * 10, 9 + 35 * flow(i, 3, 0.7), 1.45)
      break
    case 'rainbow':
      for (let y = 1; y < 46; y++) {
        const x = 5 * sin(y * 0.19 - sway) * Math.min(1, y / 9)
        for (let j = -1; j <= 1; j++)
          span(x + j * 4 * Math.min(1, (46 - y) / 9), y, 4.4 * Math.min(1, (46 - y) / 9), 1.42, j + 6)
        if ((y - Math.floor(tick)) % 10 === 0) star(x + 6, y, 2, white)
      }
      break
    case 'orbit':
      for (let i = 0; i < 3; i++) {
        const u = flow(i, 3, 0.72),
          r = 9 + 7 * sin(u * Math.PI),
          y = 7 + 36 * u,
          a = sway + 2 * i
        halo(0, y, r, 4, 0.3 * sin(a), i % 2 ? lit : accent)
        jewel(r * cos(a), y + 2 * sin(a), 3)
      }
      break
    case 'eclipse':
      for (const d of [-1, 1]) {
        helix(12, 0.72, 42, accent, (d * Math.PI) / 2)
        star(d * 12, 27 + 11 * sin(sway + d), 4)
      }
      halo(0, 23, 11, 10, sway)
      break
    case 'oxygen':
    case 'puff':
      for (let i = 0; i < 6; i++) {
        const u = flow(i, 6, 0.84),
          x = (i % 2 ? -1 : 1) * (8 + 4 * sin(7 * u + i)),
          y = 6 + 39 * u
        if (skin === 'puff') jewel(x, y, 3, white)
        orb(x, y, 2 + (i % 4), skin === 'puff' ? accent : lit)
      }
      break
    case 'sunwing':
      wing(4, 2.5, 33)
      for (let y = 0; y < 47; y++) span(0, y, 1 + 5 * (1 - y / 47), 1.4, y < 33 ? white : accent)
      star(0, 31 + sin(sway) * 4, 6, white)
      break
    case 'bloom':
      for (let i = 0; i < 5; i++) {
        const u = flow(i, 5, 0.7)
        glyph('bloom', 11 * sin(6 * u + i * 3), 7 + 37 * u, i % 2 ? 1.2 : 0.86, i % 2 ? -1 : 1)
      }
      break
    case 'soda':
      for (let i = 0; i < 10; i++) {
        const u = flow(i, 10, 1.32)
        orb((i % 2 ? 1 : -1) * (4 + 11 * Math.sqrt(u)), 6 + 39 * u, 1.5 + (i % 3), i % 2 ? accent : lit)
      }
      break
    case 'nova':
      shards(14, 3, 12, 1.5)
      star(1, 35 + 5 * sin(sway), 6, white)
      break
    case 'crystal':
      for (let i = 0; i < 6; i++) jewel((i % 2 ? 1 : -1) * (6 + i), 8 + 37 * flow(i, 6), 3 + (i % 2))
      break
    case 'bee':
      for (let i = 0; i < 7; i++) glyph('hex', ((i % 3) - 1) * 9, 7 + 36 * flow(i, 7), 1.3)
      break
    case 'leaf':
      for (let i = 0; i < 6; i++) {
        const a = sway + (i * tau) / 6
        glyph('feather', 13 * sin(a), 8 + 37 * flow(i, 6), 1.12, Math.sign(cos(a)))
      }
      break
    case 'sonic':
      for (let i = 0; i < 4; i++) {
        const u = flow(i, 4, 1.35)
        halo(0, 5 + 39 * u, 6 + u * 12, 2 + u * 4, 0, i % 2 ? accent : lit)
      }
      break
    case 'lunar':
      helix(10, 1, 43, lit)
      glyph('moon', 10 * cos(sway), 26 + 9 * sin(sway), 1.7)
      star(-10 * cos(sway), 26 - 9 * sin(sway), 3)
      break
    case 'ink':
      for (let i = 0; i < 8; i++) {
        const u = flow(i, 8, 0.8),
          x = 13 * sin(i * 5 + 3 * u),
          y = 5 + 40 * u
        span(x, y, 5, 4, rim)
        span(x, y + 1, 7, 2, lit)
        span(x - 1, y + 1, 2, 1, accent)
      }
      break
    case 'lion':
      for (let i = 0; i < 2; i++) {
        const u = flow(i, 2, 1.3)
        burst(i ? 8 : -8, 14 + 25 * u, u, 10, i * 0.4)
      }
      break
    case 'abyss':
    case 'medusa':
      for (let i = -2; i <= 2; i++) {
        const length = 44 - abs(i) * 3 + sin(sway + i) * 3
        for (let y = 2; y < length; y++) {
          const u = y / length
          const x = i * (skin === 'medusa' ? 5 : 3) + 6 * u * sin(10 * u - sway + 0.75 * i)
          span(x, y, 2 - u, 1.6, i % 2 ? accent : lit)
          if (y + 1 >= length) star(x, y, 2)
        }
      }
      break
    case 'rally':
      for (const d of [-1, 1]) {
        for (let y = 2; y < 46; y++) span(d * 6, y, 3.4 - 0.057 * y, 1.3, y < 30 ? white : accent)
        for (let i = 0; i < 4; i++) {
          const y = 5 + 41 * flow(i, 4, 2)
          span(d * 11, y, 2, 5, accent)
          span(d * 6, y, 7, 1, white)
        }
      }
      break
    case 'witch':
      helix(12, 1.4, 45, accent)
      helix(12, 1.4, 45, lit, Math.PI)
      for (let i = 0; i < 4; i++) {
        const y = 9 + 34 * flow(i, 4, 0.8)
        star(12 * sin((1.4 * tau * y) / 45 - sway), y, i % 2 ? 2 : 4)
      }
      break
    case 'melon':
      for (let i = 0; i < 4; i++)
        glyph('slice', (i % 2 ? -1 : 1) * (7 + 4 * flow(i, 4)), 8 + 36 * flow(i, 4), 1.4)
      break
    case 'tomb':
      for (let i = 0; i < 3; i++) {
        const y = 7 + 34 * flow(i, 3)
        for (let k = 0; k < 7; k++) {
          span(0, y + k, 19 - k * 2.8, 1.3, lit)
          span(-4 + k * 0.63, y + k, 8 - k, 1.3, accent)
        }
        span(0, y, 19, 1, white)
      }
      break
    case 'vinyl':
      for (let j = -4; j <= 4; j++) {
        const end = 22 + 9 * cos(phase + j * 1.6) + 9 * (1 - abs(j) / 4)
        for (let y = 5 + abs(j) * 2; y < end; y += 3)
          span(j * 3.5, y, 2.8, 1.8, y > 28 ? accent : j % 2 ? lit : rim)
        span(j * 3.5, end + 2, 3, 1, white)
      }
      break
    case 'chef':
      for (let i = -2; i <= 2; i++)
        for (let y = 0; y < 38; y++)
          span(i * 3 + 2 * sin(y * 0.63 - phase + i * 0.55), y, 2, 1.3, i % 2 ? accent : lit)
      for (let i = 0; i < 3; i++) halo(6 * (i - 1), 32 + 12 * flow(i, 3), 5, 3, 0, white)
      break
    case 'crane':
      wing(3, 3, 26)
      for (let i = 0; i < 4; i++)
        glyph('feather', (i % 2 ? -1 : 1) * 10, 13 + 31 * flow(i, 4, 0.64), 1.3, i % 2 ? -1 : 1)
      break
    case 'lotus':
      for (let j = 0; j < 2; j++) {
        const u = flow(j, 2, 0.6)
        halo(0, 13 + 30 * u, 11, 2, 0, accent)
        glyph('lotus', 0, 10 + 30 * u, 1.8)
      }
      break
    case 'peach':
      for (let i = 0; i < 5; i++) glyph('heart', 11 * sin(i * 4 + sway), 8 + 36 * flow(i, 5, 0.83), 1.2)
      break
    case 'clock':
      for (const d of [-1, 1]) {
        const x = 7 * d,
          y = 23 + d * 9
        halo(x, y, 7, 7, 0, lit)
        for (let j = 0; j < 8; j++) {
          const a = (j * tau) / 8 + sway * d
          stamp(x, y, 8 * cos(a), 8 * sin(a), 3, 3, accent)
        }
        stamp(x, y, 4 * cos(sway * d), 4 * sin(sway * d), 1.5, 1.5, white)
        star(x, y, 2, white)
      }
      break
    case 'orca':
      for (const d of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const u = flow(j, 3),
            x = d * (4 + u * 11),
            y = 4 + u * 38
          span(x, y, 4, 6, accent)
          span(x + d, y + 1, 2, 5, white)
          jewel(x, y + 6, 2)
        }
      break
    case 'scarab':
      for (const d of [-1, 1])
        for (let y = 1; y < 41; y++) {
          const x = d * (5 + 9 * sin((y * Math.PI) / 41) + sin(sway))
          span(x, y, 4, 1.5, lit)
          span(x + d * 2, y, 1.5, 1.5, accent)
        }
      break
    case 'pirate': {
      const u = flow(0, 1, 1.5)
      orb(0, 11 + 30 * u, 9, accent)
      glyph('skull', 0, 11 + 30 * u, 1.8)
      if (u > 0.6) burst(0, 36, (u - 0.6) / 0.4, 12)
      break
    }
    case 'comet':
      for (let i = 0; i < 3; i++) glyph('mail', (i % 2 ? 1 : -1) * 9, 9 + 35 * flow(i, 3, 1.24), 1.24)
      break
    case 'cactus':
      for (let i = 0; i < 6; i++) {
        const u = flow(i, 6, 1.6),
          x = (i % 2 ? -1 : 1) * (7 + 5 * u),
          y = 5 + u * 37
        span(x, y, 3, 5, accent)
        star(x, y + 5, 2)
      }
      break
    case 'opera':
      wing(5, 0, 37)
      halo(0, 23, 13, 8, sway)
      for (let i = 0; i < 6; i++) star(13 * cos(sway + (i * tau) / 6), 23 + 7 * sin(sway + (i * tau) / 6), 2)
      break
    case 'cocoa':
    case 'slime':
      for (let i = 0; i < 5; i++) {
        const u = flow(i, 5, 0.8),
          x = (i - 2) * 6,
          y = 13 + (i % 2 ? 14 : 7) + 13 * sin(u * Math.PI)
        span(x, 4, 3, y - 4, lit)
        span(x - 1, 5, 1, y - 6, accent)
        jewel(x, y, skin === 'slime' ? 4 : 3, lit)
        if (skin === 'slime') orb(x, y, 4, accent)
        else span(x, 39 + 9 * u, 3, 2, accent)
      }
      break
    case 'magma':
      for (let y = 1; y < 44; y++) {
        const r = 11 * (1 - y / 44)
        span(0, y, 2 * r + 1, 1.4, sin(y * 0.67 - phase) > 0 ? accent : lit)
        span(r * sin(y * 0.67 - phase), y, 2, 1.6, white)
      }
      break
    case 'pixel':
      for (let j = 0; j < 12; j++) {
        const u = flow(j, 12)
        span((j % 2 ? -1 : 1) * (6 + 4 * (j % 3)), 6 + 4 * Math.floor(u * 10), 4, 2.5, j % 3 ? accent : white)
      }
      break
    case 'moth':
      for (let i = 0; i < 4; i++) {
        const a = flow(i, 4, 0.65)
        glyph('moth', (i % 2 ? -1 : 1) * (10 + 4 * cos(a * 9)), 9 + 33 * a, 1.1 + 0.3 * sin(phase + i))
      }
      break
    case 'clown':
      for (let i = 0; i < 14; i++) {
        const u = flow(i, 14)
        span(
          16 * sin(i * 5 + u * 2) * Math.sqrt(u),
          4 + 43 * u,
          3 + 2 * cos(i + sway),
          1.7,
          i % 3 ? accent : white,
        )
      }
      burst(0, 27, flow(0, 1, 1.4), 8)
      break
    case 'king':
      halo(0, 21, 14, 5, 0.45)
      halo(0, 21, 14, 5, -0.45)
      glyph('crown', 0, 18 + 3 * sin(sway), 2)
      star(14 * cos(sway), 21 + 5 * sin(sway), 3, white)
      jewel(0, 38 + 3 * cos(sway), 5)
      break
    case 'reed':
    case 'knight':
      for (const d of [-1, 1]) {
        const stop = 42 + 3 * sin(sway + d),
          guard = skin === 'knight' ? 14 : 9
        for (let y = 1; y < stop; y++) {
          const x = d * (skin === 'knight' ? 7 : 5 + 0.14 * y)
          span(x, y, 5 * (1 - y / stop) + 1, 1.5, accent)
          span(x + d, y, 1.6, 1.5, white)
        }
        span(d * 7, guard, skin === 'knight' ? 13 : 8, 1.6, accent)
        star(d * 7, guard, 3, white)
        if (skin === 'reed') glyph('feather', d * 13, 20 + 15 * flow(d > 0 ? 1 : 0, 2), 1, d)
      }
      if (skin === 'knight') glyph('crown', 0, 29 + 2 * cos(sway), 1.4)
      break
    case 'snow':
      for (let i = 0; i < 8; i++) {
        const u = flow(i, 8, 0.7)
        star(14 * sin(i * 5 + u * 4), 7 + 39 * u, 2 + (i % 2), white)
      }
      break
    case 'toad':
      for (let i = 0; i < 4; i++) {
        const u = flow(i, 4, 0.84)
        glyph('cap', (i % 2 ? -1 : 1) * (4 + 9 * u), 8 + 35 * u, 1.36)
      }
      break
    case 'chick':
      for (let i = 0; i < 4; i++) glyph('egg', (i % 2 ? -1 : 1) * 9, 7 + 36 * flow(i, 4), 1.3)
      break
    case 'owl':
      for (let j = 0; j < 2; j++) {
        const y = 6 + 21 * flow(j, 2, 0.55)
        for (let k = 0; k < 15; k++) {
          const r = abs(7 - k)
          span(0, y + k, 2 * r + 1, 1.35, lit)
          span(r, y + k, 1.5, 1.4, accent)
          span(-r, y + k, 1.5, 1.4, accent)
        }
        span(0, y, 17, 1, white)
        span(0, y + 14, 17, 1, white)
      }
      break
    case 'alien':
      for (let j = 0; j < 4; j++) {
        const u = flow(j, 4, 0.8)
        halo(0, 42 - u * 35, 16 - u * 10, 3, 0, accent)
      }
      break
    case 'cassette':
      helix(11, 1.25, 44, accent)
      for (let i = 0; i < 3; i++) glyph('note', 12 * cos(sway + i * 2), 9 + 34 * flow(i, 3), 1.4)
      break
    case 'mummy':
      helix(8, 1.6, 43, lit)
      glyph('eye', 0, 22 + 6 * sin(sway), 2)
      break
    case 'swan':
      wing(4, 4, 31)
      for (let i = 0; i < 3; i++) jewel(7 * sin(i * 2 + sway), 16 + 28 * flow(i, 3), 4, white)
      break
    case 'radish':
      for (let i = 0; i < 4; i++)
        glyph('carrot', (i % 2 ? 1 : -1) * (6 + 6 * flow(i, 4)), 8 + 34 * flow(i, 4), 1.45)
      break
    case 'raccoon':
      for (let j = 1; j < 41; j++) {
        const x = sin(sway) * j * 0.19
        span(x, j, 3 + j * 0.42, 1.3, 0)
        for (const d of [-1, 1]) span(x + d * (2 + j * 0.22), j, 1.6, 1.3, accent)
      }
      halo(sin(sway) * 7.6, 40, 11, 3, 0, white)
      break
    default: {
      const missing: never = skin
      return missing
    }
  }
}
