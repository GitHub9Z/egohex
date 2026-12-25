import type { Host } from './host'

type TouchEventLike = Parameters<Parameters<Host['onTouchStart']>[0]>[0]
type ShowListener = Parameters<Host['onShow']>[0]

function touchEvent(event: PointerEvent): TouchEventLike {
  return {
    changedTouches: [
      {
        identifier: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
      },
    ],
  }
}

function pointer(callback: (event: TouchEventLike) => void, event: PointerEvent) {
  callback(touchEvent(event))
}

// The sandbox WebView composites Canvas 2D on the CPU in many Android builds.
// A full 2x/3x backing store is the main flight bottleneck; 1.25 keeps pixel
// art crisp while cutting the per-frame pixel count to roughly 40%.
const webPixelRatio = () => Math.min(window.devicePixelRatio || 1, 1.25)

// One shared AudioContext decodes each tiny WAV once and plays short SFX from
// AudioBuffers. Unlike HTMLAudio, firing several voices in one frame does not
// create media elements or block the WebView.
type SfxEngine = {
  ctx: AudioContext
  master: GainNode
  buffers: Map<string, AudioBuffer>
  pending: Map<string, Promise<AudioBuffer | null>>
}
let sfx: SfxEngine | undefined

function audioContext() {
  if (sfx) return sfx.ctx
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return undefined
  try {
    const ctx = new Ctor()
    const master = ctx.createGain()
    master.gain.value = 0.85
    master.connect(ctx.destination)
    sfx = { ctx, master, buffers: new Map(), pending: new Map() }
    void ctx.resume().catch(() => {})
    return ctx
  } catch {
    return undefined
  }
}

function preloadSfx(url: string) {
  const engine = sfx
  if (!engine || engine.buffers.has(url) || engine.pending.has(url)) return
  const task = (async () => {
    try {
      const response = await fetch(url)
      if (!response.ok) return null
      const buffer = await engine.ctx.decodeAudioData(await response.arrayBuffer())
      engine.buffers.set(url, buffer)
      return buffer
    } catch {
      return null
    } finally {
      engine.pending.delete(url)
    }
  })()
  engine.pending.set(url, task)
}

function unlockSfx() {
  if (sfx?.ctx.state === 'suspended') void sfx.ctx.resume().catch(() => {})
}

function playSfx(url: string, volume: number) {
  const engine = audioContext() ? sfx : undefined
  if (!engine) return
  unlockSfx()
  const start = (buffer: AudioBuffer) => {
    try {
      const source = engine.ctx.createBufferSource()
      source.buffer = buffer
      const gain = engine.ctx.createGain()
      gain.gain.value = Math.max(0, Math.min(1, volume))
      source.connect(gain)
      gain.connect(engine.master)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
      }
      source.start()
    } catch {
      /* Audio is optional when the WebView blocks playback. */
    }
  }
  const buffer = engine.buffers.get(url)
  if (buffer) {
    start(buffer)
    return
  }
  preloadSfx(url)
  const task = engine.pending.get(url)
  if (task) void task.then((loaded) => loaded && start(loaded))
}

// Xiaohongshu overlays its close control on the top-left corner of the
// full-screen WebView. Reserve that lane so pause/back/sound controls never
// sit underneath the host button.
const webWindowInfo = () => {
  const windowWidth = window.innerWidth,
    windowHeight = window.innerHeight,
    landscape = windowWidth >= windowHeight
  return {
    windowWidth,
    windowHeight,
    pixelRatio: webPixelRatio(),
    safeArea: {
      left: landscape ? 56 : 0,
      top: landscape ? 0 : 56,
      right: windowWidth,
      bottom: windowHeight,
    },
  }
}

export function createWebHost(fonts: Record<string, string> = {}): Host {
  let screen = document.getElementById('game') as HTMLCanvasElement | null
  if (!screen) {
    screen = document.createElement('canvas')
    screen.id = 'game'
    document.body.appendChild(screen)
  }
  const display = screen
  let first = true
  const host: Host = {
    loadFont: (path) => fonts[path] ?? null,
    createCanvas: () => {
      if (first) {
        first = false
        return display
      }
      return document.createElement('canvas')
    },
    getWindowInfo: webWindowInfo,
    getSystemInfoSync: webWindowInfo,
    getMenuButtonBoundingClientRect: () => ({
      left: window.innerWidth,
      top: 0,
      right: window.innerWidth,
      bottom: 0,
    }),
    onWindowResize: (cb) => window.addEventListener('resize', cb),
    onTouchStart(cb) {
      display.addEventListener('pointerdown', (event) => {
        unlockSfx()
        try {
          display.setPointerCapture(event.pointerId)
        } catch {
          /* pointer capture is optional in older containers */
        }
        pointer(cb, event)
      })
      window.addEventListener('keydown', (event) => {
        if (event.code !== 'Space' || event.repeat) return
        unlockSfx()
        event.preventDefault()
        cb({ changedTouches: [{ identifier: -1, clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 }] })
      })
    },
    onTouchMove(cb) {
      display.addEventListener('pointermove', (event) => {
        if (event.buttons || event.pointerType === 'touch') pointer(cb, event)
      })
    },
    onTouchEnd(cb) {
      display.addEventListener('pointerup', (event) => pointer(cb, event))
      window.addEventListener('keyup', (event) => {
        if (event.code !== 'Space') return
        cb({ changedTouches: [{ identifier: -1, clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 }] })
      })
    },
    onTouchCancel(cb) {
      display.addEventListener('pointercancel', (event) => pointer(cb, event))
    },
    onHide(cb) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') cb()
      })
      window.addEventListener('blur', cb)
    },
    onShow(cb: (options?: Parameters<ShowListener>[0]) => void) {
      const show = () => cb({})
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') show()
      })
      window.addEventListener('focus', show)
    },
    getStorageSync(key) {
      try {
        const raw = window.localStorage.getItem(key)
        return raw === null ? undefined : JSON.parse(raw)
      } catch {
        return undefined
      }
    },
    removeStorageSync(key) {
      try {
        window.localStorage.removeItem(key)
      } catch {
        /* storage may be unavailable in a restricted container */
      }
    },
    setStorageSync(key, value) {
      window.localStorage.setItem(key, JSON.stringify(value))
    },
    createInnerAudioContext() {
      if (typeof Audio !== 'function') return undefined
      // BGM stays on one HTMLAudio stream. One-shot SFX use the shared Web Audio
      // buffer engine above, avoiding the WebView stall caused by many HTMLAudio
      // elements firing in the same frame.
      let player: HTMLAudioElement | undefined
      let musicMode = false,
        sfxUrl = '',
        volume = 1,
        loop = false
      const isMusic = (file: string) => file.endsWith('flight.mp3')
      const ensure = () => {
        if (player) return player
        player = new Audio()
        player.volume = Math.max(0, Math.min(1, volume))
        player.loop = loop
        return player
      }
      return {
        get paused() {
          return musicMode ? (player ? player.paused : true) : true
        },
        set src(file: string) {
          if (isMusic(file)) {
            musicMode = true
            ensure().src = file
            return
          }
          musicMode = false
          sfxUrl = file
          audioContext()
          preloadSfx(file)
        },
        set volume(value: number) {
          volume = value
          if (player) player.volume = Math.max(0, Math.min(1, value))
        },
        set loop(value: boolean) {
          loop = value
          if (player) player.loop = value
        },
        pause() {
          if (musicMode) player?.pause()
        },
        play() {
          if (musicMode) {
            void ensure()
              .play()
              .catch(() => {})
          } else if (sfxUrl) playSfx(sfxUrl, volume)
        },
        stop() {
          if (!musicMode || !player) return
          player.pause()
          try {
            player.currentTime = 0
          } catch {
            /* media may not be seekable yet */
          }
        },
      }
    },
    setPreferredFramesPerSecond() {},
  }
  return host
}
