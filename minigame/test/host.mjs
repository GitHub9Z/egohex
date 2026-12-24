import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
import { GlobalFonts, createCanvas } from '@napi-rs/canvas'

// Execute the actual platform entry point without browser globals, DOM or Path2D.
const registered = new Set()
export function localFont(target, path) {
  const family = path.split('/').at(-1).split('.')[0]
  if (!registered.has(family)) {
    const file = new URL('../dist/' + target + '/' + path, import.meta.url)
    assert.ok(GlobalFonts.register(readFileSync(file), family))
    registered.add(family)
  }
  return family
}
export function simulate(
  target,
  {
    width = 780,
    height = 360,
    ratio = 1,
    seed = 2,
    stored,
    safeArea,
    wx = {},
    tt = {},
    script,
    storage = new Map(),
    // Called with every canvas the game creates, the display first.
    onCanvas,
  } = {},
) {
  const events = {},
    labels = new Map(),
    audio = []
  let screen,
    raf,
    now = 0
  let writes = 0
  const info = () => ({ windowWidth: width, windowHeight: height, pixelRatio: ratio, safeArea })
  const host = {
    createCanvas() {
      const c = createCanvas(1, 1)
      if (!screen) {
        screen = c
        const ctx = c.getContext('2d'),
          fillText = ctx.fillText.bind(ctx)
        ctx.fillText = (text, x, y) => {
          labels.set(text, [x, y])
          fillText(text, x, y)
        }
      }
      onCanvas?.(c)
      return c
    },
    loadFont: (path) => localFont(target, path),
    getSystemInfoSync: info,
    getStorageSync: (key) => structuredClone(key === 'jet.local.v1' ? stored : storage.get(key)),
    removeStorageSync: (key) => storage.delete(key),
    setStorageSync(key, value) {
      if (key !== 'jet.local.v1') return storage.set(key, structuredClone(value))
      stored = structuredClone(value)
      writes++
    },
    createInnerAudioContext: () => ({
      play() {
        audio.push(this.src)
      },
      stop() {},
    }),
  }
  if (target === 'wechat') Object.assign(host, { getWindowInfo: info }, wx)
  else Object.assign(host, tt)
  for (const name of [
    'onHide',
    'onShow',
    'onTouchStart',
    'onTouchMove',
    'onTouchEnd',
    'onTouchCancel',
    'onWindowResize',
  ])
    host[name] = (fn) => {
      events[name] = fn
    }
  runInNewContext(
    script ?? readFileSync(new URL('../dist/' + target + '/game.js', import.meta.url), 'utf8'),
    {
      [target === 'wechat' ? 'wx' : 'tt']: host,
      ...(target === 'douyin' && {
        // The IDE exposes the browser global, but it has no Window receiver in the game sandbox.
        matchMedia() {
          throw new TypeError('Illegal invocation')
        },
      }),
      Math: Object.assign(Object.create(Math), { random: () => (seed - 0.5) / 0x7ffffffe }),
      Date: { now: () => now },
      setTimeout,
      clearTimeout,
      requestAnimationFrame(cb) {
        assert.ok(!raf, 'a single active loop')
        raf = cb
        return 1
      },
      cancelAnimationFrame() {
        raf = undefined
      },
    },
  )
  function step(ms = 1000 / 60) {
    assert.ok(raf, 'render loop is active')
    now += ms
    const frame = raf
    raf = undefined
    labels.clear()
    frame(now)
  }
  // The right half of the flight screen is the jet. The left half casts the ultimate.
  function touch(down, x = Math.round(width * 0.75), y = 174, identifier = 1) {
    const point = target === 'wechat' ? { clientX: x, clientY: y } : { pageX: x, pageY: y }
    events[down ? 'onTouchStart' : 'onTouchEnd']({ changedTouches: [{ identifier, ...point }] })
  }
  function tap(label) {
    assert.ok(labels.has(label), 'missing button ' + label + ' in ' + [...labels.keys()].join(', '))
    const [x, y] = labels.get(label)
    if (width < height) tapAt(width - y, x)
    else tapAt(x, y)
  }
  function tapAt(x, y) {
    touch(true, x, y)
    touch(false, x, y)
    step(0)
  }
  // Local gameplay tests also run against an online Douyin build.
  if (target === 'douyin' && !tt.login && labels.has('本机试玩')) tap('本机试玩')
  return {
    step,
    // Advance the input clock without delivering a display frame.
    elapse(ms) {
      now += ms
    },
    tap,
    tapAt,
    touch,
    labels,
    events,
    screen,
    audio,
    get writes() {
      return writes
    },
    get stored() {
      return stored
    },
    get running() {
      return !!raf
    },
    resize(w, h) {
      width = w
      height = h
      events.onWindowResize()
    },
  }
}
