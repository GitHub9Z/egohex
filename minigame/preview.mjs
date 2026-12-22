import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Local desktop preview only. The native packages contain neither this adapter nor HTML.
function browserHost(sounds) {
  const screen = document.querySelector('canvas')
  let first = true
  const pointer = (callback, event) =>
    callback({
      changedTouches: [
        {
          identifier: event.pointerId,
          clientX: event.clientX,
          clientY: event.clientY,
        },
      ],
    })
  function space(event, callback) {
    if (event.code !== 'Space' || event.repeat) return
    event.preventDefault()
    callback({ changedTouches: [{ identifier: -1, clientX: innerWidth / 2, clientY: innerHeight / 2 }] })
  }
  return {
    createCanvas() {
      if (!first) return document.createElement('canvas')
      first = false
      return screen
    },
    getSystemInfoSync: () => ({
      windowWidth: innerWidth,
      windowHeight: innerHeight,
      pixelRatio: devicePixelRatio,
    }),
    getMenuButtonBoundingClientRect: () => ({ left: innerWidth }),
    onWindowResize: (cb) => addEventListener('resize', cb),
    onTouchStart(cb) {
      screen.onpointerdown = (e) => {
        screen.setPointerCapture(e.pointerId)
        pointer(cb, e)
      }
      addEventListener('keydown', (e) => space(e, cb))
    },
    onTouchMove(cb) {
      screen.onpointermove = (e) => {
        if (e.buttons) pointer(cb, e)
      }
    },
    onTouchEnd(cb) {
      screen.onpointerup = (e) => pointer(cb, e)
      addEventListener('keyup', (e) => space(e, cb))
    },
    onTouchCancel(cb) {
      screen.onpointercancel = (e) => pointer(cb, e)
    },
    onHide: (cb) => addEventListener('blur', cb),
    onShow: (cb) => addEventListener('focus', cb),
    getStorageSync: (key) => JSON.parse(localStorage.getItem(key)),
    setStorageSync: (key, data) => localStorage.setItem(key, JSON.stringify(data)),
    createInnerAudioContext() {
      const player = new Audio()
      return {
        set src(file) {
          player.src = sounds[file]
        },
        set volume(value) {
          player.volume = value
        },
        play() {
          player.play().catch(() => {})
        },
        stop() {
          player.pause()
          player.currentTime = 0
        },
      }
    },
  }
}

export async function writePreview(dist) {
  const source = join(dist, 'douyin')
  const sounds = {}
  for (const file of await readdir(join(source, 'audio'))) {
    if (!file.endsWith('.wav')) continue
    const content = await readFile(join(source, 'audio', file))
    sounds['audio/' + file] = 'data:audio/wav;base64,' + content.toString('base64')
  }
  const game = await readFile(join(source, 'game.js'), 'utf8')
  const html = [
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
    '<title>小喷友 · 离线试玩</title>',
    '<style>body{margin:0;background:#0a0c24}canvas{display:block;width:100vw;height:100vh;touch-action:none;user-select:none}</style>',
    '<canvas aria-label="小喷友，点击开始飞行后按住鼠标或空格上升"></canvas>',
    '<script>const tt=(' + browserHost.toString() + ')(' + JSON.stringify(sounds) + ')</script>',
    '<script>' + game + '</script></html>',
  ].join('\n')
  await writeFile(join(dist, 'play.html'), html)
}
