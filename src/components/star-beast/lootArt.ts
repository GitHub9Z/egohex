import { rule } from '@/lib/miniBalance'
import { browserCanvas } from './canvas'
import { exitCenter, exitDirection, exitOpen, type Cache } from '@/lib/jetLoot'
import { METRE, PILOT_X, type Run } from '@/lib/jetRun'
import { treasure, type TreasureId } from '@/lib/treasures'
import { pixels, ink } from './treasureArt'

const teal = '#49ffcd',
  white = '#fffce3',
  red = '#ff4073'
const spectrum = ['#71fffa', '#67a5ff', '#b395ff', '#ff80ce', '#ffbb65', '#fff883', '#81fcae', '#3af5e1']
// Fixed spray directions keep the same shape on every frame, even on slow screens.
const spray = Array.from({ length: 16 }, (_, k) => {
  const angle = ((k + 0.28) * Math.PI) / 8
  return { dx: Math.cos(angle), dy: Math.sin(angle), speed: 0.72 + ((k * 7) % 5) * 0.12 }
})
// A single cached soap-film sprite for every prize. Neither hue nor motion encodes rarity.
function soapFilm(createCanvas: typeof browserCanvas) {
  const c = createCanvas()
  c.width = c.height = 38
  const brush = c.getContext('2d')!
  for (let i = -18; i <= 18; i++) {
    for (let j = -18; j <= 18; j++) {
      const d = i * i + j * j
      if (d > 331) continue
      const col = spectrum[Math.floor(((Math.atan2(j, i) + Math.PI) * 4) / Math.PI) & 7]
      const paint =
        d > 276
          ? ink
          : d > 213
            ? col
            : d > 170
              ? col + '88'
              : j < -4
                ? '#513caade'
                : j < 6
                  ? '#352873f5'
                  : '#773aabec'
      brush.fillStyle = paint
      brush.fillRect(i + 19, j + 19, 1, 1)
    }
  }
  brush.fillStyle = white
  for (const [x, y, w, h] of [
    [7, 11, 3, 5],
    [9, 9, 4, 3],
    [12, 7, 5, 3],
    [24, 9, 3, 3],
    [27, 23, 2, 3],
    [24, 26, 4, 2],
    [15, 13, 8, 3],
    [21, 15, 3, 4],
    [18, 18, 4, 3],
    [18, 20, 3, 2],
    [18, 24, 3, 3],
  ])
    brush.fillRect(x, y, w, h)
  return c
}

export function lootArt(ctx: CanvasRenderingContext2D, createCanvas = browserCanvas) {
  const icons = new Map<TreasureId, HTMLCanvasElement>()
  const film = soapFilm(createCanvas)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  function rect(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function splash(x: number, y: number, age: number, hue: string) {
    if (age >= 26) return
    ctx.save()
    ctx.globalAlpha = Math.min(1, (26 - age) / 10)
    // The film contracts into a broken rim, then individual droplets arc down.
    const travel = 3.6 * age - 0.06 * age * age
    const gravity = 0.095 * age * age - age * 0.8
    for (let i = 0; i < spray.length; i++) {
      const { dx, dy, speed } = spray[i]
      const d = 15 + travel * speed
      const u = x + d * dx,
        v = y + d * dy + gravity
      const r = (i % 2 ? 2 : 3) + (age < 10 ? 1 : 0)
      // Keep even the blue spray readable against a bright sky.
      rect(u - r - 1, v - r, 2 * r + 2, 2 * r + 1, ink + 'ce')
      rect(u - r, v - r - 1, 2 * r, 2 * r + 3, ink + 'ce')
      if (age < 11) {
        const tail = (1 - age / 11) * 11
        for (let j = 1; j <= 3; j++) {
          const a = u - (dx * tail * j) / 3,
            b = v - (dy * tail * j) / 3
          rect(a - r, b - r, 2 * r, 2 * r, hue)
        }
      }
      if (age >= 7 && !(i % 2)) rect(x + dx * d * 0.67 - 1, y + dy * d * 0.67 + gravity - 1, 3, 3, hue)
      rect(u - r, v - r + 1, 2 * r, 2 * r - 2, hue)
      rect(u - r + 1, v - r, 2 * r - 2, 2 * r, hue)
      if (!(i % 2)) rect(u - r + 1, v - r + 1, 2, 2, white)
    }
    ctx.restore()
  }
  function gem(id: TreasureId, x: number, y: number, size: number) {
    let icon = icons.get(id)
    if (!icon) {
      icon = createCanvas()
      icon.width = icon.height = 18
      const brush = icon.getContext('2d')!
      for (const [at, color] of pixels(id)) {
        brush.fillStyle = color
        brush.fillRect(at % 18, Math.floor(at / 18), 1, 1)
      }
      icons.set(id, icon)
    }
    ctx.drawImage(icon, Math.round(x - size / 2), Math.round(y - size / 2), size, size)
  }
  function portal(s: Run, t: number, width: number, offset: number) {
    const h = s.hunt
    if (!h?.exitY) return
    const w = rule('exitWidth') * METRE
    const x = Math.round(h.exit * METRE + PILOT_X - offset),
      y = exitCenter(h, t)
    if (x > width + 12 || x + w < -12) return
    const aligned = !exitDirection(h, s.y, s.tick)
    const inside = aligned && exitOpen(h, s.meters)
    const light = inside ? white : teal
    const top = y - rule('exitHeight'),
      bottom = y + rule('exitHeight')
    rect(x, top, w, bottom - top, inside ? '#6effd450' : '#08384970')
    for (const a of [top, bottom]) {
      rect(x - 3, a - 4, w + 6, 9, ink)
      rect(x, a - 2, w, 5, '#148a80')
      rect(x + 4, a - 1, w - 8, 2, light)
      rect(x + w / 2 - 9, a - 2, 18, 3, white)
      const dir = a === top ? 1 : -1
      for (const p of [x, x + w]) {
        rect(p - 5, a - 5 * dir, 11, 18 * dir, ink)
        rect(p - 3, a - 2 * dir, 7, 12 * dir, teal)
        rect(p - 2, a, 4, 6 * dir, white)
      }
    }
    if (h.moving) {
      // Small chevrons travel with the frame, outside the hit area.
      for (const dir of [-1, 1]) {
        const edge = y + dir * (rule('exitHeight') + 12)
        for (let k = 0; k < 3; k++) {
          rect(x + w / 2 - 3 - k * 3, edge - dir * k * 3 - 2, 6 + k * 6, 5, ink)
          rect(x + w / 2 - 2 - k * 3, edge - dir * k * 3 - 1, 4 + k * 6, 3, teal)
        }
      }
    }
    const gap = rule('exitHeight') * 2 - 24
    for (let j = 0; j < 3; j++) {
      const py = top + 11 + ((j * 8 + Math.floor(reduced ? 0 : t * 0.64)) % gap)
      rect(x - 1, py, 3, 4, light)
      rect(x + w - 1, py, 3, 4, light)
    }
    for (let j = 0; j < 3; j++) {
      const cx = x + w / 2 - 6 + (j - 1) * 11
      const col = aligned && j === Math.floor(t / 6) % 3 ? white : teal
      for (let k = 0; k < 5; k++) {
        rect(cx + k * 2, y - 10 + k * 2, 5, 3, col)
        rect(cx + k * 2, y + 8 - k * 2, 5, 3, col)
      }
    }
    if (x > PILOT_X + 42) {
      for (let at = x - 12; at > PILOT_X + 12; at -= 14)
        rect(at, y - 1, 6, 2, aligned ? '#adffeacc' : '#7efae687')
    }
  }
  function draw(s: Run, t: number, width: number, offset: number, y: number) {
    if (!s.hunt) return
    let popped: Cache | undefined
    for (let i = Math.max(0, s.next - 1); i < s.gates.length; i++) {
      const c = s.gates[i].cache
      if (!c) continue
      const px = Math.round(c.x - offset),
        py = Math.round(c.y)
      if (px > width + 38) break
      if (c.guard && t - c.shot < 4) {
        ctx.beginPath()
        ctx.moveTo(PILOT_X + 10, y)
        ctx.lineTo(px, py)
        ctx.strokeStyle = red
        ctx.lineWidth = 4
        ctx.stroke()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = white
        ctx.stroke()
      }
      if (c.taken) {
        const dt = Math.max(0, t - c.taken)
        if (dt > 30 || !c.id) continue
        const hue = treasure(c.id).color
        if (!reduced && dt < 26) popped = c
        // Pick a side once using the bubble height, so a moving rider can't flip the prize.
        const f = reduced ? 1 : 1 - Math.max(0, 1 - dt / 10) ** 2
        const tx = px + (PILOT_X + 17 - px) * f
        const lift = s.mounted ? 58 : 44
        const ty = Math.min(211, Math.max(24, py + (y - py + (py < 80 ? lift : -lift)) * f))
        const size = Math.round(32 * Math.min(1, (31 - dt) / 8))
        rect(tx - size / 2 - 2, ty - size / 2 - 2, size + 4, size + 4, ink + 'db')
        // Keep the colour visible after the spray fades and with reduced motion.
        for (const side of [-1, 1]) {
          const edge = tx + (size / 2 + 1) * side
          rect(edge - 1, ty - size / 2, 3, size, hue)
          for (const d of [-1, 1]) rect(edge - (side > 0 ? 7 : 0), ty + (d * size) / 2 - 1, 8, 3, hue)
        }
        gem(c.id, tx, ty, size)
        continue
      }
      const bob = reduced ? 0 : Math.round(Math.sin(t * 0.11 + c.x * 0.03) * 2)
      ctx.drawImage(film, px - 19, py - 19 + bob)
      if (c.guard && c.hp > 0) {
        for (const d of [-1, 1]) {
          const cx = px + 18 * d
          rect(cx - 5, py - 10 + bob, 11, 21, ink)
          rect(cx - 4, py - 7 + bob, 9, 14, '#9464cd')
          rect(cx - 4, py - 4 + bob, 9, 8, ink)
          rect(cx - 3, py - 2 + bob, 7, 4, t - c.shot < 4 ? white : red)
          rect(cx - 2, py + 10 + bob, 5, 4 + (t % 4), '#ffab47')
        }
        rect(px - 11, py - 25 + bob, 22, 7, ink)
        rect(px - 9, py - 23 + bob, Math.ceil((18 * c.hp) / rule('guardHP')), 3, red)
      } else if (!reduced) {
        const a = t * 0.077,
          dx = px + Math.cos(a) * 16,
          dy = py + bob + Math.sin(a) * 16
        rect(dx - 3, dy, 7, 1, white)
        rect(dx, dy - 3, 1, 7, white)
      }
    }
    return popped
  }
  function droplets(c: Cache, t: number, offset: number) {
    if (c.id) splash(c.x - offset, c.y, Math.max(0, t - c.taken), treasure(c.id).color)
  }
  return { portal, draw, droplets }
}
