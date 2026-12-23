// Mini-game runtimes supply native canvases without a DOM.
export type CanvasFactory = () => HTMLCanvasElement
export const browserCanvas: CanvasFactory = () => document.createElement('canvas')

// Shared geometry is a flat list of x, y, width, height. Only SVG consumers
// need path strings. The flight loop never serializes and reparses its exhaust.
export function svgPath(rects: readonly number[]) {
  let d = ''
  for (let i = 0; i < rects.length; i += 4) {
    const width = rects[i + 2]
    d += 'M' + rects[i] + ' ' + rects[i + 1] + 'h' + width + 'v' + rects[i + 3] + 'h-' + width + 'Z'
  }
  return d
}

export function pixelPath(rects: readonly number[]) {
  function trace(path: Pick<CanvasPath, 'rect'>) {
    for (let i = 0; i < rects.length; i += 4) path.rect(rects[i], rects[i + 1], rects[i + 2], rects[i + 3])
  }
  if (typeof Path2D === 'function') {
    const path = new Path2D()
    trace(path)
    return (ctx: CanvasRenderingContext2D) => ctx.fill(path)
  }
  return (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath()
    trace(ctx)
    ctx.fill()
  }
}
