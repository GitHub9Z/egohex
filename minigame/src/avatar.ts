import { blue, cyan, ink, lavender, type Paint } from './paint'

export type ImageHost = { createImage?(): HTMLImageElement }

// Host images cannot be shared between the game canvas and the friend data context.
export class Portraits {
  private cache = new Map<string, HTMLImageElement | null>()
  constructor(
    private host: ImageHost,
    private repaint?: () => void,
  ) {}
  clear() {
    this.cache.clear()
  }
  preload(url?: string) {
    if (url) this.load(url)
  }
  private load(url: string) {
    if (this.cache.has(url)) return this.cache.get(url)
    if (!this.host.createImage || !/^https:\/\//i.test(url)) return
    if (this.cache.size >= 32) this.cache.delete(this.cache.keys().next().value!)
    this.cache.set(url, null)
    try {
      const image = this.host.createImage()
      image.onload = () => {
        if (!this.cache.has(url)) return
        this.cache.set(url, image)
        this.repaint?.()
      }
      image.onerror = () => {
        /* Keep a failed entry, never request again every frame. */
      }
      image.src = url
    } catch {
      /* Display the pilot icon on older hosts. */
    }
  }
  draw(p: Paint, url: string | undefined, x: number, y: number, size: number) {
    this.paint(p.ctx, url, x, y, size)
  }
  paint(c: CanvasRenderingContext2D, url: string | undefined, x: number, y: number, size: number) {
    const image = url && this.load(url)
    const r = size / 2
    const box = (left: number, top: number, w: number, h: number, color: string, cut: number) => {
      c.fillStyle = color
      c.fillRect(left + cut, top, w - 2 * cut, h)
      c.fillRect(left, top + cut, w, h - 2 * cut)
    }
    box(x - r, y - r, size, size, url ? cyan : blue, 3)
    box(x - r + 1, y - r + 1, size - 2, size - 2, ink, 3)
    if (image) {
      c.save()
      c.imageSmoothingEnabled = true
      try {
        c.drawImage(image, x - r + 2, y - r + 2, size - 4, size - 4)
      } catch {
        this.cache.set(url!, null)
      }
      c.restore()
    } else {
      box(x - size * 0.15, y - size * 0.29, size * 0.3, size * 0.3, lavender, 1)
      box(x - size * 0.27, y + size * 0.05, size * 0.54, size * 0.22, lavender, 2)
    }
  }
}
export const shortName = (name: string, n = 8) => {
  const chars = Array.from(name)
  return chars.length > n ? chars.slice(0, n - 1).join('') + '…' : name
}
