import { TREASURE_IDS, treasure, type TreasureId } from './treasures'
import type { Chassis } from './jetMounts'
import type { Run } from './jetRun'

export const BAG_SIZE = 6
export const EXIT_SPAN = 32
export const EXIT_ALERT = 20
export type Cargo = { items: TreasureId[]; extracted: boolean }
export type Cache = {
  x: number
  y: number
  id: TreasureId
  guard: boolean
  hp: number
  shot: number
  taken: number
}
export type Hunt = {
  seed: number
  exit: number
  bag: TreasureId[]
  found: number
  latest: TreasureId | null
  kills: number
  opened: number
  replaced: boolean
}

// Independent streams keep obstacles, mounts, cards, coins and slot rolls unchanged.
function mix(seed: number) {
  let x = Math.imul(seed ^ (seed >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
export function newHunt(seed: number, level: number): Hunt {
  const roll = mix(seed ^ ((level + 1) * 0x9e3779b1))
  return {
    seed: roll,
    exit: 108 + (roll % 45),
    bag: [],
    found: -100,
    latest: null,
    kills: 0,
    opened: -100,
    replaced: false,
  }
}
export function makeCache(seed: number, i: number, level: number, x: number, center: number): Cache {
  const draw = mix(seed ^ Math.imul(i + 1, 0x85ebca6b))
  const guard = i % 6 === 3
  const depth = Math.min(10, Math.floor(x / 1800) + level)
  const ticket = draw % 1000
  const gold = (guard ? 16 : 3) + depth * (guard ? 6 : 2)
  const tier =
    ticket < gold
      ? 3
      : ticket < gold + (guard ? 180 : 44) + depth * 10
        ? 2
        : guard || ticket < 335 + depth * 20
          ? 1
          : 0
  const variants = TREASURE_IDS.filter((id) => treasure(id).tier === ['N', 'R', 'SR', 'SSR'][tier])
  const id = variants[(draw >>> 16) % variants.length]
  const y = center + (i === 0 || center > 140 || (center > 105 && draw & 1024) ? -34 : 34)
  return { x, y, id, guard, hp: guard ? 3 : 0, shot: -100, taken: 0 }
}
export function exitOpen(hunt: Hunt, meters: number) {
  return meters >= hunt.exit && meters < hunt.exit + EXIT_SPAN
}
export function canExtract(s: Run) {
  return !!s.hunt?.bag.length && !s.crashed && exitOpen(s.hunt, s.meters)
}
export function cargoFor(s: Run, extract: boolean): Cargo | undefined {
  if (!s.hunt?.bag.length) return
  return { items: [...s.hunt.bag], extracted: extract && canExtract(s) }
}
function collect(h: Hunt, c: Cache, tick: number) {
  c.taken = tick
  h.replaced = h.bag.length === BAG_SIZE
  if (h.replaced) {
    const last = h.bag[h.bag.length - 1]
    if (treasure(last).price >= treasure(c.id).price) return
    h.bag.pop()
  }
  h.bag.push(c.id)
  h.bag.sort((a, b) => treasure(b).price - treasure(a).price)
  h.found = tick
  h.latest = c.id
}
export function advanceHunt(s: Run, pilotX: number, charging: boolean, skill: Chassis | null = null) {
  const h = s.hunt
  if (!h || s.crashed) return
  if (s.meters >= h.exit + EXIT_SPAN) {
    h.seed = mix(h.seed + 0x9e3779b1)
    h.exit += 116 + (h.seed % 66)
  }
  if (s.meters < h.exit) h.opened = -100
  else if (h.opened < 0) h.opened = s.tick
  for (let i = s.next; i < s.gates.length; i++) {
    const gate = s.gates[i]
    const cache = gate.cache
    if (!cache || cache.taken) continue
    const dx = cache.x - s.scroll - pilotX
    if (dx > 232) break
    if (dx < -65) continue
    const dy = Math.abs(cache.y - s.y)
    if (cache.guard) {
      // Hold altitude to land three shots. A powered collision can also smash the guard.
      if (dx >= 12 && dy <= (s.mounted ? 42 : 31) && s.tick - cache.shot >= 7) {
        cache.shot = s.tick
        cache.hp--
      }
      if ((skill === 'drake' && dx < 148) || (charging && Math.abs(dx) < 30 && dy < 43)) cache.hp = 0
      if (cache.hp > 0) continue
      h.kills++
      collect(h, cache, s.tick)
    } else {
      const radius = skill === 'ray' ? 138 : s.power === 'magnet' ? 65 : s.mounted ? 56 : 39
      if (dx * dx + dy * dy <= radius * radius) collect(h, cache, s.tick)
    }
  }
}
