import { TREASURE_IDS, RELICS, appraisal, treasure, type TreasureId } from './treasures'
import type { Chassis } from './jetMounts'
import type { Run } from './jetRun'

export const BAG_SIZE = 6
export const METRE = 10
export const EXIT_SPAN = 6
export const EXIT_HALF_HEIGHT = 24
const EXIT_SWING = 18
const EXIT_PERIOD = 144
export const EXIT_ALERT = 28
export type Cargo = { items: TreasureId[]; extracted: boolean }
export type Cache = {
  x: number
  y: number
  // The course contains only a sealed draw. Name, tier and artwork are resolved on contact.
  roll: number
  depth: number
  id?: TreasureId
  pulled?: boolean
  guard: boolean
  hp: number
  shot: number
  taken: number
}
export type Hunt = {
  seed: number
  expanded?: boolean
  exit: number
  exitY: number
  moving: boolean
  entered: number
  missed: number
  revealed: number
  skipped: TreasureId | null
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
    exitY: 0,
    moving: false,
    entered: 0,
    missed: -100,
    revealed: -100,
    skipped: null,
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
  const y = center + (i === 0 || center > 140 || (center > 105 && draw & 1024) ? -34 : 34)
  return { x, y, roll: draw, depth, guard, hp: guard ? 3 : 0, shot: -100, taken: 0 }
}
function reveal({ roll: draw, depth, guard }: Cache, expanded = false) {
  const ticket = draw % 1000
  const gold = (guard ? 16 : 3) + depth * (guard ? 6 : 2)
  // Upgrade the tail of the lowest tier, preserving all previous gold and purple rolls.
  const red = guard ? 3 + depth : 1 + Math.floor(depth / 5)
  const tier =
    ticket >= 1000 - red
      ? '红'
      : ticket < gold
        ? '金'
        : ticket < gold + (guard ? 180 : 44) + depth * 10
          ? '紫'
          : guard || ticket < 335 + depth * 20
            ? '蓝'
            : '绿'
  const variants = (expanded ? RELICS : TREASURE_IDS).filter((id) => treasure(id).tier === tier)
  return variants[(draw >>> 16) % variants.length]
}

// Pick one safe lane when the surrounding course is known, never track the pilot.
export function placeExit(h: Hunt, gates: Run['gates'], pilotX: number) {
  if (h.exitY) return
  const x = (h.exit + EXIT_SPAN / 2) * METRE + pilotX
  if (!gates.length || gates[gates.length - 1].x < x + 110) return
  let lane = gates[0]
  for (const g of gates) {
    if (Math.abs(g.x - x) < Math.abs(lane.x - x)) lane = g
    if (g.x > x) break
  }
  const n = mix(h.seed ^ 0x97d83a2c)
  const near = Math.abs(lane.x - x) < 106 && lane.kind !== 'rocket'
  const low = near ? lane.center < 115 : !!(n & 1)
  // Keep the entire path in the selected lane, including both turning points.
  const margin = h.moving ? EXIT_SWING : 0
  const variation = (n >>> 8) % (39 - margin)
  h.exitY = (low ? 140 + margin : 55) + variation
}
// Use simulation time, never the wall clock. The same position drives the
// rendered gate, direction hint and server replay, even after a long pause.
export function exitCenter(h: Hunt, tick: number) {
  if (!h.exitY || !h.moving) return h.exitY
  const phase = ((tick + (h.seed % EXIT_PERIOD)) % EXIT_PERIOD) / EXIT_PERIOD
  return h.exitY + Math.round(Math.sin(phase * 2 * Math.PI) * EXIT_SWING)
}
export function exitDirection(h: Hunt, y: number, tick: number) {
  const center = exitCenter(h, tick)
  return y < center - EXIT_HALF_HEIGHT ? '↓' : y > center + EXIT_HALF_HEIGHT ? '↑' : ''
}
export function exitOpen(hunt: Hunt, meters: number) {
  return meters >= hunt.exit && meters < hunt.exit + EXIT_SPAN
}
export function canExtract(s: Run) {
  const h = s.hunt
  return (
    !!h?.bag.length &&
    h.exitY > 0 &&
    !s.crashed &&
    (!h.entered || h.entered === s.tick) &&
    exitOpen(h, s.meters) &&
    !exitDirection(h, s.y, s.tick)
  )
}
export function cargoFor(s: Run, extract: boolean): Cargo | undefined {
  if (!s.hunt?.bag.length) return
  return { items: [...s.hunt.bag], extracted: extract && canExtract(s) }
}
function collect(h: Hunt, c: Cache, tick: number) {
  c.taken = tick
  const id = (c.id = reveal(c, h.expanded))
  const value = h.expanded ? appraisal : treasure
  h.revealed = tick
  h.skipped = null
  h.replaced = h.bag.length === BAG_SIZE
  if (h.replaced) {
    const last = h.bag[h.bag.length - 1]
    if (value(last).price >= value(id).price) {
      h.skipped = id
      return
    }
    h.bag.pop()
  }
  h.bag.push(id)
  h.bag.sort((a, b) => value(b).price - value(a).price)
  h.found = tick
  h.latest = id
}
export function advanceHunt(s: Run, pilotX: number, charging: boolean, skill: Chassis | null = null) {
  const h = s.hunt
  if (!h || s.crashed) return
  if (s.meters >= h.exit + EXIT_SPAN) {
    h.exitY = 0
    if (!h.entered) h.missed = s.tick
    h.entered = 0
    h.moving = !h.moving
    h.seed = mix(h.seed + 0x9e3779b1)
    h.exit += 116 + (h.seed % 66)
  }
  if (!h.exitY) placeExit(h, s.gates, pilotX)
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
    if (cache.guard && cache.hp > 0) {
      // Hold altitude to land three shots. A powered collision can also smash the guard.
      if (dx >= 12 && dy <= (s.mounted ? 42 : 31) && s.tick - cache.shot >= 7) {
        cache.shot = s.tick
        cache.hp--
      }
      if ((skill === 'drake' && dx < 148) || (charging && Math.abs(dx) < 30 && dy < 43)) cache.hp = 0
      if (cache.hp > 0) continue
      h.kills++
    }
    // A defeated guard unlocks the bubble. Even a vacuum must bring it to the rider first.
    const radius = (s.mounted ? 56 : 39) + (s.perks?.loot ?? 0)
    const distance = dx * dx + dy * dy
    if (distance <= radius * radius) {
      collect(h, cache, s.tick)
    } else {
      const reach =
        skill === 'ray' ? 138 + (s.perks?.loot ?? 0) : s.power === 'magnet' ? 65 + (s.perks?.loot ?? 0) : 0
      if (cache.pulled || distance <= reach * reach) {
        cache.pulled = true
        cache.x -= dx * 0.3
        cache.y += (s.y - cache.y) * 0.3
      }
    }
  }
  // Continuing past this tick declines this gate. Never offer it twice,
  // even if it crosses the rider again or a checkpoint was saved inside.
  if (!h.entered && canExtract(s)) h.entered = s.tick
}
