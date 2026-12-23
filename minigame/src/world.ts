import type { CanvasFactory } from '@/components/star-beast/canvas'
import { runArt } from '@/components/star-beast/runArt'
import { pilotArt } from '@/components/star-beast/pilotArt'
import { skyway } from '@/components/star-beast/skyway'
import type { Ride } from '@/lib/jetMounts'
import { HEIGHT as WORLD_HEIGHT, newRun, TRACKS } from '@/lib/jetRun'
import type { Portraits } from './avatar'
import { stationSprites } from './station'
import { flightPlume } from './flightPlume'
import { skyline } from './port'
import { HEIGHT } from './host'
import { chest, runeSprites, type Paint } from './paint'
import { activeRide, equippedLook } from '@/lib/miniGame'
import type { BeastLook } from '@/lib/starBeast'
import type { Game } from './game'

export const HUD = 52
export const CONTROL_HEIGHT = 48
export class World {
  private background?: ReturnType<typeof skyway>
  private map?: BeastLook['scene']
  private actor?: ReturnType<typeof pilotArt>
  private outfit: string | number = -1
  private preview = newRun(1)
  private renderer?: ReturnType<typeof runArt>
  private target?: CanvasRenderingContext2D
  private plume?: ReturnType<typeof flightPlume>
  private key = ''
  private drawStation: ReturnType<typeof stationSprites>
  readonly rune: ReturnType<typeof runeSprites>
  constructor(
    private createCanvas: CanvasFactory,
    private portraits: Portraits,
  ) {
    this.drawStation = stationSprites(createCanvas)
    this.rune = runeSprites(createCanvas)
  }
  private exhaust(skin: BeastLook['back']) {
    if (this.plume?.skin !== skin) {
      this.renderer = undefined
      this.plume = flightPlume(skin, this.createCanvas)
    }
    return this.plume
  }
  sky(p: Paint, g: Game) {
    const scene = g.screen === 'login' ? 'prism' : (g.profile.album.scene ?? TRACKS[g.track].scene)
    if (!this.background || this.map !== scene) {
      this.renderer = undefined
      this.map = scene
      this.background = skyway(scene, this.createCanvas)
    }
    const c = p.ctx
    c.save()
    c.scale(HEIGHT / WORLD_HEIGHT, HEIGHT / WORLD_HEIGHT)
    this.background(c, (p.port.width * WORLD_HEIGHT) / HEIGHT, g.elapsed * 0.048)
    if (g.screen === 'home')
      skyline(
        c,
        (p.port.width * WORLD_HEIGHT) / HEIGHT,
        g.elapsed * 0.048,
        g.offlineLots,
        true,
        undefined,
        this.drawStation,
      )
    c.restore()
  }
  hero(p: Paint, g: Game, x: number, y: number, zoom: number, ride: Ride, mounted = true) {
    const outfit = g.profile.album.worn ?? 0
    if (!this.actor || this.outfit !== outfit) {
      this.outfit = outfit
      const look = equippedLook(g.profile)
      this.actor = pilotArt(p.ctx, look, this.createCanvas, this.exhaust(look.back).draw)
    }
    if (g.screen === 'home' || g.screen === 'login') this.plume?.warm()
    const t = g.elapsed * 0.047 + 1
    const c = p.ctx
    c.save()
    c.translate(x, y + Math.sin(t / 10) * 5)
    c.scale(zoom, zoom)
    this.preview.model = ride.model
    this.preview.mounted = mounted
    this.actor.pilot(this.preview, ride, 0, 0, t, 0, false, t)
    c.restore()
  }
  flight(p: Paint, g: Game) {
    const s = g.run
    const { width } = p.port
    const flightHeight = HEIGHT - HUD - CONTROL_HEIGHT - p.port.bottom
    const ctx = p.ctx
    const worldWidth = Math.round((width * WORLD_HEIGHT) / flightHeight)
    const key = [s.track, flightHeight, g.profile.album.scene, g.profile.album.worn ?? 0, width].join('/')
    if (!this.renderer || this.target !== ctx || this.key !== key) {
      const look = { ...equippedLook(g.profile), scene: g.profile.album.scene ?? TRACKS[s.track].scene }
      const sky =
        this.map === look.scene && this.background ? this.background : skyway(look.scene, this.createCanvas)
      this.renderer = runArt({ ctx, worldWidth }, look, {
        createCanvas: this.createCanvas,
        plume: this.exhaust(look.back).draw,
        sky: (c, w, offset) => {
          sky(c, w, offset)
          if (g.loadout) skyline(c, w, offset, g.loadout.buildings, false, this.portraits, this.drawStation)
        },
        card: (x, y, id, t) => this.rune(ctx, x, y + Math.sin(t / 10) * 2, id),
        bonus: (x, y, t) => chest(ctx, x, y + Math.sin(t / 10) * 2),
      })
      this.target = ctx
      this.key = key
    }
    const ride = activeRide(g.profile, s.model)
    // Match the original world-to-screen transform without the full-frame
    // offscreen pass and texture copy. Do not let particles bleed into the HUD.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, HUD, width, flightHeight)
    ctx.clip()
    ctx.translate(0, HUD)
    ctx.scale(width / worldWidth, flightHeight / WORLD_HEIGHT)
    this.renderer.draw(s, g.input.thrust || s.tapped === s.tick, 0, g.fall, ride, g.alpha)
    ctx.restore()
  }
}
