import { browserCanvas, type CanvasFactory } from './canvas'
import { RANKS } from './rarityArt'
import { setLook, type JetSet } from '@/lib/jetSets'
import { packById, type PackId } from '@/lib/miniPacks'
import { EXHIBIT, printBeast } from './pixelArt'

type Paint = CanvasRenderingContext2D
export type Motion = {
  tear: number
  direction: number
  open: number
  lift: number
  flip: number
  x: number
  y: number
  clock: number
}
export type PackView = { render: (frame: Motion) => void; dispose: () => void }
export type Prints = ReturnType<typeof packPrints>
const black = '#171522',
  yellow = '#ffdc08'
const inks = { N: '#c9c9c9', R: '#59d4ff', SR: '#c890ff', SSR: '#ffce40' }

function surface(h: number, create: CanvasFactory = browserCanvas) {
  const canvas = create()
  const scale = create === browserCanvas ? 1 : 0.5
  canvas.width = 768 * scale
  canvas.height = h * scale
  const c = canvas.getContext('2d')!
  c.scale(scale, scale)
  return { ctx: c, canvas }
}
function block(ctx: Paint, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}
function label(
  ctx: Paint,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  font = 'EgoPixel, monospace',
) {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.font = size + 'px ' + font
  ctx.fillText(text, x, y)
}
function checks(ctx: Paint, y: number, size: number, color: string) {
  for (let x = 0; x < 768; x += size) block(ctx, x, y + ((x / size) % 2) * size, size, size, color)
}
function star(ctx: Paint, x: number, y: number, s: number, color: string) {
  for (const [i, w] of [1, 1, 3, 7, 3, 1, 1].entries())
    block(ctx, x - (s * w) / 2, y + (i - 3) * s, s * w, s, color)
}
function burst(ctx: Paint, x: number, y: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  for (let i = 0; i < 24; i++) {
    ctx.rotate(Math.PI / 12)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(1400, -90)
    ctx.lineTo(1400, 90)
    ctx.fill()
  }
  ctx.restore()
}
export function wrapper(create: CanvasFactory = browserCanvas, font?: string, pack: PackId = 'standard') {
  const { ctx, canvas } = surface(1200, create)
  const style = packById(pack)
  const tooth = pack === 'standard' ? '#464450' : style.band,
    toothLight = pack === 'standard' ? '#8d8a8d' : style.accent,
    toothDark = pack === 'standard' ? '#100f18' : style.ink
  block(ctx, 0, 0, 768, 1200, style.bg)
  burst(ctx, 384, 698, style.glow)
  for (const x of [0, 722]) {
    block(ctx, x, 0, 46, 1200, style.band)
    block(ctx, x + 14, 0, 7, 1200, style.ink)
    block(ctx, x + 26, 0, 6, 1200, style.accent)
  }
  if (pack === 'stardust') {
    for (let x = 18; x < 768; x += 48) {
      star(ctx, x, 240, 4, style.ink)
      star(ctx, x + 18, 1000, 3, style.ink)
    }
  } else if (pack === 'starlight') {
    for (let x = 16; x < 768; x += 56) {
      block(ctx, x, 224, 28, 5, style.ink)
      block(ctx, x + 20, 1008, 28, 5, style.ink)
    }
  } else {
    checks(ctx, 198, pack === 'legend' ? 28 : 24, style.ink)
    checks(ctx, 1020, pack === 'legend' ? 28 : 24, style.ink)
  }
  for (const y of [0, 1080]) {
    block(ctx, 0, y, 768, 120, style.ink)
    for (let x = 0; x < 768; x += 12) {
      block(ctx, x, y, 6, 120, tooth)
      block(ctx, x + 6, y, 2, 120, toothLight)
      block(ctx, x + 8, y, 2, 120, toothDark)
    }
    block(ctx, 0, y, 768, 5, style.accent)
    block(ctx, 0, y + 111, 768, 7, style.band)
  }
  block(ctx, 0, 117, 768, 82, style.ink)
  for (let x = 12; x < 768; x += 38) block(ctx, x, 171, 22, 4, style.bg)
  label(ctx, '◂  ◂   T E A R     H E R E   ▸  ▸', 384, 146, 29, style.bg, font)
  if (pack === 'myth') {
    block(ctx, 0, 0, 768, 12, style.accent)
    block(ctx, 0, 1188, 768, 12, style.accent)
  }
  const native = create !== browserCanvas
  const title = native ? '小喷友' : 'EGOHEX'
  label(ctx, title, 384, 359, 153, style.accent, font)
  label(ctx, title, 382, 348, 153, style.ink, font)
  block(ctx, 190, 428, 388, 45, style.ink)
  label(ctx, 'J E T   P A L', 384, 452, 25, style.bg, font)
  for (const [x, y, size] of [
    [151, 535, 9],
    [633, 649, 8],
    [107, 757, 7],
    [608, 832, 11],
  ])
    star(ctx, x, y, size, style.ink)
  for (const [x, y] of [
    [134, 607],
    [641, 529],
    [170, 842],
    [566, 659],
  ])
    star(ctx, x, y, 7, style.accent)
  printBeast(ctx, EXHIBIT[0], 406, 705, 436)
  label(ctx, style.name.split('').join(' '), 384, 953, 63, style.ink, font)
  return canvas
}
export function cardBack(create: CanvasFactory = browserCanvas, font?: string) {
  const { ctx: c, canvas } = surface(1060, create)
  block(c, 0, 0, 768, 1060, black)
  block(c, 20, 20, 728, 1020, yellow)
  block(c, 30, 30, 708, 1000, black)
  checks(c, 74, 24, yellow)
  checks(c, 935, 24, yellow)
  for (let i = 0; i < 100; i++)
    star(c, 56 + ((i * 137) % 648), 157 + ((i * i * 17) % 742), (i % 4) + 1, '#494454')
  star(c, 384, 515, 60, yellow)
  star(c, 384, 515, 31, '#fff0a9')
  label(c, create === browserCanvas ? 'EGOHEX' : '小喷友', 384, 817, 96, yellow, font)
  return canvas
}
export function face(card: JetSet, create: CanvasFactory = browserCanvas, font?: string) {
  const { ctx: c, canvas } = surface(1060, create)
  const tint = inks[card.tier]
  block(c, 0, 0, 768, 1060, black)
  block(c, 14, 14, 740, 1032, tint)
  block(c, 27, 27, 714, 1006, black)
  c.save()
  c.beginPath()
  c.rect(40, 40, 688, 980)
  c.clip()
  block(c, 40, 40, 688, 980, tint)
  burst(c, 384, 450, '#ffffff39')
  checks(c, 142, 16, black)
  for (const { x, y, w, color } of RANKS[card.tier].runs) block(c, 51 + x * 9, 42 + y * 9, w * 9, 9, color)
  label(c, create === browserCanvas ? 'EGOHEX' : '小喷友', 575, 97, 48, black, font)
  for (const [x, y, z] of [
    [130, 275, 9],
    [604, 351, 12],
    [161, 605, 8],
    [591, 662, 8],
  ])
    star(c, x, y, z, '#fff')
  const look = setLook(card)
  printBeast(c, look, 384, 461, 455)
  block(c, 40, 747, 688, 190, black)
  label(c, '#' + card.id, 384, 843, Math.min(104, 1040 / (card.id.length + 1)), '#fff', font)
  for (const x of [94, 674]) star(c, x, 839, 6, tint)
  label(c, 'J E T   P A L', 384, 980, 36, black, font)
  c.restore()
  return canvas
}
export function packPrints(card: JetSet) {
  return { gold: card.tier === 'SSR', bag: wrapper(), front: face(card), back: cardBack() }
}

// In embedded browsers without WebGL2, preserve both gestures and the same
// frame positions. Work on a separate canvas so a lost GPU context can recover.
export function canvasView(canvas: HTMLCanvasElement, art: Prints): PackView {
  canvas.width = 720
  canvas.height = 1000
  const ctx = canvas.getContext('2d')!
  return {
    render({ tear, direction, open, lift, flip, x, y }) {
      ctx.clearRect(0, 0, 720, 1000)
      ctx.save()
      ctx.translate(360, 500 + y * 8)
      ctx.rotate(x * 0.08)
      const angle = flip * Math.PI
      const up = 530 * lift
      ctx.save()
      const width = 390 * (1 + 0.19 * flip + (art.gold ? 0.14 * Math.sin(Math.PI * flip ** 4) : 0))
      ctx.translate(0, -103 * open - 75 * lift + 178 * flip)
      ctx.scale(Math.max(0.012, Math.abs(Math.cos(angle))), 1)
      ctx.drawImage(flip > 0.5 ? art.front : art.back, -width / 2, -width * 0.69, width, width * 1.38)
      ctx.restore()
      const top = -352 + open * 145 + up + flip * 510
      ctx.drawImage(art.bag, 0, 175, 768, 1025, -225, top + 103, 450, 600)
      ctx.save()
      if (open === 1) ctx.globalAlpha = 0
      ctx.translate(direction * open * 580, top - tear * 45 - open * 280)
      ctx.rotate(tear * direction * 0.23)
      ctx.drawImage(art.bag, 0, 0, 768, 175, -225, 0, 450, 104)
      ctx.restore()
      ctx.restore()
    },
    dispose() {
      ctx.clearRect(0, 0, 720, 1000)
    },
  }
}
