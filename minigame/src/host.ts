import type { FontHost } from './type'
import type { Sound } from './game'
import type { CanvasFactory } from '@/components/star-beast/canvas'

interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}
interface WindowInfo {
  windowWidth: number
  windowHeight: number
  pixelRatio: number
  safeArea?: Bounds
}
interface Touch {
  identifier: number
  clientX?: number
  clientY?: number
  pageX?: number
  pageY?: number
}
type TouchListener = (e: { changedTouches: Touch[] }) => void
interface AudioPlayer {
  src: string
  loop?: boolean
  pause?(): void
  play(): void
  stop(): void
  volume: number
}
export interface Host extends FontHost {
  createCanvas: CanvasFactory
  getWindowInfo?: () => WindowInfo
  getSystemInfoSync: () => WindowInfo
  getMenuButtonBoundingClientRect?: () => Bounds
  onWindowResize?: (cb: () => void) => void
  onTouchStart: (cb: TouchListener) => void
  onTouchMove?: (cb: TouchListener) => void
  onTouchEnd: (cb: TouchListener) => void
  onTouchCancel: (cb: TouchListener) => void
  onHide: (cb: () => void) => void
  onShow: (cb: () => void) => void
  getStorageSync: (key: string) => unknown
  removeStorageSync?: (key: string) => void
  setStorageSync: (key: string, value: unknown) => void
  createInnerAudioContext?: () => AudioPlayer
  setPreferredFramesPerSecond?: (fps: number) => void
}

export const HEIGHT = 360
export function viewport(host: Host, screen: HTMLCanvasElement) {
  const info = host.getWindowInfo?.() ?? host.getSystemInfoSync()
  const { windowWidth: w, windowHeight: h, safeArea: safe } = info
  const rotate = w < h
  const width = Math.max(w, h),
    height = Math.min(w, h)
  const scale = Math.min(height / HEIGHT, width / 568)
  const logicalWidth = Math.min(880, width / scale)
  const x = (width - logicalWidth * scale) / 2,
    y = (height - HEIGHT * scale) / 2
  const dpr = Math.min(3, info.pixelRatio || 1, 2048 / width)
  screen.width = Math.round(w * dpr)
  screen.height = Math.round(h * dpr)
  const ctx = screen.getContext('2d')!
  ctx.fillStyle = '#0a0c24'
  ctx.fillRect(0, 0, screen.width, screen.height)
  if (rotate) {
    ctx.translate(screen.width, 0)
    ctx.rotate(Math.PI / 2)
  }
  ctx.translate(x * dpr, y * dpr)
  ctx.scale(scale * dpr, scale * dpr)
  ctx.imageSmoothingEnabled = false
  const inset = (edge: number) => Math.max(0, Math.min(56, (edge - x) / scale))
  const left = safe ? inset(rotate ? safe.top : safe.left) : 0
  const right = safe ? inset(width - (rotate ? safe.bottom : safe.right)) : 0
  const bottom = safe && !rotate ? Math.max(0, Math.min(24, (h - safe.bottom - y) / scale)) : 0
  let capsule = 100
  try {
    const rect = host.getMenuButtonBoundingClientRect?.()
    if (!rotate && rect && rect.left > width / 2) capsule = Math.max(0, (width - rect.left - x) / scale) + 8
  } catch {
    /* Some older hosts expose the API only after launch. */
  }
  return {
    ctx,
    resolution: dpr * scale,
    width: logicalWidth,
    left,
    right,
    bottom,
    capsule: Math.max(right, capsule),
    point(touch: Touch) {
      const px = touch.clientX ?? touch.pageX ?? 0,
        py = touch.clientY ?? touch.pageY ?? 0
      return { x: ((rotate ? py : px) - x) / scale, y: ((rotate ? w - px : py) - y) / scale }
    },
  }
}
export type Viewport = ReturnType<typeof viewport>

export function audio(host: Host) {
  const sounds = new Map<Sound, AudioPlayer>()
  let music: AudioPlayer | undefined,
    playing = false
  function background(enabled: boolean) {
    if (!host.createInnerAudioContext || enabled === playing) return
    try {
      if (enabled) {
        if (!music) {
          music = host.createInnerAudioContext()
          music.loop = true
          music.volume = 0.23
          music.src = 'audio/flight.mp3'
        }
        music.play()
      } else if (music?.pause) music.pause()
      else music?.stop()
      playing = enabled
    } catch {
      playing = false
    }
  }
  let coinAt = -Infinity
  return {
    background,
    play(name: Sound) {
      if (!host.createInnerAudioContext) return
      if (name === 'coin') {
        if (Date.now() - coinAt < 85) return
        coinAt = Date.now()
      }
      try {
        let player = sounds.get(name)
        if (!player) {
          player = host.createInnerAudioContext()
          player.src = 'audio/' + name + '.wav'
          player.volume = name === 'coin' ? 0.24 : 0.54
          sounds.set(name, player)
        } else player.stop()
        player.play()
      } catch {
        /* Audio is optional when the native player is unavailable. */
      }
    },
    stop() {
      background(false)
      for (const p of sounds.values()) p.stop()
    },
  }
}
