import { browserCanvas } from './canvas'
import type { BeastLook } from '@/lib/starBeast'
import { landscape } from './landscapes'

// Pixel tiles are painted at two samples per world cell, then only blitted during flight.
export function skyway(scene: BeastLook['scene'], createCanvas = browserCanvas) {
  const day = scene === 'polar'
  let seed = 750731
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * n)
  }
  function tile(width: number, draw: (c: CanvasRenderingContext2D) => void) {
    const el = createCanvas()
    el.width = width * 2
    el.height = 480
    const c = el.getContext('2d')!
    c.scale(2, 2)
    c.imageSmoothingEnabled = false
    draw(c)
    return el
  }
  function fill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(Math.round(x * 2) / 2, Math.round(y * 2) / 2, w, h)
  }
  const sky = tile(512, (c) => {
    if (!day) {
      c.drawImage(landscape(scene,createCanvas), 0, 0, 512, 240)
      return
    }
    const gradient = c.createLinearGradient(0, 0, 0, 205)
    ;['#3440af', '#337dec', '#38bff6', '#88e4ff', '#ffeabd', '#ffaf9f'].forEach((v, i) =>
      gradient.addColorStop(i / 5, v),
    )
    c.fillStyle = gradient
    c.fillRect(0, 0, 512, 240)
    for (let i = 0; i < 190; i++) fill(c, rand(512), rand(91), 0.5 + rand(2) * 0.5, 0.5, '#ecffffa1')
    for (let i = 0; i < 140; i++) fill(c, rand(492), 100 + rand(74), 5 + rand(25), 0.5, '#ffffff30')
  })
  // Other maps use their own landscape and foreground only.
  const daylight = (width: number, draw: (c: CanvasRenderingContext2D) => void) => day && tile(width, draw)
  const sun = daylight(88, (c) => {
    for (const [radius, color] of [
      [43, '#ffebaa16'],
      [33, '#fffaa224'],
      [27, '#fff1bd50'],
      [23, '#fff8ca'],
    ] as const) {
      for (let j = -radius; j <= radius; j++) {
        const half = Math.round(Math.sqrt(radius ** 2 - j ** 2))
        fill(c, 44 - half, 87 + j, half * 2, 1, color)
      }
    }
  })
  const clouds = daylight(620, (c) => {
    for (let i = 0; i < 14; i++) {
      const x = 12 + rand(435),
        y = 46 + rand(115)
      const w = 52 + rand(94)
      for (let j = 0; j < w; j += 2) {
        const a = j / w
        const h = Math.round(
          (0.4 + Math.sin(a * 11) * 0.15 + Math.sin(a * 16) * 0.17 + Math.sin(a * 33) * 0.05) *
            Math.sin(a * Math.PI) *
            w *
            0.26,
        )
        const foot = Math.round(Math.sin(a * 6) * 1.5)
        fill(c, x + j, y - h, 2, h + foot + 1, '#f7fcff')
        if (h > 3) fill(c, x + j, y - h * 0.66, 2, Math.floor(h * 0.66) + foot + 1, '#c0e8ff')
        if (h > 8) fill(c, x + j, y - h * 0.38, 2, Math.round(h * 0.38) + foot + 1, '#97cdfb')
      }
      for (let j = 0; j < 6; j++) fill(c, x + rand(w), y + rand(10), 5 + rand(26), 0.5, '#fffde0')
    }
  })
  const hills = daylight(640, (c) => {
    for (let layer = 0; layer < 2; layer++) {
      for (let x = 0; x < 640; x++) {
        const a = (x / 640) * Math.PI * 2
        const y =
          Math.round(
            168 +
              22 * layer +
              Math.cos(a * 4 + layer * 12) * 14 +
              Math.sin(9 * a) * 7 +
              Math.cos(21 * a) * 3 +
              Math.sin(a * 49) * 2,
          ) + rand(2)
        fill(c, x, y, 1, 240 - y, layer ? '#4775b9' : '#759bce')
        if (x % 5 < 2) fill(c, x, y, 1, 5 + rand(14), layer ? '#548bd0' : '#8cb7dd')
      }
      for (let j = 0; j < 56; j++) {
        const x = rand(622),
          w = 4 + rand(10),
          y = 146 + rand(54) + 18 * layer
        fill(c, x, y, w, 238 - y, layer ? '#4161a1' : '#739ace')
        fill(c, x + 1, y - 3, w - 2, 3, layer ? '#5086c3' : '#8db1de')
        fill(c, x, y, 1.5, 238 - y, '#94cff5')
        if (j % 3) fill(c, x + 3, y - 12, 1, 12, '#88b5d5')
        for (let k = y + 3; k < 230; k += 4) fill(c, x + 3, k, w - 4, 1, rand(5) ? '#31539388' : '#ffd18f')
      }
    }
  })
  const islands = daylight(764, (c) => {
    for (const [cx, y, w] of [
      [92, 179, 49],
      [307, 151, 29],
      [489, 190, 65],
      [686, 126, 31],
    ]) {
      for (let j = -w; j < w; j++) {
        const h =
          Math.round(
            Math.sqrt(1 - (j / w) ** 2) * (w * 0.72 + Math.sin(j * 0.32) * 5 + Math.cos(j * 0.61) * 4),
          ) + rand(5)
        const top = y + Math.round(2 * (j / w) ** 2) + rand(2)
        fill(c, cx + j, top, 1, h, '#353d7e')
        fill(c, cx + j, top, 1, Math.floor(h * (0.4 + 0.22 * Math.sin(j * 0.38))), '#5562a0')
        fill(c, cx + j, top, 1, rand(8) + 4, '#1f797f')
        fill(c, cx + j, top, 1, rand(5) + 2, '#24b590')
        fill(c, cx + j, top - 1, 1, 2 + rand(2), '#89e796')
        if (j % 9 === 0) fill(c, cx + j, top + 6, 1.5, 6 + rand(16), '#147e7e')
      }
      const x = cx - w * 0.5
      for (let i = 0; i < 6; i++) {
        fill(c, x + i, y + 2, 1, 60, ['#74caff', '#aeebff', '#e2faff'][i % 3])
        for (let n = 0; n < 4; n++) fill(c, x + i, y + rand(53), 1, 3, '#fff')
      }
      for (let i = 0; i < 7; i++) {
        const u = cx + rand(w) - w / 2,
          h = 9 + rand(20)
        fill(c, u, y - h, 1, h, '#404c75')
        for (let a = 0; a < h - 3; a++) {
          const half = Math.round(((a % 7) + a * 0.3) * 0.5)
          fill(c, u - half, y - h + a, half * 2 + 1, 1, '#1d8491')
          fill(c, u - half, y - h + a, half + 0.5, 1, '#3cc48b')
        }
      }
      fill(c, cx + 9, y - 31, 5, 30, '#f3ecd4')
      fill(c, cx + 12, y - 30, 2, 29, '#8490ac')
      for (let i = 0; i < 3; i++) fill(c, cx + 9, y - 9 - i * 7, 5, 3, '#e66a51')
      fill(c, cx + 7, y - 32, 9, 5, '#313c67')
      fill(c, cx + 8, y - 31, 6, 3, '#ffeb92')
      fill(c, cx + 11, y - 41, 1, 9, '#30446c')
      fill(c, cx + 12, y - 41, 8, 4, '#ff6542')
    }
  })
  // Near silhouettes move independently of the distant scene and the track.
  const foreground = day
    ? null
    : tile(512, (c) => {
        const port = scene === 'prism',
          ice = scene === 'tide'
        const dark = port ? '#22174ec9' : ice ? '#20488899' : '#401334a8'
        const edge = port ? '#ef7dff' : ice ? '#a5ffff' : '#ff8949'
        for (let x = 0; x < 512; x += 8) {
          const h = Math.round(19 + Math.sin(x / 28) * 9 + rand(12))
          if (port) {
            fill(c, x, 230 - h, 8, h, dark)
            for (let y = 233 - h; y < 228; y += 4) if (rand(3)) fill(c, x + 2, y, rand(4) + 1, 1, edge)
            if (!rand(4)) {
              fill(c, x + 2, 218 - h, 1, 12, dark)
              fill(c, x + 2, 218 - h, 1, 2, edge)
            }
          } else {
            for (let j = 0; j < 8; j++) {
              const top = 230 - h + j * 2
              fill(c, x + j, top, 1, 230 - top, dark)
              fill(c, x + j, top, 1, 2, edge)
            }
          }
        }
      })
  function strip(
    c: CanvasRenderingContext2D,
    img: HTMLCanvasElement,
    offset: number,
    width: number,
    top: number,
    height: number,
    mirror = false,
  ) {
    const w = img.width / 2
    for (let i = Math.floor(offset / w); i * w - offset < width; i++) {
      // Crop in whole world cells. Preserve the fractional camera translation,
      // but avoid blending the transparent margins and offscreen tile repeats.
      const x = i * w - offset
      const left = Math.max(0, Math.floor(-x))
      const right = Math.min(w, Math.ceil(width - x))
      const span = right - left
      if (span <= 0) continue
      const flip = mirror && i % 2
      if (flip) {
        c.save()
        c.translate(x + w, 0)
        c.scale(-1, 1)
      }
      const start = flip ? w - right : left
      c.drawImage(img, start * 2, top * 2, span * 2, height * 2, flip ? start : x + start, top, span, height)
      if (flip) c.restore()
    }
  }
  return (c: CanvasRenderingContext2D, width: number, offset: number) => {
    strip(c, sky, offset * 0.036, width, 0, 240, true)
    if (foreground) {
      strip(c, foreground, offset * 0.3, width, 160, 80)
      for (let i = 0; i < 28; i++) {
        const span = width + 18
        const x = (((i * 79 - offset * (0.16 + (i % 3) * 0.1)) % span) + span) % span
        const y = (i * 37 + (scene === 'rift' ? -1 : 1) * offset * 0.05) % 220
        fill(c, x, (y + 220) % 220, 1, scene === 'prism' ? 5 : 1.5, scene === 'rift' ? '#ffb06a' : '#f4ffff8c')
      }
    }
    if (sun && clouds && hills && islands) {
      c.drawImage(sun, 0, 88, 176, 174, Math.round(width * 0.68) - 44, 30, 88, 87)
      c.globalAlpha = 0.87
      strip(c, clouds, offset * 0.095, width, 0, 174)
      c.globalAlpha = 1
      strip(c, hills, offset * 0.18, width, 90, 150)
      strip(c, islands, offset * 0.32, width, 56, 184)
    }
  }
}
