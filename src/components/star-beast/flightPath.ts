export type Point = { x: number; y: number }
export const maneuvers = ['cruise', 'dive', 'slalom', 'roll', 'loop', 'boost', 'climb', 'figure8'] as const
export type Maneuver = (typeof maneuvers)[number]
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (v: number) => v * v * v * (10 + v * (6 * v - 15))
const tau = Math.PI * 2

// A continuous start and stop lets any maneuver follow any other, even when
// the space changes aspect ratio. Bend inward to stay inside the card.
export function flightPoint(from: Point, to: Point, motion: Maneuver, progress: number) {
  const p = clamp(progress),
    t = smooth(p)
  const a = tau * t,
    wave = Math.sin(a),
    arch = (1 - Math.cos(a)) * 0.5
  let x = from.x + (to.x - from.x) * t,
    y = from.y + (to.y - from.y) * t
  let spin = 0
  switch (motion) {
    case 'dive':
      y += (1 - y) * arch * 0.93
      break
    case 'climb':
      y -= y * arch * 0.95
      break
    case 'slalom':
      y += (wave > 0 ? 1 - y : y) * wave * 0.82
      break
    case 'roll':
      spin = 360 * smooth(clamp((p - 0.18) / 0.64)) * (to.x > from.x ? 1 : -1)
      y -= y * arch * 0.5
      break
    case 'loop': {
      const height = from.y > 0.5 ? 0.04 : 0.96
      y += (height - y) * arch
      x += (wave > 0 ? 1 - x : x) * wave * 0.56
      break
    }
    case 'figure8': {
      const v = Math.sin(2 * a)
      x += (wave > 0 ? 1 - x : x) * wave * 0.76
      y += (v > 0 ? 1 - y : y) * v * 0.72
      break
    }
    case 'boost':
      x = from.x + (to.x - from.x) * smooth(t)
      break
    case 'cruise':
      y += (0.5 - y) * arch * 0.54
      break
  }
  return { x: clamp(x), y: clamp(y), spin }
}

export function flightDeck(random = Math.random) {
  let deck: Maneuver[] = [],
    previous: Maneuver | undefined
  return () => {
    if (!deck.length) {
      deck = [...maneuvers]
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
      }
      const last = deck.length - 1
      if (deck[last] === previous) [deck[0], deck[last]] = [deck[last], deck[0]]
    }
    previous = deck.pop()!
    return previous
  }
}
