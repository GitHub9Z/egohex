import { OnlineGame, type GameHost } from './online'
import { registerFonts } from './type'
import { Game } from './game'
import { audio, viewport, type Host } from './host'
import { restore, storageKey } from './profile'
import { View } from './view'

declare const MINI_HOST: Host
declare const MINI_ONLINE: boolean
function boot(host: Host) {
  // Both SDKs use the first canvas as the display. Offscreen surfaces come later.
  const screen = host.createCanvas()
  registerFonts(host)
  const sounds = audio(host)
  let stored: unknown
  let readable = true
  try {
    stored = host.getStorageSync(storageKey)
  } catch {
    readable = false
  }
  const game = new Game(
    restore(stored),
    {
      play: sounds.play,
      now: Date.now,
      random: Math.random,
      save(data) {
        if (!readable) return false
        try {
          host.setStorageSync(storageKey, data)
          return true
        } catch {
          return false
        }
      },
    },
    MINI_ONLINE ? new OnlineGame(host as GameHost) : undefined,
  )
  const view = new View(game, () => host.createCanvas())
  let port = viewport(host, screen)
  let last: number | undefined
  let handle: number | undefined
  let hidden = false,
    interacted = false
  function draw() {
    if (hidden) return
    const now = Date.now()
    game.advanceTime(last === undefined ? 0 : now - last)
    last = now
    view.render(port)
    handle = requestAnimationFrame(draw)
  }
  host.onHide(() => {
    view.identity.close()
    view.release()
    hidden = game.hidden = true
    if (handle !== undefined) cancelAnimationFrame(handle)
    handle = last = undefined
    game.pause()
    sounds.stop()
  })
  host.onShow(() => {
    if (!hidden) return
    hidden = game.hidden = false
    if (interacted) sounds.background(game.profile.music)
    draw()
  })
  host.onWindowResize?.(() => {
    game.pause()
    port = viewport(host, screen)
    view.render(port)
  })
  host.onTouchStart(({ changedTouches }) => {
    if (hidden || !game.accepting) return
    if (game.profile.sound) sounds.warm()
    for (const touch of changedTouches) {
      const { x, y } = port.point(touch)
      const inFlight = game.screen === 'flight'
      if (view.press(x, y, touch.identifier)) {
        if (!inFlight || game.screen !== 'flight') break
        continue
      }
      if (game.screen === 'flight') game.input.set(touch.identifier, true, game.run)
    }
    interacted = true
    sounds.background(game.profile.music)
  })
  host.onTouchMove?.(({ changedTouches }) => {
    for (const touch of changedTouches) view.move(touch.identifier, port.point(touch).x)
  })
  const release: Parameters<Host['onTouchEnd']>[0] = ({ changedTouches }) => {
    if (game.profile.sound) sounds.warm()
    for (const touch of changedTouches) {
      view.release(touch.identifier)
      game.input.set(touch.identifier, false, game.run)
    }
  }
  host.onTouchEnd(release)
  host.onTouchCancel(release)
  host.setPreferredFramesPerSecond?.(60)
  draw()
}
boot(MINI_HOST)
