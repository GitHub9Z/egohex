import { browserCanvas, packedColor, pixelPath, type CanvasFactory } from './canvas'
import { JETS, jetRects, type Jet } from './jets'

// Some mini-game canvas implementations bridge every rect() to native code.
// Paint the small exhaust region into a reusable RGBA surface in one upload.
// The palette uses native byte order and the same layer order as the SVG art.
function pixelSurface(create: CanvasFactory, inks: string[]) {
  const width = 128,
    height = 144,
    top = 24,
    left = -8
  const canvas = create()
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  if (!ctx.createImageData || !ctx.putImageData) return
  const image = ctx.createImageData(width, height)
  const pixels = new Uint32Array(image.data.buffer, image.data.byteOffset, width * height)
  const palette = inks.map(packedColor)
  return (context: CanvasRenderingContext2D, paths: number[][], changed: boolean) => {
    if (changed) {
      pixels.fill(0)
      for (let i = 0; i < paths.length; i++) {
        const a = paths[i],
          color = palette[i]
        for (let j = 0; j < a.length; j += 4) {
          const x = a[j] - left,
            y = a[j + 1] - top,
            w = a[j + 2],
            h = a[j + 3]
          if (x < 0 || x + w > width || y < 0 || y + h > height) return false
          let at = y * width + x
          for (let row = 0; row < h; row++, at += width) pixels.fill(color, at, at + w)
        }
      }
      ctx.putImageData(image, 0, 0)
    }
    context.drawImage(canvas, left, top)
    return true
  }
}

export function plumeBrush(skin: Jet, create: CanvasFactory) {
  const inks = JETS[skin].inks
  let surface: ReturnType<typeof pixelSurface>
  let canBuffer = create !== browserCanvas
  let lastFrame = -1,
    lastPower = -1,
    lastWind = 0,
    lastStretch = 0
  let paths: number[][] = []
  let strokes: ReturnType<typeof pixelPath>[] = []
  return (ctx: CanvasRenderingContext2D, frame: number, power: number, wind: number, stretch: number) => {
    const changed = frame !== lastFrame || power !== lastPower || wind !== lastWind || stretch !== lastStretch
    if (changed) {
      paths = jetRects(skin, frame, power, wind, stretch, paths)
      lastFrame = frame
      lastPower = power
      lastWind = wind
      lastStretch = stretch
    }
    if (canBuffer) {
      try {
        surface ??= pixelSurface(create, inks)
        if (surface?.(ctx, paths, changed)) return
      } catch {
        // Older hosts sometimes expose the methods but throw on offscreen use.
      }
      canBuffer = false
      surface = undefined
    }
    if (changed || !strokes.length) strokes = paths.map(pixelPath)
    for (let i = 0; i < strokes.length; i++) {
      ctx.fillStyle = inks[i]
      strokes[i](ctx)
    }
  }
}
