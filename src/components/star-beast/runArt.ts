import { CHARGE, FLOOR, HEIGHT, PILOT_X, type Run } from '@/lib/jetRun'
import type { BeastLook } from '@/lib/starBeast'
import { JETS, jetPaths } from './jets'
import { landscape } from './landscapes'
import { layers } from './pixelArt'

const ink = '#1b193b'
const white = '#fffde1'
const cyan = '#41fffc'
const amber = '#ffcf43'

// World units use the same grid as the simulation. Two device pixels per
// unit preserve small details like the helmet shine when the pilot banks.
export function runArt(canvas: HTMLCanvasElement, look: BeastLook) {
  const ctx = canvas.getContext('2d')!
  const bg = landscape(look.scene)
  const jet = JETS[look.back]
  const parts = layers(look).map(({ layer, runs }) => ({
    layer,
    paths: runs.map((r) => ({ color: r.color, path: new Path2D(r.d) })),
  }))
  let width = 0
  function resize() {
    width = Math.round((HEIGHT * canvas.clientWidth) / Math.max(1, canvas.clientHeight))
    canvas.width = width * 2
    canvas.height = HEIGHT * 2
    ctx.scale(2, 2)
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
  function arrow(x: number, y: number, c: string) {
    for (let i = 0; i <= 4; i++) rect(x + 4 - i, y - i, 3, i * 2 + 1, c)
    for (let i = 1; i <= 4; i++) rect(x + 4 - i, y - i + 1, 1, i * 2 - 1, ink)
  }
  function scenery(offset: number, t: number) {
    // Mirror alternate tiles to keep the horizon continuous on every skin.
    const tile = 428
    const pan = offset * 0.085 + Math.max(0, (tile - width) * 0.6)
    for (let i = Math.floor(pan / tile); i * tile - pan <= width; i++) {
      ctx.save()
      ctx.translate(Math.round(i * tile - pan) + (i % 2 ? tile : 0), 0)
      if (i % 2) ctx.scale(-1, 1)
      ctx.drawImage(bg, 0, 0, tile, HEIGHT)
      ctx.restore()
    }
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
  function pylon(x: number, y: number, flip: boolean, t: number) {
    ctx.save()
    ctx.translate(x, y)
    if (flip) ctx.scale(1, -1)
    const length = flip ? y : HEIGHT - y
    rect(-8, 5, 16, length, ink)
    rect(-6, 6, 12, length, '#423061')
    rect(-4, 6, 8, length, '#bc2450')
    rect(-2, 6, 4, length, '#ff6554')
    rect(-1, 6, 2, length, '#fff0bf')
    for (let i = 24; i < length; i += 16) {
      rect(-7, i, 3, 7, '#73619b')
      rect(5, i, 2, 7, '#937bad')
      rect(-3, i, 6, 3, ((t / 6) | 0) % 3 ? '#ff9461' : white)
    }
    // Stepped red bumper, illuminated lip and striped safety collar.
    rect(-9, 0, 18, 20, ink)
    rect(-12, 3, 24, 13, ink)
    rect(-10, 5, 20, 9, '#963155')
    rect(-7, 2, 14, 4, '#ff665a')
    rect(-10, 5, 18, 6, '#ff665a')
    rect(-8, 5, 3, 6, '#ffa273')
    rect(-6, 2, 12, 2, white)
    rect(-4, 6, 8, 4, ink)
    rect(-3, 7, 6, 2, ((t / 9) | 0) % 2 ? '#ffdf49' : white)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) rect(-7 + i * 5 + j, 15 + j, 3, 1, amber)
    ctx.restore()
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
  let lastFlame = ''
  let plume: Path2D[] = []
  function draw(s: Run, thrust: boolean, idle = 0, aftermath = 0) {
    if (!width) resize()
    const t = s.tick + idle + aftermath
    const x = idle ? Math.round(width * 0.265) : PILOT_X
    const y = idle ? 130 + Math.round(4 * Math.sin(t * 0.065)) : Math.round(s.y)
    const offset = s.scroll
    scenery(offset, t)
    for (let i = Math.max(0, s.next - 1); i < s.gates.length; i++) {
      const g = s.gates[i]
      const gx = idle ? Math.round(width * 0.856) : Math.round(g.x - offset)
      if (gx > width + 14) break
      const gy = idle ? 132 : g.y
      if (!g.broken) {
        pylon(gx, gy - g.gap, true, t)
        pylon(gx, gy + g.gap, false, t)
        if (!g.picked && s.charge < CHARGE) gem(gx, gy, t)
        if (idle) {
          for (let j = 0; j < 3; j++)
            arrow(Math.round((x + gx) / 2) - 9 + j * 11, gy, ((t / 10) | 0) % 3 === j ? amber : white)
          break
        }
      }
    }
    const shield = s.charge === CHARGE
    if (shield) ring(x, y, 22 + Math.round(Math.sin(t * 0.12)), cyan)
    const power = idle ? 0.8 : thrust ? 1 : 0.16
    if (idle || thrust || s.y < FLOOR) {
      for (let i = 0; i < 12; i++) {
        const d = (t + i * 13) % 33
        const size = d < 12 ? 3 : 1
        rect(
          x - 10 - d * (idle ? 2 : 1.4),
          y + (idle ? 28 : 13) + d * power * 0.43 + ((i * 7) % 9) - 5,
          size,
          size,
          jet.colors[i % 4],
        )
      }
    }
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(idle ? -0.08 : s.crashed ? -0.4 : s.vy * 0.0015)
    const scale = idle ? 1.48 : 0.86
    ctx.scale(-scale, scale)
    ctx.translate(-18, -22)
    if (idle || thrust || s.y < FLOOR) {
      const key = Math.floor(t / 4) + '-' + power
      if (lastFlame !== key) {
        plume = jetPaths(look.back, Math.floor(t / 4), power, idle ? 0.43 : 1).map((d) => new Path2D(d))
        lastFlame = key
      }
      plume.forEach((path, i) => {
        ctx.fillStyle = jet.colors[i]
        ctx.fill(path)
      })
    }
    for (const { layer, paths } of parts) {
      ctx.save()
      if (layer.startsWith('foot')) {
        const stride =
          (layer === 'foot-r' ? 1 : -1) *
          Math.round(Math.sin(t * (s.y === FLOOR ? 0.5 : 0.15)) * (s.y === FLOOR ? 3 : 1))
        ctx.translate(stride, Math.min(0, stride))
      }
      for (const p of paths) {
        ctx.fillStyle = p.color
        ctx.fill(p.path)
      }
      ctx.restore()
    }
    ctx.restore()
    burst(x, y, s.tick - s.pickup + aftermath, cyan)
    burst(x, y, s.tick - s.hit + aftermath, '#a391ff')
    if (s.crashed) burst(x, y, aftermath, '#ff7734')
  }
  return { draw, resize }
}
