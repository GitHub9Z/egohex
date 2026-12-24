import { browserCanvas, type CanvasFactory } from './canvas'
import { RIDES, type Ride } from '@/lib/jetMounts'
import { Palette, Raster } from './mountKit'
import { kit, type Kit, type Mode, type Rig } from './mountRigs'
import { bike } from './mountBike'
import { mech } from './mountMech'
import { ray } from './mountRay'
import { drake } from './mountDrake'
import { gravity } from './mountGravity'
import { blink } from './mountBlink'

// Procedural species rigs. Each paints a shaded pixel raster per pose.
const RIGS: Record<Ride['model'], Rig> = { bike, mech, ray, drake, gravity, blink }
const kits = new Map<string, Kit>()
const rasters = new Map<number, Raster>()
const rigMode = (running: boolean, breathing: boolean): Mode => (running ? 'run' : breathing ? 'act' : 'fly')
// 18 distinct poses per 36-tick cycle: 30 fps in flight, which keeps the
// pixel-art timing and halves the poses to paint.
export const POSES = 18
const cycle = (tick: number) => (((Math.floor(tick) % 36) + 36) % 36) & ~1
// How far the saddle sinks (+) or rises in this pose. The rider moves with it.
export function saddleLift(ride: Ride, tick: number, running = false, breathing = false) {
  return RIGS[ride.model].lift(cycle(tick), rigMode(running, breathing))
}

export const MW = 168,
  MH = 100,
  SADDLE_Y = 62,
  NOSE = 70
export const dragonWidth = (ride: Ride) => MW + (ride.model === 'drake' ? 34 : 0)

// Every species is drawn around the same saddle point, so the rider sits in
// one place on a raptor, a turtle or a long dragon alike.
const frames = new Map<string, HTMLCanvasElement>()
export function mountFrame(
  ride: Ride,
  tick: number,
  running = false,
  breathing = false,
  createCanvas = browserCanvas,
) {
  const frame = cycle(tick)
  const key = [ride.id, frame, +running, +breathing].join('/')
  const cached = frames.get(key)
  if (cached) return cached
  const canvas = createCanvas()
  canvas.width = dragonWidth(ride)
  canvas.height = MH
  const c = canvas.getContext('2d')!
  c.translate(canvas.width - NOSE, SADDLE_Y)
  drawPose(ride, frame, running, breathing, (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  })
  // Hosts without pose sheets keep three full cycles, the same bound as the
  // sheets. A single cycle would evict on every frame once walking and
  // breathing alternate.
  const limit = createCanvas === browserCanvas ? 180 : 108
  if (frames.size >= limit) frames.delete(frames.keys().next().value!)
  frames.set(key, canvas)
  return canvas
}

type PaintRect = (x: number, y: number, w: number, h: number, color: string) => void
// Paint one pose as merged runs around the saddle origin.
function drawPose(ride: Ride, frame: number, running: boolean, breathing: boolean, paint: PaintRect) {
  const width = dragonWidth(ride)
  let r = rasters.get(width)
  if (!r) rasters.set(width, (r = new Raster(width, MH, width - NOSE, SADDLE_Y)))
  let k = kits.get(ride.id)
  if (!k) kits.set(ride.id, (k = kit(new Palette(), ride)))
  r.clear(k.p)
  RIGS[ride.model].draw(k, r, frame, rigMode(running, breathing), RIDES.filter((m) => m.model === ride.model).indexOf(ride))
  r.polish()
  const ox = width - NOSE
  r.emit((x, y, w, h, color) => paint(x - ox, y - SADDLE_Y, w, h, color))
}

// One lazy 6 x 3 sheet per animation replaces 18 independent native canvases.
// Build only the poses actually seen. Walking and breathing use separate sheets.
// Poses are filled straight into their cell: ImageData uploads stall some hosts.
function poseSheet(ride: Ride, create: CanvasFactory, running: boolean, breathing: boolean) {
  const width = dragonWidth(ride)
  const sheet = create()
  sheet.width = width * 6
  sheet.height = MH * (POSES / 6)
  const c = sheet.getContext('2d')!
  const ready = new Uint8Array(POSES)
  let left = POSES
  function paint(cell: number) {
    const sx = (cell % 6) * width,
      sy = Math.floor(cell / 6) * MH
    let ink = ''
    // Clip to the cell like the standalone pose canvas, so limbs never bleed
    // into a neighbouring pose. Translucent auras land on a clear cell.
    drawPose(ride, cell * 2, running, breathing, (x, y, w, h, color) => {
      x += width - NOSE
      y += SADDLE_Y
      const l = Math.max(0, x),
        r = Math.min(width, x + w),
        t = Math.max(0, y),
        b = Math.min(MH, y + h)
      if (r <= l || b <= t) return
      if (color !== ink) c.fillStyle = ink = color
      c.fillRect(sx + l, sy + t, r - l, b - t)
    })
    ready[cell] = 1
    left--
  }
  function draw(target: CanvasRenderingContext2D, frame: number, cachedOnly = false) {
    const cell = frame >> 1
    if (!ready[cell]) {
      if (cachedOnly) return
      paint(cell)
    }
    target.drawImage(sheet, (cell % 6) * width, Math.floor(cell / 6) * MH, width, MH, NOSE - width, -SADDLE_Y, width, MH)
  }
  // Paint up to `budget` missing poses. True once the sheet is complete.
  draw.warm = (budget: number) => {
    for (let cell = 0; cell < POSES && budget > 0 && left > 0; cell++)
      if (!ready[cell]) {
        paint(cell)
        budget--
      }
    return left === 0
  }
  return draw
}
const atlases = new WeakMap<CanvasFactory, Map<string, ReturnType<typeof poseSheet>>>()
const unsupported = new WeakSet<CanvasFactory>()
function atlas(ride: Ride, running: boolean, breathing: boolean, create: CanvasFactory) {
  let cache = atlases.get(create)
  if (!cache) {
    cache = new Map()
    atlases.set(create, cache)
  }
  const key = ride.id + '/' + Number(running) + '/' + Number(breathing)
  let draw = cache.get(key)
  if (!draw) {
    draw = poseSheet(ride, create, running, breathing)
    // At most four sheets (under 6 MiB, including long dragons).
    if (cache.size >= 4) cache.delete(cache.keys().next().value!)
    cache.set(key, draw)
  }
  return draw
}
// Paint at most `budget` missing poses of a sheet ahead of time, so a mount
// that is about to appear does not build its poses on the frames it is seen.
export function prewarmMount(ride: Ride, running: boolean, breathing: boolean, create: CanvasFactory, budget = 1) {
  if (create === browserCanvas || unsupported.has(create)) return true
  try {
    return atlas(ride, running, breathing, create).warm(budget)
  } catch {
    atlases.get(create)?.clear()
    unsupported.add(create)
    return true
  }
}
export function paintMount(
  target: CanvasRenderingContext2D,
  ride: Ride,
  tick: number,
  running: boolean,
  breathing: boolean,
  create: CanvasFactory,
  // Draw only a pose that is already painted, for extra copies like afterimages.
  cachedOnly = false,
) {
  if (create !== browserCanvas && !unsupported.has(create)) {
    try {
      atlas(ride, running, breathing, create)(target, cycle(tick), cachedOnly)
      return
    } catch {
      // Some older hosts refuse large offscreen canvases. Keep the direct painter.
      atlases.get(create)?.clear()
      unsupported.add(create)
    }
  }
  if (cachedOnly && !frames.has([ride.id, cycle(tick), +running, +breathing].join('/'))) return
  const frame = mountFrame(ride, tick, running, breathing, create)
  target.drawImage(frame, NOSE - frame.width, -SADDLE_Y)
}
