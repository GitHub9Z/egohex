import { bundleClient } from './client.mjs'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Local desktop preview only. The native packages contain neither this adapter nor HTML.
function browserHost(sounds, fonts) {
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
    loadFont: (path) => fonts[path],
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
        get paused() {
          return player.paused
        },
        set src(file) {
          player.src = sounds[file]
        },
        set volume(value) {
          player.volume = value
        },
        set loop(value) {
          player.loop = value
        },
        pause() {
          player.pause()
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
    const music = file.endsWith('.mp3')
    if (!music && !file.endsWith('.wav')) continue
    const content = await readFile(join(source, 'audio', file))
    sounds['audio/' + file] =
      'data:audio/' + (music ? 'mpeg' : 'wav') + ';base64,' + content.toString('base64')
  }
  const game = (await bundleClient('douyin', false)).outputFiles[0].text
  const fonts = {}
  for (const file of await readdir(join(source, 'fonts'))) {
    if (!file.endsWith('.ttf')) continue
    const content = await readFile(join(source, 'fonts', file))
    fonts['fonts/' + file] = 'url(data:font/ttf;base64,' + content.toString('base64') + ')'
  }
  const license = await readFile(join(source, 'fonts/OFL.txt'), 'utf8')
  const html = [
    '<!doctype html><html lang="zh-CN"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
    '<title>小喷友 · 离线试玩</title>',
    '<style>body{margin:0;background:#0a0c24}canvas{display:block;width:100vw;height:100vh;touch-action:none;user-select:none}</style>',
    '<canvas aria-label="小喷友，点击开始飞行后按住鼠标或空格上升"></canvas>',
    '<!--' + license + '-->',
    '<script>(async()=>{const fonts={};const data=' + JSON.stringify(fonts) + ';',
    'await Promise.all(Object.entries(data).map(async ([path,url])=>{try{',
    'const name=path.split("/").pop().split(".")[0];const face=await new FontFace(name,url).load();',
    'document.fonts.add(face);fonts[path]=name}catch{}}));',
    'const tt=(' + browserHost.toString() + ')(' + JSON.stringify(sounds) + ',fonts);',
    game + '})()</script></html>',
  ].join('\n')
  await writeFile(join(dist, 'play.html'), html)
}
