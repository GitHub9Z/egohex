import type { Chassis, RideId } from './jetMounts'
// Fixed 60 Hz simulation. Viewport, costume, frame rate and visual effects never
// change the course or the collision boxes. The server replays only input edges.
export const HZ = 60
export const MAX_TICKS = HZ * 90
export const GOAL = 100
// Basis points keep the displayed odds and server lottery identical.
export function runOdds(meters: number) {
  if (meters < GOAL) return 0
  const extra = Math.min(800, meters - GOAL)
  return 2500 + 15 * Math.min(extra, 200) + 5 * Math.max(0, extra - 200)
}
// Coins affect the existing daily draw only. Keep distance odds strictly increasing.
export const COIN_STEP = 10
export const MAX_COIN_BOOST = 10
export function coinBoost(coins: number) {
  return Math.min(MAX_COIN_BOOST, Math.floor(coins / COIN_STEP)) * 100
}
export function flightOdds(meters: number, coins: number) {
  return meters < GOAL ? 0 : runOdds(meters) + coinBoost(coins)
}
export const percent = (bp: number) => Number((bp / 100).toFixed(2)) + '%'
// Conditional on a win. A single uniform roll covers both the hit and the amount.
export const AMOUNTS = [850, 120, 25, 4, 1] as const
export const LOT_SIZE = 10000 * 1000
export function runPrize(chance: number, roll: number) {
  if (!Number.isInteger(roll) || roll < 0 || roll >= LOT_SIZE) throw new RangeError('Invalid roll')
  for (const [index, weight] of AMOUNTS.entries()) {
    roll -= chance * weight
    if (roll < 0) return index + 1
  }
  return 0
}
export const HEIGHT = 240
export const PILOT_X = 86
export const FLOOR = 213
export const CHARGE = 3
export type RunStats = { best: number; claimed: boolean }
export type Ticket = RunStats & { id: string; seed: number; ride: RideId }
export type Receipt = RunStats & {
  meters: number
  coins: number
  totalCoins: number
  rides: number
  chance: number
  award?: number
  dailyFlight?: number
}
export type Trace = { id: string; ticks: number; edges: number[]; starter?: Power }
export const POWERS = { magnet: '磁力全开', rush: '破障冲锋', double: '双倍金币' } as const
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

export function newRun(seed: number, model: Chassis = 'bike') {
  const gates: Gate[] = []
  const pickups: Pickup[] = []
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return (seed >>> 8) % n
  }
  let x = PILOT_X,
    center = 127
  while (x < 13200) {
    const i = gates.length
    const prev = center
    const kind =
      i < 3 ? 'arc' : i % 7 === 3 ? 'rocket' : i % 7 === 5 ? 'laser' : i % 7 === 0 || rand(5) === 0 ? 'rotor' : 'arc'
    const below = i < 2 || (i > 2 && (prev >= 157 || (prev > 88 && rand(2) === 0)))
    const mount = i % 7 === 1
    const spacing = i === 0 ? 170 : mount ? 218 : kind === 'rocket' ? 245 : kind === 'laser' ? 226 : 155 + rand(46)
    x += spacing
    // Each phrase leaves room to switch controls, then introduces a hazard.
    center = i < 2 ? 119 : i === 2 ? 153 : below ? 75 + rand(43) : 137 + rand(40)
    const half = kind === 'rotor' ? 29 + rand(9) : 25 + rand(16)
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
  return {
    model,
    gates,
    pickups,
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

export function speed(tick: number) {
  return 100 + Math.min(60, tick / HZ)
}
// Shared by the renderer and collision checks. Both ends rotate around the hub.
export function arcVector(g: Gate, tick: number) {
  const a = g.angle + (g.kind === 'rotor' ? tick * 0.034 : 0)
  return { dx: Math.sin(a) * g.half, dy: Math.cos(a) * g.half }
}
export const MISSILE_LOCK = 112
export const LASER_ON = 21
export const LASER_OFF = -24
export const missileOffset = (dx: number) => dx * 3.6
export const blinkTarget = (tick: number) => Math.round(119 + 83 * Math.sin(tick * 0.059))
export const RUN_BONUS = 10
export const RUN_TARGET = 50
export const RUN_TASKS = `骑乘 1 次 · 收集 ${RUN_TARGET} 金币 · 飞满 ${GOAL} 米`
function touches(g: Gate, dx: number, y: number, tick: number, margin = 0) {
  if (g.kind === 'rocket') return Math.abs(missileOffset(dx)) <= 22 && Math.abs(y - g.lock) < 16 + margin
  if (g.kind === 'laser') return dx <= LASER_ON && dx >= LASER_OFF && Math.abs(y - g.center) < 16 + margin
  const v = arcVector(g, tick)
  const dy = g.center - y
  const t = Math.max(-1, Math.min(1, -(dx * v.dx + dy * v.dy) / (g.half * g.half)))
  const radius = Math.abs(t) > 0.92 ? 17 : 13
  return (dx + t * v.dx) ** 2 + (dy + t * v.dy) ** 2 < (radius + margin) ** 2
}

function steer(s: Run, down: boolean) {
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
  s.tick++
  s.meters = Math.floor(s.tick / (HZ / 10))
  s.scroll += speed(s.tick) / HZ
  if (s.tick >= s.powerUntil) s.power = null
  steer(s, thrust)
  for (let i = s.first; i < s.pickups.length; i++) {
    const p = s.pickups[i],
      dx = p.x - s.scroll - PILOT_X
    if (dx > (s.power === 'magnet' ? 89 : 48)) break
    if (dx < -55) {
      s.first++
      continue
    }
    const radius = p.mount ? 35 : p.power ? 29 : s.power === 'magnet' ? 88 : s.mounted ? 46 : 17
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
  s.ended = s.crashed || s.tick === MAX_TICKS
}

export function replayRun(seed: number, { ticks, edges, starter }: Trace, model: Chassis = 'bike') {
  if (
    (starter !== undefined && (typeof starter !== 'string' || !Object.hasOwn(START_POWER, starter))) ||
    !Number.isInteger(ticks) ||
    ticks < 1 ||
    ticks > MAX_TICKS ||
    !Array.isArray(edges) ||
    edges.length > ticks ||
    edges.some((t, i) => !Number.isInteger(t) || t < 0 || t >= ticks || (i && t <= edges[i - 1]))
  )
    return null
  const s = newRun(seed, model)
  if (starter) startPower(s, starter)
  let i = 0
  while (s.tick < ticks && !s.ended) {
    if (edges[i] === s.tick) i++
    advance(s, i % 2 === 1)
  }
  return s.tick === ticks && s.ended ? s : null
}

export function replay(seed: number, trace: Trace, model: Chassis = 'bike') {
  return replayRun(seed, trace, model)?.meters ?? null
}
