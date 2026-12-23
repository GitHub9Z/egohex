import { uiFont, scoreFont } from './type'
import type { CanvasFactory } from '@/components/star-beast/canvas'
import type { TreasureId } from '@/lib/treasures'
import type { Icon, sprites } from './icons'
import type { Viewport } from './host'

export const ink = '#0d1030',
  night = '#1a204a',
  blue = '#343e76',
  cyan = '#55f6e1',
  gold = '#ffd457',
  paper = '#fff9e9',
  lavender = '#b5c1ed',
  rose = '#ff7680'
type Hit = { x: number; y: number; w: number; h: number; action: () => void }
const counterColors = {
  distance: ['#cfffff', '#3296d5'],
  spark: ['#ffe875', '#e6601c'],
  pickup: ['#ffffff', '#ff9e35'],
} as const
type Face = 'body' | 'title' | 'action' | keyof typeof counterColors
export class Paint {
  readonly ctx: CanvasRenderingContext2D
  readonly hits: Hit[] = []
  icon(name: Icon, x: number, y: number, size = 28) {
    this.sprite(this.ctx, name, x, y, size)
  }
  constructor(
    readonly port: Viewport,
    private sprite: ReturnType<typeof sprites>,
  ) {
    this.ctx = port.ctx
  }
  zone(x: number, y: number, w: number, h: number, action: () => void) {
    this.hits.push({ x, y, w, h, action })
  }
  fill(x: number, y: number, w: number, h: number, color: string) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, w, h)
  }
  // Stepped edges stay crisp on the small canvas without roundRect support.
  box(x: number, y: number, w: number, h: number, color: string, cut = 4) {
    this.fill(x + cut, y, w - 2 * cut, h, color)
    this.fill(x, y + cut, cut, h - 2 * cut, color)
    this.fill(x + w - cut, y + cut, cut, h - 2 * cut, color)
  }
  panel(x: number, y: number, w: number, h: number, color = night, edge = blue) {
    this.box(x - 3, y - 3, w + 6, h + 10, ink, 7)
    this.box(x, y, w, h, edge, 5)
    this.box(x + 2, y + 2, w - 4, h - 4, color, 4)
  }
  text(
    label: string,
    x: number,
    y: number,
    size = 14,
    color = paper,
    align: CanvasTextAlign = 'center',
    limit = 0,
    face: Face = 'body',
  ) {
    const c = this.ctx
    const display = face === 'title' || face === 'action'
    const score = display || face === 'body' ? null : counterColors[face]
    c.font = score ? scoreFont(size) : uiFont(size)
    c.textAlign = align
    c.textBaseline = 'middle'
    const width = limit ? c.measureText(label).width : 0
    const scale = limit > 0 && width > limit ? limit / width : 1
    const skew = score ? 0.158 : display ? 0.075 : 0
    const transform = scale !== 1 || skew !== 0
    if (transform) {
      c.save()
      // Anchor the shear and horizontal fit to the label, not the canvas origin.
      c.transform(scale, 0, -skew, 1, (1 - scale) * x + skew * y, 0)
    }
    if (score) {
      const edge = Math.max(1, Math.round(size * 0.085))
      c.fillStyle = '#090720'
      c.fillText(label, x, y + edge + 1)
      c.fillStyle = score[1]
      c.fillText(label, x, y + edge)
      color = score[0]
    } else if (display) {
      const action = face === 'action'
      const step = size >= 22 ? 2 : 1
      const accent = action
        ? '#fff0a4'
        : color === '#fff7b7'
          ? '#ff8722'
          : color === gold
            ? '#b54c21'
            : color === cyan
              ? '#147996'
              : '#5274b9'
      if (!action) {
        c.lineJoin = 'round'
        c.lineWidth = Math.max(3, size * 0.18)
        c.strokeStyle = ink
        c.strokeText(label, x, y + step + 1)
        c.strokeText(label, x, y)
      }
      c.fillStyle = accent
      c.fillText(label, x, y + step)
      c.fillStyle = color
      c.fillText(label, x + size * (action ? 0.045 : 0.032), y)
    }
    c.fillStyle = color
    c.fillText(label, x, y)
    if (transform) c.restore()
  }
  score(
    label: string,
    x: number,
    y: number,
    size: number,
    face: keyof typeof counterColors,
    limit: number,
    align: CanvasTextAlign = 'left',
  ) {
    this.text(label, x, y, size, paper, align, limit, face)
  }
  title(
    label: string,
    x: number,
    y: number,
    size: number,
    color = gold,
    limit = 0,
    align: CanvasTextAlign = 'center',
  ) {
    this.text(label, x, y, size, color, align, limit, 'title')
  }
  button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string | { icon: Icon; text?: string },
    action: () => void,
    color = blue,
    size = 14,
  ) {
    const bright = color === cyan || color === gold
    this.box(x - 2, y - 2, w + 4, h + 7, ink, 5)
    this.box(x, y, w, h + 2, bright ? (color === gold ? '#e4723b' : '#148d97') : '#222960')
    this.box(x, y, w, h - 2, color)
    this.fill(x + 5, y, w - 10, 2, bright ? '#fff9e9a8' : '#ffffff32')
    const text = typeof label === 'string' ? label : label.text
    const icon = typeof label === 'string' ? undefined : label.icon
    const middle = y + h / 2 - 1
    const iconSize = Math.min(h + 1, w, text ? 32 : 44)
    if (icon && !text) this.icon(icon, x + w / 2, middle, iconSize)
    else if (text) {
      const shift = icon ? iconSize * 0.45 : 0
      if (icon) {
        this.ctx.font = uiFont(size)
        const tw = Math.min(w - 2 * shift - 9, this.ctx.measureText(text).width)
        this.icon(icon, x + w / 2 - tw / 2 - 3, middle, iconSize)
      }
      this.text(
        text,
        x + w / 2 + shift,
        middle,
        size,
        bright ? ink : paper,
        'center',
        w - 2 * shift - 9,
        bright && size >= 16 ? 'action' : 'body',
      )
    }
    this.zone(x - 2, y - 2, w + 4, h + 6, action)
  }
  relic(id: TreasureId, x: number, y: number, scale = 1) {
    this.sprite(this.ctx, `relic.${id}`, x, y, 18 * scale)
  }
  star(x: number, y: number, r: number, color = gold) {
    this.fill(x - r, y - 1, r * 2, 2, color)
    this.fill(x - 1, y - r, 2, r * 2, color)
    this.fill(x - 2, y - 2, 4, 4, paper)
  }
}

export function runeSprites(create: CanvasFactory) {
  const sheet = create()
  sheet.width = 112
  sheet.height = 28
  const pen = sheet.getContext('2d')!
  for (let i = 0; i < 4; i++) rune(pen, i * 28 + 14, 14, i === 3 ? null : i)
  return (ctx: CanvasRenderingContext2D, x: number, y: number, quality: number | null) =>
    ctx.drawImage(sheet, (quality ?? 3) * 28, 0, 28, 28, Math.round(x) - 14, Math.round(y) - 14, 28, 28)
}

function rune(c: CanvasRenderingContext2D, x: number, y: number, quality: number | null) {
  const tint = quality === null ? '#9dfff7' : [lavender, cyan, gold][quality]
  const rect = (dx: number, dy: number, w: number, h: number, fill: string) => {
    c.fillStyle = fill
    c.fillRect(Math.round(x) + dx, Math.round(y) + dy, w, h)
  }
  for (let i = -6; i <= 6; i++) {
    const d = 6 - Math.abs(i)
    rect(-d * 2 - 1, i * 2 - 1, 4 * d + 2, 2, ink)
    if (d) rect(-d * 2 + 1, i * 2 - 1, d * 4 - 2, 2, i < 0 ? tint : quality === 2 ? '#ed8025' : '#467fd6')
    if (d > 1) rect(3 - d * 2, i * 2 - 1, d * 4 - 6, 2, '#433486')
  }
  rect(-1, -6, 2, 12, tint)
  rect(-5, -1, 10, 2, tint)
  rect(-2, -2, 4, 4, paper)
  if (quality !== null) for (let i = 0; i <= quality; i++) rect(i * 5 - quality * 2 - 2, 11, 4, 2, tint)
}

export function chest(c: CanvasRenderingContext2D, x: number, y: number) {
  const rect = (i: number, j: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x + i, y + j, w, h)
  }
  rect(-14, -10, 28, 22, ink)
  rect(-11, -13, 22, 3, ink)
  rect(-12, -8, 24, 18, '#e1553c')
  rect(-10, -10, 20, 5, gold)
  rect(-12, -6, 24, 2, paper)
  rect(-12, -2, 24, 3, ink)
  rect(-10, 1, 3, 9, gold)
  rect(7, 1, 3, 9, gold)
  rect(-4, -4, 8, 9, gold)
  rect(-1, -1, 2, 4, ink)
}

// Pixel lettering for 小喷友, drawn as a single three-layer arcade marquee.
const titleStrokes = [
  [
    [6, 0, 2, 13],
    [4, 12, 3, 2],
    [2, 4, 2, 4],
    [1, 7, 2, 3],
    [0, 9, 2, 2],
    [10, 4, 2, 3],
    [11, 6, 2, 3],
    [12, 8, 2, 3],
  ],
  [
    [0, 2, 4, 2],
    [0, 3, 1.5, 9],
    [3, 3, 1.5, 9],
    [0, 9, 4, 2],
    [5, 1, 9, 1.5],
    [9, 0, 1.5, 4],
    [5, 4, 9, 1.5],
    [6, 3, 1.5, 4],
    [12, 3, 1.5, 4],
    [5, 7, 9, 1.5],
    [5, 8, 1.5, 4],
    [12.5, 8, 1.5, 4],
    [9, 9, 1.5, 3],
    [7, 11, 2.5, 2],
    [5, 12.5, 2.5, 1.5],
    [10, 11, 2, 2],
    [12, 12.5, 2, 1.5],
  ],
  [
    [0, 2, 14, 2],
    [5, 0, 2, 5],
    [4, 4, 2, 4],
    [3, 7, 2, 3],
    [2, 9, 2, 3],
    [0, 11, 2.5, 2],
    [4, 5.5, 9, 2],
    [11, 7, 2, 2],
    [10, 8, 2, 2],
    [8, 9, 3, 2],
    [6, 8, 2, 2],
    [7, 10, 3, 2],
    [5, 11, 3, 2],
    [3, 12.5, 3, 1.5],
    [10, 11, 2, 2],
    [11, 12, 3, 2],
  ],
]
export function logo(p: Paint, x: number, y: number, scale: number) {
  const c = p.ctx
  c.save()
  c.translate(x, y)
  c.transform(scale, 0, -0.13 * scale, scale, 0, 0)
  for (const [offset, border, color] of [
    [1.6, 1.2, ink],
    [0, 1, ink],
    [0.8, 0, '#eb6a39'],
    [0, 0, paper],
  ] as const) {
    titleStrokes.forEach((strokes, i) => {
      for (const [u, v, w, h] of strokes)
        p.fill(
          (i - 1) * 17 - 7 + u - border,
          v + offset - border,
          w + 2 * border,
          h + 2 * border,
          color === paper && i === 1 ? gold : color,
        )
    })
  }
  c.restore()
}
