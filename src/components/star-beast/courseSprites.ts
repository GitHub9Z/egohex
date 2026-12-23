import type { CanvasFactory } from './canvas'

const ink = '#1b193b',
  white = '#fffde1',
  amber = '#ffcf43'

// One small, code-painted atlas. Coins have five distinct widths, and the
// scrolling electric wave is transformed between the exact collision endpoints.
export function courseSprites(ctx: CanvasRenderingContext2D, create: CanvasFactory) {
  const sheet = create()
  sheet.width = 96
  const railY = 276
  sheet.height = railY + 11
  const pen = sheet.getContext('2d')!
  function rect(x: number, y: number, w: number, h: number, color: string) {
    pen.fillStyle = color
    pen.fillRect(x, y, w, h)
  }
  for (let w = 1; w <= 5; w++) {
    const x = w * 16 - 8,
      y = 8
    // Octagonal coin with a slightly offset rim on the turning edge.
    const top = Math.max(1, w - 2)
    rect(x - w - 1, y - 2, 2 * w + 3, 6, '#813332')
    rect(x - w, y - 4, 2 * w + 1, 10, '#813332')
    rect(x - top, y - 5, top * 2 + 1, 12, '#813332')
    rect(x - w, y - 2, 2 * w + 1, 5, '#ef7409')
    rect(x - w + 1, y - 3, 2 * w - 1, 8, '#f9910d')
    rect(x - top, y - 4, top * 2 + 1, 9, amber)
    rect(x - top, y - 4, top * 2 + 1, 2, '#fff68d')
    rect(x - w + 1, y - 2, 1, 4, white)
    if (w > 2) {
      rect(x - top + 1, y - 2, top * 2 - 1, 6, '#ea7007')
      rect(x, y - 2, 1, 5, '#fff799')
      rect(x - 1, y, 3, 1, white)
    }
  }
  for (let i = 0; i < 2; i++) {
    pen.save()
    pen.translate(12 + i * 24, 28)
    for (let j = -9; j <= 9; j++) {
      const w = Math.min(9, 14 - Math.abs(j))
      rect(-w, j, w * 2 + 1, 1, ink)
      if (Math.abs(j) < 8) rect(2 - w, j, w * 2 - 3, 1, j < 0 ? '#ed3f53' : '#982d59')
      if (Math.abs(j) < 6) rect(4 - w, j, w * 2 - 7, 1, '#361d49')
    }
    rect(-3, -3, 7, 7, '#ff6c2a')
    rect(-2, -2, 5, 5, i ? white : amber)
    rect(-5, -7, 9, 1, '#ffc579')
    rect(-7, -4, 1, 5, '#ff9163')
    pen.restore()
  }
  const period = 14
  for (let y = 0; y < 272; y++) {
    const x = 88 + Math.round(Math.sin((y * 2 * Math.PI) / period) * 1.9)
    rect(x - 1, y, 3, 3, '#ffef6a')
    rect(x, y, 2, 2, white)
  }
  // The rail repeats every 44 world units. Keep two repeats below the arc.
  rect(0, railY, 88, 11, ink)
  rect(0, railY + 1, 88, 2, '#efecff')
  rect(0, railY + 3, 88, 3, '#9382cb')
  for (const x of [0, 44]) {
    rect(x, railY + 1, 3, 5, '#4a3e76')
    rect(x + 6, railY + 8, 17, 2, '#51497e')
    for (let n = 0; n < 3; n++) rect(x + 28 + 4 * n, railY + 7, 2, 3, '#41fffc')
  }
  return {
    rail(offset: number, width: number) {
      for (let x = -Math.round(offset % 44); x < width; x += 88)
        ctx.drawImage(sheet, 0, railY, 88, 11, x, 229, 88, 11)
    },
    coin(x: number, y: number, w: number) {
      ctx.drawImage(sheet, (w - 1) * 16, 0, 16, 16, Math.round(x) - 8, Math.round(y) - 8, 16, 16)
    },
    emitter(x: number, y: number, t: number) {
      ctx.drawImage(
        sheet,
        Math.floor(t / 5) % 3 ? 24 : 0,
        16,
        24,
        24,
        Math.round(x) - 12,
        Math.round(y) - 12,
        24,
        24,
      )
    },
    arc(x: number, y: number, dx: number, dy: number, half: number, t: number) {
      const length = half * 2
      ctx.save()
      ctx.translate(x, y)
      ctx.transform(dy / half, -dx / half, dx / half, dy / half, 0, 0)
      ctx.fillStyle = '#f0245099'
      ctx.fillRect(-5, -half, 10, length)
      ctx.fillStyle = '#bf164b'
      ctx.fillRect(-3, -half, 7, length)
      ctx.fillStyle = '#ff4f24'
      ctx.fillRect(-2, -half, 5, length)
      const phase = Math.floor(t * 0.33)
      const src = period + (Math.round((phase * period) / (2 * Math.PI)) % period)
      for (let j = 0; j < length; j += 238) {
        const h = Math.min(length - j, 238)
        ctx.drawImage(sheet, 80, src, 16, h, -8, j - half, 16, h)
      }
      ctx.restore()
    },
  }
}
