import { EXIT_SPAN, EXIT_ALERT, exitOpen } from '@/lib/jetLoot'
import { METRE, PILOT_X, type Run } from '@/lib/jetRun'
import { treasure, type TreasureId } from '@/lib/treasures'
import { pixels, ink } from './treasureArt'

const teal = '#49ffcd',
  white = '#fffce3',
  red = '#ff4073'
export function lootArt(ctx: CanvasRenderingContext2D) {
  const icons = new Map<TreasureId, HTMLCanvasElement>()
  function rect(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function gem(id: TreasureId, x: number, y: number, size: number) {
    let icon = icons.get(id)
    if (!icon) {
      icon = document.createElement('canvas')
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
    if (!h || h.exit - s.meters > EXIT_ALERT + 30) return
    const end = (h.exit + EXIT_SPAN) * METRE + PILOT_X - offset
    const start = end - EXIT_SPAN * METRE
    // The two lit arches mark the exact bounds of the usable extraction corridor.
    rect(start, 0, end - start, 228, '#36ffd11b')
    for (const x of [start, end]) {
      if (x < -23 || x > width + 23) continue
      rect(x - 3, 1, 7, 224, '#173a5877')
      rect(x - 1, 1, 3, 224, '#74ffdfaa')
      for (const y of [0, 211]) {
        rect(x - 20, y, 40, 16, ink)
        rect(x - 16, y + 2, 32, 11, '#157e87')
        rect(x - 13, y + 3, 26, 5, teal)
        rect(x - 10, y + 3, 20, 2, white)
      }
      for (let j = 0; j < 11; j++) {
        const y = 17 + ((j * 19 + Math.floor(t * 1.7)) % 188)
        rect(x - 4, y, 9, 3, white)
      }
    }
    if (exitOpen(h, s.meters)) {
      for (let i = 0; i < 13; i++) {
        const x = (i * 67 + Math.floor(t * 1.9)) % width
        rect(x, 3, 26, 2, teal)
        rect(x, 224, 26, 2, teal)
      }
    }
  }
  function draw(s: Run, t: number, width: number, offset: number, y: number) {
    if (!s.hunt) return
    for (let i = Math.max(0, s.next - 1); i < s.gates.length; i++) {
      const c = s.gates[i].cache
      if (!c) continue
      const px = Math.round(c.x - offset)
      if (px > width + 30) break
      const py = c.y
      const color = treasure(c.id).color
      if (c.guard && t - c.shot < 4) {
        ctx.beginPath()
        ctx.moveTo(PILOT_X + 10, y)
        ctx.lineTo(px, py)
        ctx.strokeStyle = '#fa4066'
        ctx.lineWidth = 4
        ctx.stroke()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = white
        ctx.stroke()
      }
      if (c.taken) {
        const dt = Math.max(0, t - c.taken)
        if (dt > 22) continue
        for (let k = 0; k < 12; k++) {
          const a = (k * Math.PI) / 6
          rect(px + Math.cos(a) * dt * 1.7, py + Math.sin(a) * dt * 1.7, 3, 3, k % 2 ? color : white)
        }
        if (dt < 16)
          gem(c.id, px + ((PILOT_X - px) * dt) / 16, py + ((y - py) * dt) / 16 - Math.sin(dt / 5) * 15, 19)
      } else if (c.guard) {
        const bob = Math.round(Math.sin(t * 0.16) * 2)
        for (const d of [-1, 1]) {
          rect(px + 14 * d - 5, py - 5 + bob, 11, 11, ink)
          rect(px + 14 * d - 4, py - 3 + bob, 9, 5, '#846cd0')
          rect(px + 14 * d - 2, py + 5 + bob, 5, 4 + (t % 5), '#ff9955')
          rect(px + 14 * d - 7, py - 8 + bob, 15, 2, ink)
        }
        rect(px - 10, py - 9, 20, 18, ink)
        rect(px - 8, py - 11, 16, 23, ink)
        rect(px - 8, py - 8, 16, 13, t - c.shot < 4 ? white : '#9b436b')
        rect(px - 9, py - 4, 18, 7, ink)
        rect(px - 7, py - 2, 13, 3, red)
        rect(px - 4, py - 2, 4, 3, white)
        rect(px - 4, py + 5, 8, 4, color)
        rect(px - 10, py - 19, 20, 6, ink)
        for (let j = 0; j < c.hp; j++) rect(px - 8 + 6 * j, py - 17, 4, 2, red)
      } else {
        const phase = Math.round(Math.cos(t * 0.1) * 2)
        rect(px - 13, py - 10 + phase, 26, 21, '#21143aca')
        rect(px - 10, py - 13 + phase, 20, 27, '#21143aca')
        gem(c.id, px, py + phase, 22)
        for (const a of [-1, 1])
          for (const b of [-1, 1]) {
            rect(px + 14 * a, py + 11 * b + phase, 2, 5 * b, color)
            rect(px + 15 * a, py + 14 * b + phase, -6 * a, 2, color)
          }
        if (Math.floor(t / 8) % 3 !== 0) {
          rect(px - 16, py - 10 + phase, 9, 1, white)
          rect(px - 12, py - 14 + phase, 1, 9, white)
        }
      }
    }
  }
  return { portal, draw }
}
