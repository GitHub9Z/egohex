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
  paused?: boolean
  pause?(): void
  play(): void
  stop(): void
  volume: number
}
export type Launch = { query?: { apprentice?: string } }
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
  onShow: (cb: (options?: Launch) => void) => void
  getLaunchOptionsSync?: () => Launch
  shareAppMessage?: (options: { title: string; query: string; fail: () => void }) => void
  getStorageSync: (key: string) => unknown
  removeStorageSync?: (key: string) => void
  setStorageSync: (key: string, value: unknown) => void
  createInnerAudioContext?: (options?: { useWebAudioImplement?: boolean }) => AudioPlayer | undefined
  setPreferredFramesPerSecond?: (fps: number) => void
}

export const HEIGHT = 360
export function viewport(host: Host, screen: HTMLCanvasElement, samples = 2) {
  const info = host.getWindowInfo?.() ?? host.getSystemInfoSync()
  const { windowWidth: w, windowHeight: h, safeArea: safe } = info
  const rotate = w < h
  const width = Math.max(w, h),
    height = Math.min(w, h)
  const scale = Math.min(height / HEIGHT, width / 568)
  const logicalWidth = Math.min(880, width / scale)
  const x = (width - logicalWidth * scale) / 2,
    y = (height - HEIGHT * scale) / 2
  // Two samples per logical pixel keep the pixel art and score sharp on
  // high-DPI phones. The touch and native-button transforms stay in CSS units.
  const dpr = Math.min(3, info.pixelRatio || 1, samples / scale, 1600 / width)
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
    nativeRect(px: number, py: number, pw: number, ph: number) {
      if (rotate) return
      return {
        left: Math.round(x + px * scale),
        top: Math.round(y + py * scale),
        width: Math.round(pw * scale),
        height: Math.round(ph * scale),
      }
    },
    point(touch: Touch) {
      const px = touch.clientX ?? touch.pageX ?? 0,
        py = touch.clientY ?? touch.pageY ?? 0
      return { x: ((rotate ? py : px) - x) / scale, y: ((rotate ? w - px : py) - y) / scale }
    },
  }
}
export type Viewport = ReturnType<typeof viewport>

export function audio(host: Host) {
  const sounds = new Map<string, AudioPlayer>()
  const coins = ['coin', 'coin2', 'coin3', 'coin4', 'coin5']
  let chain = 0
  let lastCoin = -Infinity
  function prepare(name: string) {
    const loaded = sounds.get(name)
    if (loaded || !host.createInnerAudioContext) return loaded
    try {
      let player: AudioPlayer | undefined
      try {
        player = host.createInnerAudioContext({ useWebAudioImplement: true })
      } catch {
        player = host.createInnerAudioContext()
      }
      if (!player) return undefined
      player.src = 'audio/' + name + '.wav'
      sounds.set(name, player)
      return player
    } catch {
      return undefined
    }
  }
  let ready = false
  function warm() {
    if (ready) return
    ready = true
    coins.forEach(prepare)
  }
  let music: AudioPlayer | undefined,
    playing = false
  function background(enabled: boolean) {
    if (!host.createInnerAudioContext || enabled === playing) return
    try {
      if (enabled) {
        if (!music) {
          const created = host.createInnerAudioContext()
          if (!created) return
          music = created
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
  const gain = { tap: 0.36, launch: 0.53, find: 0.46, charge: 0.48, clear: 0.52, crash: 0.59 }
  return {
    background,
    warm,
    play(name: Sound, count = 1) {
      if (!host.createInnerAudioContext) return
      try {
        if (name === 'coin') {
          const now = Date.now()
          const gap = now - lastCoin
          if (gap > 400) chain = 0
          // Keep a different voice for each successive pickup, including the end of a row.
          const i = chain < 5 ? chain : 1 + ((chain - 5) % 4)
          const player = prepare(coins[i])
          lastCoin = now
          chain++
          if (!player) return
          player.volume = (gap < 55 ? 0.32 : gap < 95 ? 0.46 : 0.57) + Math.min(0.08, (count - 1) * 0.04)
          if (player.paused === false) player.stop()
          player.play()
          return
        }
        if (name === 'launch') lastCoin = -Infinity
        const player = prepare(name)
        if (!player) return
        if (player.paused === false) player.stop()
        player.volume = gain[name]
        player.play()
      } catch {
        /* Audio is optional when the native player is unavailable. */
      }
    },
    stop() {
      background(false)
      lastCoin = -Infinity
      for (const p of sounds.values()) p.stop()
    },
  }
}
