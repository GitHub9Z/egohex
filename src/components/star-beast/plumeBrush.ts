import { browserCanvas, pixelPath, type CanvasFactory } from './canvas'
import { JETS, jetRects, type Jet } from './jets'

// Mini-game hosts bridge every canvas call to native code and stall on
// ImageData uploads. Repaint the exhaust into a small offscreen sprite with
// ordinary fills once per two ticks (30 Hz), then draw it as a single image.
const HOLD = 2
// Holds every engine at full rush, either wind and both album stretches with
// a margin. A plume that still overflows falls back to vector paths.
const LEFT = -8,
  TOP = 24,
  WIDTH = 128,
  HEIGHT = 144

function sprite(create: CanvasFactory, inks: readonly string[]) {
  const canvas = create()
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const pen = canvas.getContext('2d')!
  // A translucent ink is filled as one path so overlapping rows keep a single
  // coat, as in the vector art. Opaque inks can overwrite rect by rect.
  const union = inks.map((ink) => ink.length > 7)
  return {
    paint(paths: number[][]) {
      for (const rects of paths)
        for (let j = 0; j < rects.length; j += 4) {
          const x = rects[j] - LEFT,
            y = rects[j + 1] - TOP
          if (x < 0 || y < 0 || x + rects[j + 2] > WIDTH || y + rects[j + 3] > HEIGHT) return false
        }
      pen.clearRect(0, 0, WIDTH, HEIGHT)
      for (let i = 0; i < paths.length; i++) {
        const rects = paths[i]
        if (!rects.length) continue
        pen.fillStyle = inks[i]
        if (union[i]) {
          pen.beginPath()
          for (let j = 0; j < rects.length; j += 4)
            pen.rect(rects[j] - LEFT, rects[j + 1] - TOP, rects[j + 2], rects[j + 3])
          pen.fill()
        } else
          for (let j = 0; j < rects.length; j += 4)
            pen.fillRect(rects[j] - LEFT, rects[j + 1] - TOP, rects[j + 2], rects[j + 3])
      }
      return true
    },
    draw(ctx: CanvasRenderingContext2D) {
      ctx.drawImage(canvas, LEFT, TOP)
    },
  }
}

export function plumeBrush(skin: Jet, create: CanvasFactory) {
  const inks = JETS[skin].inks
  let surface: ReturnType<typeof sprite> | undefined
  let canBuffer = create !== browserCanvas
  let painted = false
  let lastFrame = NaN,
    lastPower = NaN,
    lastWind = NaN,
    lastStretch = NaN
  let paths: number[][] = []
  let strokes: ReturnType<typeof pixelPath>[] = []
  return (ctx: CanvasRenderingContext2D, frame: number, power: number, wind: number, stretch: number) => {
    // The sprite samples thrust and wind at each repaint. Browser vector
    // paths are cheap and still follow every change.
    const time = canBuffer ? Math.floor(frame / HOLD) * HOLD : frame
    const changed =
      time !== lastFrame ||
      stretch !== lastStretch ||
      (!canBuffer && (power !== lastPower || wind !== lastWind))
    if (changed) {
      paths = jetRects(skin, time, power, wind, stretch, paths)
      lastFrame = time
      lastPower = power
      lastWind = wind
      lastStretch = stretch
    }
    if (canBuffer) {
      try {
        surface ??= sprite(create, inks)
        if (changed) painted = surface.paint(paths)
        if (painted) return surface.draw(ctx)
      } catch {
        // Some older hosts refuse extra offscreen canvases.
        canBuffer = false
        surface = undefined
      }
    }
    if (changed || !strokes.length) strokes = paths.map(pixelPath)
    for (let i = 0; i < strokes.length; i++) {
      ctx.fillStyle = inks[i]
      strokes[i](ctx)
    }
  }
}
