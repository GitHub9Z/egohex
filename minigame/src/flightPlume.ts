import { pixelPath, type CanvasFactory } from '@/components/star-beast/canvas'
import { ENGINES } from '@/components/star-beast/jetEngines'
import { JETS, jetRects, type Jet } from '@/components/star-beast/jets'

const width = 96,
  height = 112,
  columns = 6
const nozzleY = 35,
  baseWind = 0.05,
  stretch = 2.14

// Keep only the equipped engine. Bake one pose per lobby frame so holding the
// screen never requires a continuous stream of CPU pixel uploads to WeChat.
export function flightPlume(skin: Jet, create: CanvasFactory) {
  const { ports, inks } = JETS[skin]
  const origin = (ports[0] + ports[ports.length - 1]) / 2
  const period = ENGINES[skin].beat + 25
  const count = Math.ceil(period / 2)
  const sheet = create()
  sheet.width = columns * width
  sheet.height = Math.ceil(count / columns) * height
  const pen = sheet.getContext('2d')!
  const ready = new Uint8Array(count)
  let next = 0
  let paths: number[][] = []
  function paint(index: number) {
    paths = jetRects(skin, index * 2, 1, baseWind, stretch, paths)
    pen.save()
    pen.translate((index % columns) * width, Math.floor(index / columns) * height - nozzleY)
    for (let i = 0; i < paths.length; i++) {
      pen.fillStyle = inks[i]
      pixelPath(paths[i])(pen)
    }
    pen.restore()
    ready[index] = 1
  }
  function warm() {
    while (next < count && ready[next]) next++
    if (next < count) paint(next++)
  }
  function draw(ctx: CanvasRenderingContext2D, frame: number, power: number, wind: number) {
    const i = Math.floor((Math.max(0, frame) % period) / 2)
    if (!ready[i]) paint(i)
    // The same thrust curve as jetRects, anchored at the nozzle. The flame
    // leans and expands every display frame even between two animation poses.
    const sx = 0.64 + 0.36 * power
    const sy = 0.23 + 0.77 * power
    const shear = (0.32 + wind) * sy - (0.32 + baseWind) * sx
    ctx.save()
    ctx.transform(sx, 0, shear, sy, origin * (1 - sx), nozzleY)
    ctx.drawImage(
      sheet, (i % columns) * width, Math.floor(i / columns) * height,
      width, height, 0, 0, width, height,
    )
    ctx.restore()
  }
  return { skin, draw, warm }
}
