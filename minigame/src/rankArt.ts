import type { CanvasFactory } from '@/components/star-beast/canvas'
import { landscape } from '@/components/star-beast/landscapes'
import { pilotArt } from '@/components/star-beast/pilotArt'
import { type Ride } from '@/lib/jetMounts'
import { newRun } from '@/lib/jetRun'
import { type StationStyle } from '@/lib/miniPort'
import { level } from '@/lib/miniPerks'
import { pieceTiers } from '@/lib/miniShowcase'
import type { BeastLook } from '@/lib/starBeast'
import { showStations } from './station'
import type { Paint } from './paint'

export function outfitTier(look: BeastLook) {
  return pieceTiers(look).reduce((a, b) => (level[a] >= level[b] ? a : b))
}

// The friend canvas and the public leaderboard share the same framing. Buildings
// stay behind the dragon, and never affect the size of the rider.
export class RankArt {
  private actor?: ReturnType<typeof pilotArt>
  private look?: BeastLook
  private run = newRun(1)
  constructor(private create: CanvasFactory) {}
  draw(
    p: Paint,
    look: BeastLook,
    ride: Ride,
    stations: StationStyle[] | undefined,
    x: number,
    y: number,
    w: number,
    h: number,
    clock: number,
  ) {
    const c = p.ctx
    if (!this.actor || this.look !== look) {
      this.actor = pilotArt(c, look, this.create)
      this.look = look
    }
    const mid = x + w / 2
    const t = 31 + clock * 0.042
    c.save()
    c.beginPath()
    c.rect(x, y, w, h)
    c.clip()
    const span = Math.max(w, (h * 16) / 9)
    c.drawImage(
      landscape(look.scene, this.create),
      mid - span / 2,
      y + (h - (span * 9) / 16) / 2,
      span,
      (span * 9) / 16,
    )
    c.save()
    c.globalAlpha *= 0.76
    showStations(p, stations, x + w * 0.135, x + w * 0.865, y + h - 24, Math.min(0.86, w / 330), clock)
    c.restore()
    p.fill(x, y, w, h, '#0b10364d')
    const long = ride.model === 'drake'
    c.translate(mid + w * (long ? 0.11 : 0.045), y + h * 0.67 + Math.sin(t * 0.095) * 2)
    const zoom = Math.min(h / 111, w / (long ? 235 : 202), 1.25)
    c.scale(zoom, zoom)
    this.run.model = ride.model
    this.run.mounted = true
    this.actor.pilot(this.run, ride, 0, 0, t, 0, false, t)
    c.restore()
  }
}
