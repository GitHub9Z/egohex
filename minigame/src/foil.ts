import { JETS } from '@/components/star-beast/jets'
import { plumeBrush } from '@/components/star-beast/plumeBrush'
import { pixelPath, type CanvasFactory } from '@/components/star-beast/canvas'
import { displayFamily } from './type'
import { wrapper, cardBack, face } from '@/components/star-beast/packArt'
import { RANKS } from '@/components/star-beast/rarityArt'
import { layers, printBeast } from '@/components/star-beast/pixelArt'
import type { BeastLook, Rarity } from '@/lib/starBeast'
import type { JetSet } from '@/lib/jetSets'
import type { PackId } from '@/lib/miniPacks'
import { type Paint, gold, paper, ink } from './paint'

export const tint = { N: '#b5c1ed', R: '#63dfff', SR: '#d591ff', SSR: gold }
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => 1 - (1 - clamp(x)) ** 3

export function rank(p: Paint, tier: Rarity, x: number, y: number, scale: number) {
  const lettering = RANKS[tier]
  const left = Math.round(x - (lettering.width * scale) / 2)
  for (const r of lettering.runs) p.fill(left + r.x * scale, y + r.y * scale, r.w * scale, scale, r.color)
}

export function dust(p: Paint, clock: number, x: number, y: number, color: string, force = 0) {
  const c = p.ctx
  c.save()
  c.translate(x, y)
  c.rotate(clock * 0.00012)
  for (let j = 0; j < 16; j++) {
    c.rotate(Math.PI / 8)
    c.fillStyle = color + (j % 2 ? '10' : '21')
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(610, 29)
    c.lineTo(610, -29)
    c.fill()
  }
  c.restore()
  for (let j = 0; j < 22 + Math.floor(force * 32); j++) {
    const t = (j * 0.618 + clock * 0.00038) % 1
    const a = j * 2.4 + 0.0002 * clock
    const radius = 55 + t * (98 + force * 136)
    c.globalAlpha = 4 * t * (1 - t)
    p.star(x + Math.cos(a) * radius, y + Math.sin(a) * radius * 0.87, 1 + (j % 4), j % 3 ? color : paper)
  }
  c.globalAlpha = 1
}

// Project the wrapper around its vertical axis. Each strip gets its own depth,
// highlight and height. This works in the native 2D canvas with no WebGL context.
function foil(p: Paint, img: HTMLCanvasElement, tilt: number, pull: number, open: number, phase: number) {
  const c = p.ctx
  function layer(start: number, end: number) {
    const cuts = 30
    const project = (u: number) => {
      const z = Math.sin(tilt) * u * 75 + Math.cos(3 * u) * 5 + Math.cos(u * 30)
      const k = 490 / (490 - z)
      return { x: u * 75 * Math.cos(tilt) * k, k }
    }
    let a = project(-1)
    for (let i = 0; i < cuts; i++) {
      const u = ((i + 1) * 2) / cuts - 1,
        b = project(u)
      const sy = img.height * start,
        sh = img.height * (end - start)
      const y = (start - 0.5) * 234 * a.k,
        h = (end - start) * 234 * a.k
      c.drawImage(img, (img.width * i) / cuts, sy, img.width / cuts, sh, a.x, y, b.x - a.x + 0.65, h + 0.25)
      const gloss = Math.max(0, 1 - Math.abs(u - phase) * 4)
      c.fillStyle = 'rgba(255,255,255,' + (gloss * 0.46 + (i % 7 === 0 ? 0.07 : 0)) + ')'
      c.fillRect(a.x, y, b.x - a.x + 0.5, h)
      a = b
    }
  }
  c.save()
  c.translate(0, open * 285)
  c.rotate(open * 0.23)
  layer(0.15, 1)
  c.restore()
  if (open < 1) {
    c.save()
    const dir = pull < 0 ? -1 : 1
    c.translate(dir * 195 * open + pull * 7, -95 - open * 150 - 12 * Math.abs(pull))
    c.rotate(0.19 * pull + dir * 0.64 * open)
    c.translate(0, 95)
    layer(0, 0.15)
    c.restore()
  }
}

export class AlbumArt {
  private bags = new Map<PackId, HTMLCanvasElement>()
  private reverse?: HTMLCanvasElement
  private face?: { item: JetSet; canvas: HTMLCanvasElement }
  private preview?: { key: string; paint: (c: CanvasRenderingContext2D, frame: number) => void }
  private portraits = new Map<string, HTMLCanvasElement>()
  constructor(readonly create: CanvasFactory) {}
  portrait(p: Paint, look: BeastLook, x: number, y: number, size: number, part?: 'head' | 'body' | 'back') {
    const key = part ? part + '-' + look[part] : look.head + '/' + look.body + '/' + look.back
    let img = this.portraits.get(key)
    if (!img) {
      img = this.create()
      img.width = img.height = 144
      printBeast(img.getContext('2d')!, look, 72, 69, 124, part)
      if (this.portraits.size >= 32) this.portraits.delete(this.portraits.keys().next().value!)
      this.portraits.set(key, img)
    }
    p.ctx.drawImage(img, x - size / 2, y - size / 2, size, size)
  }
  // Only the focused item animates. The small grid cells stay cached.
  testFire(p: Paint, look: BeastLook, x: number, y: number, width: number, ms: number, backOnly = false) {
    const key = backOnly ? look.back : [look.head, look.body, look.back].join('/')
    if (this.preview?.key !== key) {
      const parts = layers(look, backOnly ? 'back' : undefined).flatMap((l) =>
        l.runs.map((r) => ({ color: r.color, draw: pixelPath(r.rects) })),
      )
      const jet = JETS[look.back]
      const origin = (jet.ports[0] + jet.ports[jet.ports.length - 1]) / 2
      const plume = plumeBrush(look.back, this.create)
      this.preview = {
        key,
        paint(c, frame) {
          const power = 0.79 + 0.21 * Math.sin(frame * 0.053)
          c.save()
          c.translate(-origin, -35)
          plume(c, frame, power, backOnly ? 0 : 0.5, backOnly ? 1.77 : 1.08)
          for (const part of parts) {
            c.fillStyle = part.color
            part.draw(c)
          }
          c.restore()
        },
      }
    }
    const c = p.ctx
    c.save()
    const scale = Math.min(backOnly ? 1.45 : 1.3, width / 143)
    c.translate(x - (backOnly ? 28 : 10) * scale, y + (backOnly ? 0 : 2))
    c.scale(scale, scale)
    c.rotate(backOnly ? -1.25 : -0.53)
    this.preview.paint(c, Math.floor(ms * 0.03) * 2)
    c.restore()
  }
  drawBack(p: Paint, x: number, y: number, width: number, tier: JetSet['tier']) {
    const c = p.ctx,
      h = width * 1.38
    this.reverse ??= cardBack(this.create, displayFamily())
    c.save()
    c.imageSmoothingEnabled = true
    c.drawImage(this.reverse, x - width / 2, y - h / 2, width, h)
    c.restore()
    rank(p, tier, x, y + h / 2 - 29, Math.max(1, width / 68))
    p.text(tier, x, y + h / 2 - 16, 10, tint[tier], 'center', width - 8)
  }
  draw(
    p: Paint,
    x: number,
    y: number,
    t: number,
    pull: number,
    progress = 0,
    item?: JetSet,
    pack: PackId = 'standard',
  ) {
    const c = p.ctx,
      color = item ? tint[item.tier] : gold
    const peel = ease(progress / 0.4)
    const phase = clamp((progress - 0.3) / 0.48)
    const flip = phase * phase * (3 - 2 * phase)
    const flare = Math.sin(Math.PI * clamp((progress - 0.54) / 0.34))
    const isGold = item?.tier === 'SSR'
    dust(p, t, x, y, progress > 0.54 ? color : gold, flare * (isGold ? 1 : 0.5))
    if (flare > 0) {
      c.save()
      c.globalAlpha = flare * 0.45
      p.fill(0, 0, p.port.width, 360, isGold ? '#ffd439' : color)
      c.translate(x, y)
      for (let i = 0; i < 24; i++) {
        c.rotate(Math.PI / 12)
        p.fill(80 + 30 * flare, -1, 80 + (i % 4) * 17, 2, paper)
      }
      c.restore()
    }
    c.save()
    c.imageSmoothingEnabled = true
    c.translate(x, y + Math.sin(t * 0.003) * 4)
    if (item && peel > 0) {
      this.reverse ??= cardBack(this.create, displayFamily())
      if (this.face?.item !== item) this.face = { item, canvas: face(item, this.create, displayFamily()) }
      // A rigid card crosses edge-on exactly once. Draw the visible side at
      // positive width so text is upright and the texture never splits into seams.
      const turn = Math.cos(Math.PI * flip),
        depth = Math.sin(Math.PI * flip)
      const w = 139 + 25 * flip + flare * (isGold ? 19 : 10)
      const h = w * 1.38,
        span = w * Math.abs(turn),
        edge = depth * 4
      const img = turn < 0 ? this.face.canvas : this.reverse
      c.save()
      c.translate(0, -20 * Math.sin(Math.PI * peel) - 7 * depth)
      c.rotate((1 - peel) * -0.06 + 0.034 * depth)
      const side = turn > 0 ? 1 : -1
      const left = -span / 2 - (side * edge) / 2
      p.fill(side > 0 ? left + span : left - edge, -h / 2, edge, h, '#ffe990')
      if (span > 0.75) {
        c.drawImage(img, left, -h / 2, span, h)
        c.beginPath()
        c.rect(left, -h / 2, span, h)
        c.clip()
        p.fill(left, -h / 2, span, h, 'rgba(8,10,36,' + depth * 0.29 + ')')
        c.translate(left + span * (flip * 1.6 - 0.3), 0)
        c.transform(1, 0, -0.23, 1, 0, 0)
        p.fill(-18, -h / 2, 31, h, '#ffffff26')
        p.fill(18, -h / 2, 6, h, '#ffffff51')
      }
      c.restore()
    }
    if (peel < 1) {
      let bag = this.bags.get(pack)
      if (!bag) {
        bag = wrapper(this.create, displayFamily(), pack)
        this.bags.set(pack, bag)
      }
      c.rotate(-0.06 + Math.sin(t * 0.002) * 0.047)
      foil(p, bag, Math.sin(t * 0.0025) * 0.34 + pull * 0.29, pull, peel, ((t % 2500) / 2500) * 3 - 1.5)
    }
    c.restore()
    if (progress === 1 && isGold) {
      for (let i = 0; i < 7; i++) {
        const u = (t * 0.00067 + i / 7) % 1
        p.star(
          x + (i % 2 ? 1 : -1) * (81 + 4 * Math.sin(i)),
          y + 113 - u * 226,
          2 + 5 * Math.sin(u * Math.PI),
          gold,
        )
      }
    }
  }
}
export function nightSky(p: Paint, t: number) {
  const { ctx: c, width: w } = p.port
  p.fill(0, 0, w, 360, '#080c2ac7')
  for (let i = 0; i < 65; i++) {
    const x = (w * 4 + i * 79 - ((t * 0.017) % w)) % w,
      y = (37 * i) % 360
    if (i % 8 === 0) p.star(x, y, 1.8 + Math.sin(i + t * 0.002), '#a8caff')
    else p.fill(x, y, 1 + (i % 3), 1, i % 2 ? '#ffffff90' : '#4e78e6')
  }
  c.globalAlpha = 1
  p.fill(0, 0, w, 51, ink + 'c0')
}
