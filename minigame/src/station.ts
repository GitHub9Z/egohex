import type { CanvasFactory } from '@/components/star-beast/canvas'
import { maxLevel, stations, stationKind, type StationStyle } from '@/lib/miniPort'
import { gold, paper, ink, type Paint } from './paint'

// Shared 64-cell sprites for the construction preview and the parallax layer.
export function station(
  c: CanvasRenderingContext2D,
  i: number,
  x: number,
  y: number,
  scale: number,
  t: number,
  level = 1,
) {
  drawStation(c, i, x, y, scale, t, level)
}

type Rect = (x: number, y: number, w: number, h: number, color: string) => void
type Body = (c: CanvasRenderingContext2D, i: number, level: number) => void
function drawStation(
  c: CanvasRenderingContext2D,
  i: number,
  x: number,
  y: number,
  scale: number,
  t: number,
  level: number,
  body?: Body,
) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(scale, scale)
  const r: Rect = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const lit = stations[i].color
  if (level >= 3) {
    for (let k = 0; k < 30; k++) {
      const a = (k * Math.PI) / 15 + t / 2400
      r(Math.cos(a) * 33, Math.sin(a) * 16 - 37, 2, 2, k % 2 ? lit : paper)
    }
  }
  if (level >= 9)
    for (let k = 0; k < 48; k++) {
      const a = (k * Math.PI) / 24 + t * 0.00039
      r(39 * Math.cos(a), -30 + 30 * Math.sin(a), 2, 2, k % 3 ? gold : paper)
    }
  if (level === 10)
    for (let k = 0; k < 16; k++) {
      const a = k * 0.618 + t * 0.00125
      r(Math.sin(k * 9) * 44, -((a % 1) * 60), 2, 3, k % 2 ? gold : paper)
    }

  if (body) body(c, i, level)
  else paintBody(i, level, r)
  for (const x of [-33, 33]) {
    if (level >= 8) {
      const y = -50 + Math.sin(t * 0.004) * 3
      r(x - 4, y, 9, 4, gold)
      r(x - 2, y - 3, 5, 10, lit)
      r(x - 1, y - 2, 3, 6, paper)
    }
  }
  if (i === 0) {
    const sign = Math.sin(t * 0.0018) > 0 ? 1 : -1
    for (let k = 0; k < 7; k++)
      r(Math.min(0, sign * (32 - k * 4)), -42 - k, 32 - k * 4, 1 + k * 2, '#d1ffff2a')
    r(-2, -45, 4, 6, paper)
  } else if (i === 2) {
    for (let k = 0; k < 40; k += 5) {
      const a = (k * Math.PI) / 20
      r(Math.cos(a + t * 0.0006) * 25 - 1, Math.sin(a + t * 0.0006) * 25 - 34, 3, 3, paper)
    }
  }
  r(-3, 14, 6, Math.floor(4 + 3 * Math.sin(t / 140)), paper)
  c.restore()
}

// Thirty building bodies share one texture. Avatars, labels, moving lights
// and the owner's level are still resolved independently at draw time.
export function stationSprites(create: CanvasFactory): typeof station {
  const size = 104,
    ready = new Set<number>()
  let sheet: HTMLCanvasElement | undefined
  const cached: Body = (c, i, level) => {
    if (!sheet) {
      sheet = create()
      sheet.width = size * maxLevel
      sheet.height = size * stations.length
    }
    const key = i * maxLevel + level - 1
    const sx = (level - 1) * size,
      sy = i * size
    if (!ready.has(key)) {
      const pen = sheet.getContext('2d')!
      paintBody(i, level, (x, y, w, h, color) => {
        pen.fillStyle = color
        pen.fillRect(sx + 52 + Math.round(x), sy + 70 + Math.round(y), w, h)
      })
      ready.add(key)
    }
    c.drawImage(sheet, sx, sy, size, size, -52, -70, size, size)
  }
  return (c, i, x, y, scale, t, level = 1) => drawStation(c, i, x, y, scale, t, level, cached)
}

function paintBody(i: number, level: number, r: Rect) {
  const lit = stations[i].color,
    hull = '#35306a',
    shade = '#1e2050',
    steel = '#8a8bd6'
  const tower = (x: number, h: number, w: number) => {
    r(x, -h, w, h, shade)
    r(x + 1, 1 - h, w - 3, h - 1, hull)
    r(x + 1, 1 - h, 1, h - 1, steel)
    r(x, -h, w, 1, lit)
    for (let k = 4; k < h - 1; k += 4)
      for (let a = 3; a < w - 2; a += 3) r(x + a, k - h, 2, 2, (k + a) % 5 === 0 ? steel : lit)
  }
  if (level >= 2) {
    tower(-27, 21, 8)
    tower(19, 21, 8)
    r(-24, -25, 2, 4, lit)
    r(22, -25, 2, 4, lit)
  }
  if (level >= 3) {
    for (const x of [-31, 27]) {
      r(x, -44, 4, 22, shade)
      r(x, -44, 2, 18, lit)
      r(x - 1, -46, 6, 3, gold)
    }
  }
  if (level >= 4) {
    for (const side of [-1, 1]) {
      const x = side * 33
      tower(x - 3, 10 + level * 3, 7)
      r(x - 5, -12 - level * 3, 11, 2, level >= 7 ? gold : lit)
      if (level >= 5)
        for (let k = 0; k < 5; k++)
          r(x - 3 + Math.floor(k / 2), -13 - level * 3 - k, 7 - 2 * Math.floor(k / 2), 1, k % 2 ? lit : paper)
      if (level >= 6) {
        r(x, -21 - level * 3, 1, 5, paper)
        r(x + (side < 0 ? -9 : 0), -21 - level * 3, 9, 3, gold)
      }
      if (level >= 7)
        for (let k = 0; k < level - 4; k++) r(x + side * (3 + k * 2), -6 - k * 2, 4, 3, k % 2 ? lit : gold)
    }
  }
  if (i === 0) {
    for (let k = 0; k < 5; k++) {
      const w = 10 - k
      r(-w, -k * 7 - 7, w * 2, 8, shade)
      r(-w + 1, -k * 7 - 6, w * 2 - 5, 7, k % 2 ? '#f86673' : paper)
      r(-w + 2, -k * 7 - 6, 2, 7, k % 2 ? '#ffb48a' : '#b2ddff')
      r(-1, -k * 7 - 5, 2, 3, shade)
    }
    r(-12, -36, 24, 3, hull)
    r(-10, -37, 20, 1, lit)
    r(-7, -47, 14, 10, shade)
    r(-5, -46, 10, 8, lit)
    r(-1, -56, 2, 10, shade)
    for (let k = 0; k < 5; k++) r(k * 2 - 10, -48 - k, 20 - k * 4, 1, k % 2 ? '#ff9a67' : '#ff6464')
    r(-1, -57, 2, 3, gold)
    tower(-21, 12, 12)
    tower(9, 17, 10)
  } else if (i === 1) {
    tower(-19, 24, 12)
    tower(7, 18, 12)
    r(-1, -53, 2, 53, shade)
    r(0, -53, 1, 53, paper)
    for (let k = 0; k < 17; k++) {
      r(-3 - k, -49 + 2 * k, k + 2, 2, k < 10 ? paper : '#f1bcea')
      r(2, -42 + 2 * k, Math.min(22, 3 + k), 2, k % 5 === 0 ? paper : lit)
    }
    for (let k = 0; k < 7; k++)
      r(-26 + k * 2, -17 + k * 2, 52 - 4 * k, 2, k === 0 ? gold : k === 2 ? lit : shade)
    r(1, -53, 11, 3, '#ff527b')
    r(1, -50, 7, 2, '#ec3367')
    r(-26, -19, 9, 2, paper)
  } else {
    for (let k = 0; k < 40; k++) {
      const a = (k * Math.PI) / 20
      r(Math.cos(a) * 21 - 1, Math.sin(a) * 21 - 34, 3, 3, lit)
    }
    tower(-20, 25, 10)
    tower(10, 25, 10)
    tower(-13, 36, 9)
    tower(4, 36, 9)
    tower(-5, 46, 10)
    for (let k = 0; k < 9; k++)
      r(-4 + Math.floor(k / 2), -46 - k, 9 - 2 * Math.floor(k / 2), 1, k % 2 ? paper : lit)
    r(-1, -60, 2, 9, lit)
  }
  for (let k = 0; k < 6; k++)
    r(-27 + k * 4, k * 2, 54 - k * 8, 2, k === 0 ? lit : k === 1 ? steel : k % 2 ? hull : shade)
  r(-5, 12, 10, 2, lit)
}

// Both leaderboards use the actual type and level, never the lease or its rewards.
export function showStations(
  p: Paint,
  styles: StationStyle[] = [],
  left: number,
  right: number,
  base: number,
  size: number,
  clock = 320,
) {
  styles.slice(0, 2).forEach(({ id, level }, i) => {
    const x = i ? right : left
    const kind = stationKind(id)
    station(p.ctx, kind, x, base, size, clock, level)
    p.box(x - 19, base + 6, 38, 15, ink, 2)
    p.text('Lv.' + level, x, base + 14, 10, stations[kind].color)
  })
}
