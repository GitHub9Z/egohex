import { OnlineGame, type GameHost } from './online'
import { registerFonts } from './type'
import { Game } from './game'
import { audio, viewport, type Host } from './host'
import { restore, storageKey } from './profile'
import { View } from './view'

declare const MINI_HOST: Host
declare const MINI_ONLINE: boolean
export function boot(host: Host) {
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
  if (MINI_ONLINE) {
    try {
      game.receiveInvitation(host.getLaunchOptionsSync?.().query?.apprentice)
    } catch {
      /* Some hosts only deliver the entry parameters through onShow. */
    }
  }
  const view = new View(game, () => host.createCanvas())
  let port = viewport(host, screen)
  let lastFlightFrame: number | undefined
  let frames = 0,
    missed = 0,
    reduced = false
  // Sample display callbacks only. Input handlers advance the simulation too,
  // so the simulation delta cannot tell whether the screen is keeping up.
  function fitFlight(now: number) {
    if (game.screen !== 'flight') {
      lastFlightFrame = undefined
      frames = missed = 0
      if (reduced && !['paused', 'gate', 'fall', 'card', 'tip'].includes(game.screen)) {
        reduced = false
        port = viewport(host, screen)
      }
      return
    }
    if (reduced || port.resolution <= 1.5) return
    const previous = lastFlightFrame
    lastFlightFrame = now
    if (previous === undefined || now <= previous) return
    if (now - previous > 24) missed++
    // Downshift once per run, never in response to a single load or GC spike.
    if (++frames === 16) {
      if (missed >= 10) {
        reduced = true
        port = viewport(host, screen, 1.5)
      }
      frames = missed = 0
    }
  }
  let last: number | undefined
  let handle: number | undefined
  let hidden = false,
    interacted = false
  function advanceTo(now: number) {
    const delta = last === undefined ? 0 : Math.max(0, now - last)
    last = now
    if (delta) game.advanceTime(delta)
  }
  function beforeFlightInput() {
    // Finish elapsed physics ticks with the previous finger state. A late
    // display frame must not assign a new press/release to the entire backlog.
    if (!hidden && game.screen === 'flight') advanceTo(Date.now())
  }
  function draw() {
    if (hidden) return
    const now = Date.now()
    if (MINI_ONLINE && game.apprenticeCode && game.connected && game.screen === 'home' && !game.busy)
      game.reviewInvitation()
    advanceTo(now)
    fitFlight(now)
    view.render(port)
    handle = requestAnimationFrame(draw)
  }
  host.onHide(() => {
    if (view.consent?.active) view.consent.cancel()
    else view.identity.close()
    view.release()
    hidden = game.hidden = true
    if (handle !== undefined) cancelAnimationFrame(handle)
    handle = last = undefined
    game.pause()
    sounds.stop()
  })
  host.onShow((options) => {
    if (MINI_ONLINE) game.receiveInvitation(options?.query?.apprentice)
    if (!hidden) return
    hidden = game.hidden = false
    if (interacted) sounds.background(game.profile.music)
    draw()
  })
  host.onWindowResize?.(() => {
    game.pause()
    view.consent?.cancel()
    lastFlightFrame = undefined
    frames = missed = 0
    port = viewport(host, screen, reduced ? 1.5 : 2)
    view.render(port)
  })
  host.onTouchStart(({ changedTouches }) => {
    if (hidden) return
    // The privacy prompt can be waiting on a login that disables ordinary controls.
    if (view.consent?.active) {
      const first = changedTouches[0]
      if (first) {
        const { x, y } = port.point(first)
        view.consent.press(first.identifier, x, y)
      }
      return
    }
    beforeFlightInput()
    if (!game.accepting) return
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
    if (game.screen === 'flight' || view.consent?.active) return
    for (const touch of changedTouches) view.move(touch.identifier, port.point(touch).x)
  })
  const release: Parameters<Host['onTouchEnd']>[0] = ({ changedTouches }) => {
    beforeFlightInput()
    for (const touch of changedTouches) {
      view.release(touch.identifier)
      game.input.set(touch.identifier, false, game.run)
    }
  }
  host.onTouchEnd((event) => {
    if (view.consent?.active) {
      if (!hidden)
        for (const touch of event.changedTouches) {
          const { x, y } = port.point(touch)
          view.consent.release(touch.identifier, x, y)
        }
      return
    }
    release(event)
  })
  host.onTouchCancel((event) => {
    if (view.consent?.active) view.consent.cancel()
    else release(event)
  })
  host.setPreferredFramesPerSecond?.(60)
  draw()
}
if (typeof MINI_HOST !== 'undefined') boot(MINI_HOST)
