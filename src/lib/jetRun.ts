import type { Chassis, RideId } from './jetMounts'
// Fixed 60 Hz simulation. Viewport, costume, frame rate and visual effects never
// change the course or the collision boxes. The server replays only input edges.
export const HZ = 60
// Limit work per request only. The race itself has no time or distance cap.
export const MAX_SEGMENT = HZ * 90
export const CHECKPOINT = HZ * 30
export const FLIGHT_TICK = HZ * 10
export const GOAL = 100
export const TRACKS = [
  { name: '浮空原野', scene: 'polar', difficulty: '轻松', rate: 1, pace: 100, goals: [400, 800, 1500, 2500] },
  { name: '极光雪夜', scene: 'tide', difficulty: '进阶', rate: 1.25, pace: 110, goals: [350, 700, 1200, 2000] },
  { name: '霓虹港口', scene: 'prism', difficulty: '困难', rate: 1.5, pace: 120, goals: [300, 600, 1000, 1600] },
  { name: '赤月火山', scene: 'rift', difficulty: '极限', rate: 1.75, pace: 130, goals: [250, 500, 800, 1200] },
] as const
export const validTrack = (track: number) => Number.isInteger(track) && track >= 0 && track < TRACKS.length

// Maps share a single daily ladder. Each tier pays only the difference from
// the best tier already earned today, independently of the base earnings cap.
export const DAILY_RUN_UNITS = 40000
export const RECORD_SPARKS = [1, 2, 4, 6] as const
export const RECORD_MAX = RECORD_SPARKS[RECORD_SPARKS.length - 1]
export type RunDay = { runDate: string; dailyUnits: number; dailyBonus: number }

// Bank each map's reward thresholds as well as the regular 100/400/700… m saves.
export function isRunCheckpoint(tick: number, track: number) {
  if (tick < FLIGHT_TICK || tick % (HZ / 10) !== 0) return false
  return (
    (tick - FLIGHT_TICK) % CHECKPOINT === 0 || TRACKS[track].goals.some((meters) => tick === meters * (HZ / 10))
  )
}

export function recordBonus(meters: number, track: number) {
  const tier = TRACKS[track].goals.filter((goal) => meters >= goal).length
  return tier ? RECORD_SPARKS[tier - 1] : 0
}
export function nextRecord(track: number, dailyBonus: number) {
  const i = RECORD_SPARKS.findIndex((value) => value > dailyBonus)
  return i < 0 ? null : { meters: TRACKS[track].goals[i], extra: RECORD_SPARKS[i] - dailyBonus }
}

export const flightUnits = (meters: number, coins: number, track = 0) =>
  (meters * 8 + coins * 24) * TRACKS[track].rate

// Receipts carry the full run total, the ledger books only the new delta.
// At midnight the previous checkpoint is the origin for both meters and pickups.
export function flightCredit(meters: number, coins: number, track: number, day: RunDay, previous?: Receipt) {
  const prior = previous ? flightUnits(previous.meters, previous.coins, track) : 0
  const base = Math.max(
    0,
    Math.min(DAILY_RUN_UNITS - day.dailyUnits, flightUnits(meters, coins, track) - prior),
  )
  const dayStartMeters =
    previous && previous.runDate !== day.runDate ? previous.meters : (previous?.dayStartMeters ?? 0)
  const extra = Math.max(0, recordBonus(meters - dayStartMeters, track) - day.dailyBonus)
  const delta = base + extra * 10000
  return {
    sparks: (Math.round((previous?.sparks ?? 0) * 10000) + delta) / 10000,
    runDate: day.runDate,
    dayStartMeters,
    bonus: (previous?.bonus ?? 0) + extra,
    dailyUnits: day.dailyUnits + base,
    dailyBonus: day.dailyBonus + extra,
    delta,
  }
}

// Absolute probabilities in basis points for five mutually exclusive reel lines.
// One uniform roll. All unassigned tickets are misses.
export const LOT_SIZE = 10000
export const percent = (bp: number) => Number((bp / 100).toFixed(2)) + '%'
export const SLOT_LINES = [
  { symbol: 'berry', min: 3000, max: 3800 },
  { symbol: 'bolt', min: 1200, max: 2000 },
  { symbol: 'gem', min: 600, max: 1200 },
  { symbol: 'crown', min: 300, max: 700 },
  { symbol: 'flame', min: 200, max: 500 },
] as const
export function runOdds(meters: number) {
  if (meters < GOAL) return []
  const progress = Math.min(1, (meters - GOAL) / 800)
  return SLOT_LINES.map(({ min, max }) => min + Math.floor(progress * (max - min)))
}
export function runPrize(odds: number[], roll: number) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= LOT_SIZE) throw new RangeError('Invalid roll')
  for (const [index, weight] of odds.entries()) {
    roll -= weight
    if (roll < 0) return index + 1
  }
  return 0
}
export const HEIGHT = 240
export const PILOT_X = 86
export const FLOOR = 213
export const CHARGE = 3
export type RunStats = RunDay & { best: number; claimed: boolean }
export type Ticket = RunStats & { id: string; seed: number; ride: RideId }
export type Receipt = RunStats & {
  dayStartMeters: number
  bonus: number
  meters: number
  coins: number
  sparks: number
  rides: number
  odds: number[]
  track: number
  award?: number
  dailyFlight?: number
}
export type Trace = {
  track?: number
  id: string
  ticks: number
  edges: number[]
  starter?: Power
  from?: number
  exit?: boolean
}
export const POWERS = { magnet: '磁力全开', rush: '破障冲锋', double: '双倍拾取' } as const
export type Power = keyof typeof POWERS
export const START_POWER: Record<Power, number> = { magnet: 4, double: 4, rush: 3 }
export function startPower(s: Run, key: Power) {
  if (s.tick !== 0) return
  s.power = key
  s.powerUntil = START_POWER[key] * HZ
  s.powered = 0
}
type Pickup = { power?: Power; x: number; y: number; taken: number; mount: boolean }

export type Gate = {
  kind: 'arc' | 'rotor' | 'laser' | 'rocket'
  x: number
  y: number // Height of the crystal in the open lane.
  center: number
  half: number
  angle: number
  lock: number
  picked: boolean
  broken: boolean
  close: boolean
}

type Course = {
  track: number
  seed: number
  x: number
  center: number
  index: number
  gates: Gate[]
  pickups: Pickup[]
}
function extend(track: Course, until: number) {
  let { seed, x, center, index } = track
  const { gates, pickups, track: level } = track
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed >>> 8) % n
  }
  while (x < until) {
    const i = index++
    const prev = center
    const kind =
      i < 3
        ? 'arc'
        : i % 7 === 3
          ? 'rocket'
          : i % 7 === 5
            ? 'laser'
            : i % 7 === 0 || rand(5 - level) === 0
              ? 'rotor'
              : 'arc'
    const below = i < 2 || (i > 2 && (prev >= 157 || (prev > 88 && rand(2) === 0)))
    const mount = i % 7 === 1
    const spacing =
      i === 0
        ? 170
        : mount
          ? 218
          : kind === 'rocket'
            ? 245
            : kind === 'laser'
              ? 330
              : 155 + rand(46) - level * 4
    x += spacing
    // Each phrase leaves room to switch controls, then introduces a hazard.
    center = i < 2 ? 119 : i === 2 ? 153 : below ? 75 + rand(43) : 137 + rand(40)
    const half = (kind === 'rotor' ? 29 + rand(9) : 25 + rand(16)) + (i < 3 ? 0 : level * 2)
    const angle = kind === 'rotor' ? rand(63) * 0.1 : i < 2 ? 0 : (rand(3) - 1) * 0.79
    const obstacle = below ? Math.max(168, center + 79) : Math.min(68, center - 78)
    gates.push({
      kind,
      x,
      y: center,
      center: i < 2 ? 190 : obstacle,
      half,
      angle,
      lock: -1,
      picked: false,
      broken: false,
      close: false,
    })
    // A single safe lane per block. Keep the column boundaries clear of
    // crystals, electrified ends and larger power-ups. Simulation order is x ascending.
    const rows = [3, 2, 1, 3, 1, 2, 2, 3, 1][i % 9]
    const power = i % 3 === 2 ? (['magnet', 'double', 'rush'] as const)[Math.floor(i / 3) % 3] : undefined
    const start = x - spacing
    // Keep pod and power positions stable across the economy update so an
    // in-flight run still has the same hazards and control changes on replay.
    const steps = Math.floor(spacing / 20)
    const special = (index: number, pod: boolean) => {
      const u = index / steps
      const mid = prev + (center - prev) * (0.5 - 0.5 * Math.cos(u * Math.PI))
      const y = Math.round(mid + (mount ? 0 : Math.sin(u * Math.PI) * (i % 2 ? -19 : 19)))
      pickups.push({ x: start + spacing * u, y, taken: 0, mount: pod, power: pod ? undefined : power })
    }
    const stripe = (left: number, right: number) => {
      const columns = 1 + Math.floor((right - left) / 18)
      const firstX = Math.round((left + right - (columns - 1) * 18) / 2)
      for (let col = 0; col < columns; col++) {
        for (let row = 0; row < rows; row++)
          pickups.push({
            x: firstX + col * 18,
            y: center + (2 * row - rows + 1) * 8,
            taken: 0,
            mount: false,
          })
      }
    }
    let left = start + (i === 0 ? 28 : 42)
    if (mount) {
      special(3, true)
      left = pickups[pickups.length - 1].x + 34
    }
    if (power) {
      const index = Math.floor(steps / 2)
      stripe(left, start + (spacing * index) / steps - 28)
      special(index, false)
      left = pickups[pickups.length - 1].x + 28
    }
    stripe(left, x - (kind === 'rotor' || angle !== 0 ? 44 : 32))
  }
  Object.assign(track, { seed, x, center, index })
}
export function newRun(seed: number, model: Chassis = 'bike', level = 0) {
  const track: Course = { track: level, seed, x: PILOT_X, center: 127, index: 0, gates: [], pickups: [] }
  extend(track, 2600)
  return {
    model,
    ...track,
    first: 0,
    coins: 0,
    rides: 0,
    mounted: false,
    boarded: -100,
    bailed: -100,
    jumps: 0,
    pressed: false,
    stroke: -100,
    landed: -100,
    coinAt: -100,
    next: 0,
    power: null as Power | null,
    powerUntil: 0,
    powered: -100,
    near: 0,
    nearAt: -100,
    revived: -100,
    mission: -100,
    flipped: false,
    warpY: 0,
    impact: -100,
    tick: 0,
    scroll: 0,
    meters: 0,
    y: 127,
    vy: 0,
    charge: 0,
    hit: -100,
    pickup: -100,
    blast: -100,
    blastY: 0,
    ended: false,
    crashed: false,
  }
}
export type Run = ReturnType<typeof newRun>

export function speed(tick: number, track = 0) {
  return TRACKS[track].pace + Math.min(45, tick / HZ)
}
// Shared by the renderer and collision checks. Both ends rotate around the hub.
export function arcVector(g: Gate, tick: number) {
  const a = g.angle + (g.kind === 'rotor' ? tick * 0.034 : 0)
  return { dx: Math.sin(a) * g.half, dy: Math.cos(a) * g.half }
}
export const MISSILE_LOCK = 112
export const LASER_WARN = 290
export const LASER_ON = 10
export const LASER_OFF = -36
export const missileOffset = (dx: number) => dx * 3.6
export const blinkTarget = (tick: number) => Math.round(119 + 83 * Math.sin(tick * 0.059))
export const RUN_BONUS = 10
export const RUN_TARGET = 50
function touches(g: Gate, dx: number, y: number, tick: number, margin = 0) {
  if (g.kind === 'rocket') return Math.abs(missileOffset(dx)) <= 22 && Math.abs(y - g.lock) < 16 + margin
  if (g.kind === 'laser') return dx <= LASER_ON && dx >= LASER_OFF && Math.abs(y - g.center) < 16 + margin
  const v = arcVector(g, tick)
  const dy = g.center - y
  const t = Math.max(-1, Math.min(1, -(dx * v.dx + dy * v.dy) / (g.half * g.half)))
  const radius = Math.abs(t) > 0.92 ? 17 : 13
  return (dx + t * v.dx) ** 2 + (dy + t * v.dy) ** 2 < (radius + margin) ** 2
}

export function steer(s: Run, down: boolean) {
  const tap = down && !s.pressed
  s.pressed = down
  if (!s.mounted) {
    if (down && s.y === FLOOR) s.vy = -67
    s.vy = Math.max(-164, Math.min(164, s.vy + (down ? -455 : 390) / HZ))
  } else if (s.model === 'mech') {
    if (tap && (s.y === FLOOR || s.jumps === 0)) {
      s.stroke = s.tick
      s.jumps = 1
      s.vy = -332
    }
    const hover = down && s.vy >= 0 && s.tick - s.stroke < 82
    s.vy = hover ? 18 : Math.min(380, s.vy + (s.vy < 0 ? 458 : 805) / HZ)
  } else if (s.model === 'gravity') {
    if (tap) {
      s.stroke = s.tick
      s.flipped = !s.flipped
      s.vy = s.flipped ? -156 : 156
    }
    s.vy = Math.max(-326, Math.min(326, s.vy + ((s.flipped ? -1 : 1) * 850) / HZ))
  } else if (s.model === 'blink') {
    if (tap && s.tick - s.stroke >= 19) {
      s.warpY = s.y
      s.stroke = s.tick
      s.y = blinkTarget(s.tick)
    }
    s.vy = 0
  } else if (s.model === 'bike') {
    if (tap && s.jumps < 2) {
      s.vy = s.jumps === 0 ? -320 : -258
      s.stroke = s.tick
      s.jumps++
    }
    // Releasing early cuts the jump short. Holding the button never auto-jumps.
    if (!down && s.vy < -185) s.vy = -185
    s.vy = Math.min(293, s.vy + (down && s.vy < 0 ? 465 : 583) / HZ)
  } else if (s.model === 'ray') {
    if (tap) {
      s.stroke = s.tick
      s.vy = -161
    }
    s.vy = Math.min(down ? 39 : 199, s.vy + (down ? 253 : 342) / HZ)
  } else {
    s.vy = Math.min(202, Math.max(-174, s.vy + (down ? 623 : -552) / HZ))
  }
  s.y += s.vy / HZ
  const top = s.mounted ? 30 : 23
  if (s.y <= top || s.y >= FLOOR) {
    if (s.y >= FLOOR) {
      if (s.vy > 66) {
        s.landed = s.tick
        if (s.mounted && s.model === 'mech') s.impact = s.tick
      }
      s.jumps = 0
    }
    s.y = Math.max(top, Math.min(FLOOR, s.y))
    s.vy = 0
  }
}

export function advance(s: Run, thrust: boolean) {
  if (s.ended) return
  if (s.x - s.scroll < 1600) {
    const drop = Math.max(0, s.next - 1)
    s.gates.splice(0, drop)
    s.next -= drop
    s.pickups.splice(0, s.first)
    s.first = 0
    extend(s, s.scroll + 2600)
  }
  s.tick++
  s.meters = Math.floor(s.tick / (HZ / 10))
  s.scroll += speed(s.tick, s.track) / HZ
  if (s.tick >= s.powerUntil) s.power = null
  steer(s, thrust)
  for (let i = s.first; i < s.pickups.length; i++) {
    const p = s.pickups[i],
      dx = p.x - s.scroll - PILOT_X
    if (dx > (s.power === 'magnet' ? 89 : 48)) break
    if (dx < -89) {
      s.first++
      continue
    }
    const radius = p.mount && !s.mounted ? 35 : p.power ? 29 : s.power === 'magnet' ? 88 : s.mounted ? 46 : 17
    if (!p.taken && dx * dx + (p.y - s.y) ** 2 <= radius * radius) {
      p.taken = s.tick
      if (p.mount && !s.mounted) {
        s.rides++
        s.mounted = true
        s.flipped = false
        s.stroke = -100
        s.boarded = s.tick
        s.jumps = 0
        s.vy *= 0.32
      } else if (p.power) {
        s.power = p.power
        s.powered = s.tick
        s.powerUntil = s.tick + (p.power === 'rush' ? 156 : 258)
      } else {
        s.coins += s.power === 'double' ? 2 : 1
        s.coinAt = s.tick
      }
    }
  }
  if (s.mission < 0 && s.coins >= RUN_TARGET && s.meters >= GOAL && s.rides >= 1) {
    s.mission = s.tick
    s.coins += RUN_BONUS
  }
  const g = s.gates[s.next]
  const dx = g.x - s.scroll - PILOT_X
  if (dx < -60) {
    if (g.close && !g.broken) {
      s.near++
      s.nearAt = s.tick
    }
    s.next++
  } else if (!g.broken) {
    if (g.kind === 'rocket' && dx > MISSILE_LOCK) g.lock = Math.round(s.y)
    const stomp =
      s.mounted &&
      s.model === 'mech' &&
      s.tick - s.impact < 17 &&
      dx >= -12 &&
      dx < 94 &&
      g.center > 120 &&
      (g.kind === 'arc' || g.kind === 'rotor')
    if (stomp || (s.power === 'rush' && dx < 69 && dx >= -15)) {
      g.broken = true
      s.blast = s.tick
      s.blastY = g.kind === 'rocket' ? g.lock : g.center
    } else if (
      g.kind === 'rocket' &&
      s.mounted &&
      s.model === 'drake' &&
      thrust &&
      dx >= 0 &&
      missileOffset(dx) < 82 &&
      Math.abs(g.lock - s.y) < 23
    ) {
      g.broken = true
      s.blast = s.tick
      s.blastY = g.lock
    } else if (
      dx <= 60 &&
      s.mounted &&
      s.model === 'blink' &&
      s.tick - s.stroke < 13 &&
      touches(g, dx, s.y, s.tick)
    ) {
      g.broken = true
    } else if (dx <= 60 && s.tick - s.bailed > 48 && touches(g, dx, s.y, s.tick)) {
      if (s.mounted) {
        s.mounted = false
        s.bailed = s.tick
        s.vy = -121
      } else if (s.charge === CHARGE) s.charge = 0
      else if (s.near >= 3 && s.revived < 0) {
        s.revived = s.tick
        s.vy = -127
      } else s.crashed = true
      if (!s.crashed) {
        g.broken = true
        s.hit = s.tick
      }
    } else if (!g.picked && Math.abs(dx) <= 12 && Math.abs(s.y - g.y) <= 17 && s.charge < CHARGE) {
      g.picked = true
      s.charge++
      s.pickup = s.tick
    }
    if (!g.close && !g.broken && dx <= 60 && touches(g, dx, s.y, s.tick, 10)) g.close = true
  }
  s.ended = s.crashed
}

export function replaySegment(s: Run, { ticks, edges, starter, track, from = 0 }: Trace) {
  if (
    (starter !== undefined && (typeof starter !== 'string' || !Object.hasOwn(START_POWER, starter))) ||
    !Number.isInteger(ticks) ||
    (track !== undefined && s.track !== track) ||
    s.tick !== from ||
    ticks <= from ||
    ticks - from > MAX_SEGMENT ||
    !Array.isArray(edges) ||
    edges.length > ticks ||
    edges.some((t, i) => !Number.isInteger(t) || t < from || t >= ticks || (i && t <= edges[i - 1]))
  )
    return null
  if (!from && starter) startPower(s, starter)
  let i = 0
  let held = s.pressed
  while (s.tick < ticks && !s.ended) {
    if (edges[i] === s.tick) {
      i++
      held = !held
    }
    advance(s, held)
  }
  return s.tick === ticks ? s : null
}
export function replayRun(seed: number, trace: Trace, model: Chassis = 'bike') {
  if (trace.track !== undefined && !validTrack(trace.track)) return null
  const s = replaySegment(newRun(seed, model, trace.track), trace)
  return s?.ended ? s : null
}

export function replay(seed: number, trace: Trace, model: Chassis = 'bike') {
  return replayRun(seed, trace, model)?.meters ?? null
}
