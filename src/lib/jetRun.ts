import { ACTION_INTERVAL, activeSkill, applyAction, CHARGE, type Action } from './jetSkills'
import {
  advanceHunt,
  makeCache,
  newHunt,
  METRE,
  placeExit,
  type Cargo,
  type Cache,
  type Hunt,
} from './jetLoot'
import type { Perks } from './miniPerks'
import type { Chassis } from './jetMounts'
// Fixed 60 Hz simulation. Viewport, costume, frame rate and visual effects never
// change the course or the collision boxes. The server replays input edges and discrete actions.
export const HZ = 60
// Limit work per request only. The race itself has no time or distance cap.
export const MAX_SEGMENT = HZ * 90
export const CHECKPOINT = HZ * 30
export const FLIGHT_TICK = HZ * 10
export const GOAL = 100
export const TRACKS = [
  { name: '浮空原野', scene: 'polar', difficulty: '轻松', rate: 1, pace: 100, goals: [400, 800, 1500, 2500] },
  {
    name: '极光雪夜',
    scene: 'tide',
    difficulty: '进阶',
    rate: 1.25,
    pace: 110,
    goals: [350, 700, 1200, 2000],
  },
  {
    name: '霓虹港口',
    scene: 'prism',
    difficulty: '困难',
    rate: 1.5,
    pace: 120,
    goals: [300, 600, 1000, 1600],
  },
  {
    name: '赤月火山',
    scene: 'rift',
    difficulty: '极限',
    rate: 1.75,
    pace: 130,
    goals: [250, 500, 800, 1200],
  },
] as const
export const validTrack = (track: number) => Number.isInteger(track) && track >= 0 && track < TRACKS.length

export type RunDay = { runDate: string; dailyUnits: number; dailyBonus: number }

// Keep the existing fixed-time save points independent of score and speed.
export function isRunCheckpoint(tick: number, track: number) {
  if (tick < FLIGHT_TICK || tick % (HZ / 10) !== 0) return false
  return (
    (tick - FLIGHT_TICK) % CHECKPOINT === 0 ||
    TRACKS[track].goals.some((meters) => tick === meters * (HZ / 10))
  )
}

// Integer ten-thousandths. No tier or daily cap on distance or pickups.
export function flightUnits(meters: number, coins: number, track = 0, perks?: Perks) {
  const score = meters * 8 * (100 + (perks?.miles ?? 0)) + coins * 24 * (100 + (perks?.coin ?? 0))
  return Math.floor((score * TRACKS[track].rate) / 100)
}

export const dayUnits = (day: RunDay) => day.dailyUnits + Math.round(day.dailyBonus * 10000)

// Preserve historical same-day milestones in the ledger, without awarding new ones.
export function flightCredit(meters: number, coins: number, track: number, day: RunDay, previous?: Receipt) {
  const dayStartMeters =
    previous && previous.runDate !== day.runDate ? previous.meters : (previous?.dayStartMeters ?? 0)
  const prior = previous ? flightUnits(previous.meters, previous.coins, track) : 0
  const delta = Math.max(0, flightUnits(meters, coins, track) - prior)
  return {
    sparks: (Math.round((previous?.gross ?? previous?.sparks ?? 0) * 10000) + delta) / 10000,
    runDate: day.runDate,
    dayStartMeters,
    bonus: previous?.bonus ?? 0,
    dailyUnits: day.dailyUnits + delta,
    dailyBonus: day.dailyBonus,
    delta,
  }
}

// Split in ten-thousandths. A checkpoint only pays the new segment, including
// when a run crosses midnight or started under the older whole-spark rules.
export function settleFlight(credit: ReturnType<typeof flightCredit>, previous?: Receipt) {
  const { sparks: gross, runDate, dayStartMeters, bonus, dailyUnits, dailyBonus } = credit
  const units = Math.round(gross * 10000)
  const shareUnits = Math.floor(units / 20)
  const shareDelta = shareUnits - Math.round((previous?.share ?? 0) * 10000)
  const paidUnits = credit.delta - shareDelta
  const sparks = (Math.round((previous?.sparks ?? 0) * 10000) + paidUnits) / 10000
  return {
    paidUnits,
    shareDelta,
    receipt: {
      runDate,
      dayStartMeters,
      bonus,
      dailyUnits,
      dailyBonus,
      gross,
      sparks,
      share: shareUnits / 10000,
    },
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
  const progress = Math.max(0, Math.min(1, (meters - GOAL) / 800))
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
// Native builds omit the web-only card modes entirely. The server still
// replays previous tickets using the version established at launch.
declare const RUNES_ONLY: boolean
export const RUNE_RUSH = [12, 16, 19, 22, 36, 50, 82] as const
export const runeMeters = (s: Run, aim: number) =>
  Math.round((RUNE_RUSH[aim] * (100 + (s.perks?.rush ?? 0))) / 100)
export const runePrecision = (delta: number) => (Math.abs(delta) <= 9 ? 2 : Math.abs(delta) <= 19 ? 1 : 0)
// One physical card per rank/suit pair. Rank 0 is ace, suit 0 is spades.
// Only the 0..2 held cards constrain the next draw. Passing a gate doesn't
// advance a hidden deck or change the obstacle generator.
export const SUITS = ['♠', '♥', '♣', '♦'] as const
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export const HANDS = [
  { name: '散牌', meters: 12 },
  { name: '对子', meters: 22 },
  { name: '顺子', meters: 36 },
  { name: '金花', meters: 50 },
  { name: '顺金', meters: 82 },
  { name: '豹子', meters: 120 },
] as const
export function handRank(cards: readonly number[]) {
  const [a, b, c] = cards.map((card) => card % 13).sort((x, y) => x - y)
  if (a === c) return 5
  const sameSuit = cards.every((card) => Math.floor(card / 13) === Math.floor(cards[0] / 13))
  const straight = (a + 1 === b && b + 1 === c) || (a === 0 && b === 11 && c === 12)
  if (straight) return sameSuit ? 4 : 2
  if (sameSuit) return 3
  return a === b || b === c ? 1 : 0
}

const upgrades = new Map<number, number[]>()
export function gateCard(g: Gate, held: readonly number[]) {
  // Independent seeded luck. Keep previews and the server's draw identical.
  if (held.length && g.lucky) {
    if (held.length === 1) {
      const suit = Math.floor(held[0] / 13),
        rank = held[0] % 13
      if (g.draw < 0.32) return ((suit + 1 + Math.floor((g.draw / 0.32) * 3)) % 4) * 13 + rank
      return suit * 13 + ((rank + 1 + Math.floor(((g.draw - 0.32) / 0.68) * 12)) % 13)
    }
    const key = held[0] * 52 + held[1]
    let options = upgrades.get(key)
    if (!options) {
      options = []
      let best = 1
      for (let c = 0; c < 52; c++) {
        if (held.includes(c)) continue
        const rank = handRank([held[0], held[1], c])
        if (rank > best) {
          best = rank
          options.length = 0
        }
        if (rank === best && rank >= 2) options.push(c)
      }
      upgrades.set(key, options)
    }
    if (options.length) return options[Math.floor(g.draw * options.length)]
  }
  let card = Math.floor(g.draw * (52 - held.length))
  for (const skip of [...held].sort((a, b) => a - b)) if (card >= skip) card++
  return card
}

export const MOUNT_GUARD = HZ * 1.5
export { METRE }
export const guarding = (s: Run) => s.mounted && s.tick - s.boarded < MOUNT_GUARD + (s.perks?.guard ?? 0)
export const canMount = (s: Run, worldX: number) => !s.mounted && worldX >= s.nextMount
export const rushing = (s: Run) => s.scroll < s.rushEnd

export type TrackRecord = { name: string; meters: number; mine: boolean }
export type RunStats = RunDay & { best: number; claimed: boolean; records?: (TrackRecord | null)[] }
export type Ticket = RunStats & { id: string; seed: number }
export type Receipt = RunStats & {
  dayStartMeters: number
  bonus: number
  meters: number
  coins: number
  gross: number
  share: number
  sparks: number
  rides: number
  odds: number[]
  slot: boolean
  track: number
  award?: number
  cargo?: Cargo
  dailyFlight?: number
}
export type Trace = {
  track?: number
  id: string
  ticks: number
  edges: number[]
  actions?: Action[]
  starter?: Starter
  from?: number
  extract?: boolean
  exit?: boolean
}
export const POWERS = {
  magnet: '磁力全开',
  rush: '破障冲锋',
  double: '双倍拾取',
  shield: '护盾',
  slow: '时空缓流',
  stream: '星屑航道',
  slot: '火花老虎机',
} as const
export type Power = keyof typeof POWERS
export const START_POWER = { magnet: 4, double: 4, rush: 3 }
export type Starter = keyof typeof START_POWER
type RegularDrop = Exclude<Power, 'slot'>
const dropTicks: Record<RegularDrop, number> = {
  magnet: 258,
  double: 258,
  rush: 156,
  shield: 0, // Permanent until spent. Does not replace a timed drop.
  slow: 192,
  stream: 204,
}
const drops = Object.keys(dropTicks) as RegularDrop[]
export function startPower(s: Run, key: Starter) {
  if (s.tick !== 0) return
  s.starter = key
  s.power = key
  s.powerUntil = START_POWER[key] * HZ + (s.perks?.launch ?? 0)
  s.powered = 0
}
type Pickup = { power?: Power; x: number; y: number; taken: number; mount: boolean }

export type Gate = {
  cache?: Cache
  kind: 'arc' | 'rotor' | 'laser' | 'rocket'
  x: number
  y: number
  lucky?: boolean
  draw: number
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
  slotAt: number
  hunt?: Hunt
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
    // Keep the introductory die. Later rolls are at least two phrases apart.
    const mount = i % 14 === 1
    const density = Math.min(1, Math.max(0, x - 1000) / 6500)
    const spacing =
      i === 0
        ? 170
        : mount
          ? 218
          : kind === 'rocket'
            ? 245
            : kind === 'laser'
              ? 330
              : 155 + rand(46) - level * 4 - Math.round(density * 30)
    x += spacing
    // Each phrase leaves room to switch controls, then introduces a hazard.
    center = i < 2 ? 119 : i === 2 ? 153 : below ? 75 + rand(43) : 137 + rand(40)
    const half = (kind === 'rotor' ? 29 + rand(9) : 25 + rand(16)) + (i < 3 ? 0 : level * 2)
    const angle = kind === 'rotor' ? rand(63) * 0.1 : i < 2 ? 0 : (rand(3) - 1) * 0.79
    const obstacle = below ? Math.max(168, center + 79) : Math.min(68, center - 78)
    gates.push({
      ...(track.hunt && !mount && i % 3 === 0
        ? { cache: makeCache(seed, i, level, x - spacing / 2, center) }
        : {}),
      kind,
      x,
      y: center,
      lucky: Math.imul(seed ^ (seed >>> 11) ^ (i * 97), 0x27d4eb2d) >>> 0 < 0.22 * 2 ** 32,
      draw: (Math.imul(seed ^ (seed >>> 15) ^ i, 0x85ebca6b) >>> 0) / 2 ** 32,
      center: i < 2 ? 190 : obstacle,
      half,
      angle,
      lock: -1,
      picked: false,
      broken: false,
      close: false,
    })
    // A single safe lane per block. Keep the column boundaries clear of
    // cards, electrified ends and larger power-ups. Simulation order is x ascending.
    const rows = [3, 2, 1, 3, 1, 2, 2, 3, 1][i % 9]
    // Derive a separate drop roll without consuming the obstacle generator.
    const roll = Math.imul(seed ^ (seed >>> 16) ^ i, 0x9e3779b1) >>> 0
    const candidate = drops[(roll >>> 8) % drops.length]
    // One shield per ~54 obstacles on average, down from one per 18.
    const regular =
      i % 3 === 2 && !mount && (candidate !== 'shield' || roll % 3 === 0) ? candidate : undefined
    // Use spare lanes and a separate roll so the other powers and obstacles keep their timings.
    const slot = track.slotAt === 0 && i % 3 === 1 && !mount && roll >>> 30 === 0
    const power = slot ? 'slot' : regular
    const start = x - spacing
    const steps = Math.floor(spacing / 20)
    const special = (index: number, pod: boolean) => {
      const u = index / steps
      const mid = prev + (center - prev) * (0.5 - 0.5 * Math.cos(u * Math.PI))
      const y = Math.round(mid + (mount || slot ? 0 : Math.sin(u * Math.PI) * (i % 2 ? -19 : 19)))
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
  if (track.hunt) placeExit(track.hunt, gates, PILOT_X)
  Object.assign(track, { seed, x, center, index })
}
// Stored model names also identify existing skin purchases. A separate random
// stream keeps the course invariant when the player skips a die.
export const DRAGONS = [
  'bike',
  'mech',
  'gravity',
  'ray',
  'blink',
  'drake',
] as const satisfies readonly Chassis[]
export function newRun(
  seed: number,
  model: Chassis = 'bike',
  level = 0,
  rewardsEnabled = true,
  precision = false,
  perks?: Perks,
) {
  const track: Course = {
    track: level,
    seed,
    x: PILOT_X,
    center: 127,
    index: 0,
    gates: [],
    pickups: [],
    slotAt: rewardsEnabled ? 0 : -1,
    ...(rewardsEnabled ? { hunt: newHunt(seed, level) } : {}),
  }
  extend(track, 2600)
  return {
    model,
    precision,
    perks,
    dragonSeed: (seed ^ 0xa511e9b3) >>> 0,
    ...track,
    energy: 0,
    skillUntil: 0,
    cast: -100,
    acted: -100,
    tools: [] as string[],
    paidPowerUntil: 0,
    discarded: -100,
    starter: null as Starter | null,
    tapped: -100,
    released: -100,
    streak: 0,
    blocked: '' as '' | 'shield' | 'rush' | 'fire' | 'mount',
    hand: [] as number[],
    lastHand: [] as number[],
    dealt: -100,
    handRank: -1,
    rushEnd: 0,
    nextMount: 0,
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
    power: null as Exclude<RegularDrop, 'shield'> | null,
    powerUntil: 0,
    streamY: 127,
    powered: -100,
    near: 0,
    nearAt: -100,
    nearBonus: -100,
    shield: false,
    blastX: 0,
    goalTick: -1,
    mission: -100,
    flipped: false,
    warpY: 0,
    impact: -100,
    tick: 0,
    scroll: 0,
    meters: 0,
    y: 127,
    vy: 0,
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
  const seconds = tick / HZ
  // Accelerate earlier, preserving the laser warning window at top speed.
  return TRACKS[track].pace + (130 * seconds) / (seconds + 58)
}
// Shared by the renderer and collision checks. Both ends rotate around the hub.
export function arcVector(g: Gate, tick: number) {
  const a = g.angle + (g.kind === 'rotor' ? tick * 0.034 : 0)
  return { dx: Math.sin(a) * g.half, dy: Math.cos(a) * g.half }
}
export const MISSILE_LOCK = 112
export const LASER_WARN = 410
export const LASER_ON = 10
export const LASER_OFF = -36
export const missileOffset = (dx: number) => dx * 3.6
export const BLINK_COOLDOWN = 51
export const blinkTarget = (tick: number) => Math.round(119 + 60 * Math.sin(tick * 0.057))
export const RUN_BONUS = 10
export const RUN_TARGET = 50
// Sweep the missile nose/body across the pilot's central silhouette. A rider
// sits above the saddle (below it in reversed gravity). Wings and tail are safe.
function missileHit(s: Run, g: Gate, dx: number, step: number, previousY: number, margin: number) {
  const reach = (s.mounted ? 31 : 24) + margin
  const end = missileOffset(dx)
  const travel = missileOffset(step)
  const enter = Math.max(0, 1 + (end - reach) / travel)
  const leave = Math.min(1, 1 + (end + reach) / travel)
  if (enter > leave) return false
  const dy = s.y - previousY
  const y1 = previousY + dy * enter
  const y2 = previousY + dy * leave
  const reversed = s.mounted && s.model === 'gravity' && s.flipped
  const above = s.mounted && !reversed ? 35 : 19
  const below = reversed ? 35 : 18
  return g.lock >= Math.min(y1, y2) - above - margin && g.lock <= Math.max(y1, y2) + below + margin
}

function touches(g: Gate, dx: number, y: number, tick: number, margin = 0) {
  if (g.kind === 'laser') return dx <= LASER_ON && dx >= LASER_OFF && Math.abs(y - g.center) < 16 + margin
  const v = arcVector(g, tick)
  const dy = g.center - y
  const t = Math.max(-1, Math.min(1, -(dx * v.dx + dy * v.dy) / (g.half * g.half)))
  const radius = Math.abs(t) > 0.92 ? 17 : 13
  return (dx + t * v.dx) ** 2 + (dy + t * v.dy) ** 2 < (radius + margin) ** 2
}

export function steer(s: Run, down: boolean) {
  const tap = down && !s.pressed
  if (tap) s.tapped = s.tick
  if (!down && s.pressed) s.released = s.tick
  s.pressed = down
  if (!s.mounted) {
    if (down && s.y === FLOOR) s.vy = -67
    // A short squeeze brakes a fall immediately. It cannot stack upward
    // velocity by rapid tapping or increase the maximum ascent speed.
    else if (tap && s.vy > 0) s.vy *= 0.76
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
    if (tap && s.tick - s.stroke >= 12) {
      s.stroke = s.tick
      s.flipped = !s.flipped
      s.vy = s.flipped ? -130 : 130
    }
    s.vy = Math.max(-272, Math.min(272, s.vy + ((s.flipped ? -1 : 1) * 690) / HZ))
  } else if (s.model === 'blink') {
    if (tap && s.tick - s.stroke >= BLINK_COOLDOWN) {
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
      s.vy = -167
    }
    s.vy = Math.min(down ? 39 : 199, s.vy + (down ? 253 : 342) / HZ)
  } else {
    s.vy = Math.min(150, Math.max(-135, s.vy + (down ? 360 : -320) / HZ))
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

export function worldSpeed(s: Run) {
  const pace = speed(s.tick, s.track)
  const skill = activeSkill(s)
  const normal =
    pace *
    (skill === 'bike'
      ? 1.95
      : skill === 'gravity'
        ? 0.5
        : s.power === 'slow'
          ? 0.58
          : s.power === 'rush'
            ? 1.19
            : 1)
  if (!rushing(s)) return normal
  // Prorate the last boosted tick, even when another timed pickup is active.
  const boost = pace * (skill === 'bike' ? 2.1 : skill === 'gravity' ? 1.1 : 1.65)
  const fraction = Math.min(1, ((s.rushEnd - s.scroll) * HZ) / boost)
  return boost * fraction + normal * (1 - fraction)
}
export function streamHeight(s: Run, age: number) {
  return Math.round(s.streamY + 36 * Math.sin((age * Math.PI) / 84))
}
export function bikeBurst(s: Run) {
  return s.mounted && s.model === 'bike' && s.jumps === 2 && s.tick - s.stroke < 21
}

// Compensate for the time each chassis spends away from the central pickup rows.
const mountRange: Record<Chassis, number> = { bike: 63, mech: 55, blink: 51, gravity: 20, drake: 31, ray: 42 }
function triggerRush(s: Run, rank: number, meters: number) {
  s.lastHand = s.hand
  s.hand = []
  s.handRank = rank
  s.dealt = s.tick
  s.rushEnd = Math.max(s.scroll, s.rushEnd) + meters * METRE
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
  if (s.tick >= s.powerUntil) s.power = null
  const skill = activeSkill(s)
  const vortex = skill === 'ray'
  const previousY = s.y
  const step = worldSpeed(s) / HZ
  const lastCoin = s.coinAt
  const previousCoins = s.coins
  const inRush = rushing(s)
  s.scroll += step
  s.meters = Math.floor(s.scroll / METRE)
  if (s.goalTick < 0 && s.meters >= GOAL) s.goalTick = s.tick
  steer(s, thrust)
  const age = s.tick - s.powered
  if (s.power === 'stream' && age % 12 === 0 && Math.abs(s.y - streamHeight(s, age)) < 26) {
    s.coins += 3
    s.coinAt = s.tick
  }
  const attraction = s.perks?.magnet ?? 0
  const range = (vortex ? 138 : 89) + attraction
  for (let i = s.first; i < s.pickups.length; i++) {
    const p = s.pickups[i],
      dx = p.x - s.scroll - PILOT_X
    if (dx > range) break
    if (dx < -range) {
      s.first++
      continue
    }
    const baseRadius = vortex
      ? 138
      : p.mount && canMount(s, p.x)
        ? 42
        : p.power
          ? s.mounted
            ? 42
            : 35
          : s.power === 'magnet'
            ? 88
            : s.mounted
              ? mountRange[s.model] + 5
              : 22
    const radius =
      baseRadius +
      (p.power || (p.mount && canMount(s, p.x)) ? (vortex ? 0 : (s.perks?.pickup ?? 0)) : attraction)
    if (!p.taken && dx * dx + (p.y - s.y) ** 2 <= radius * radius) {
      p.taken = s.tick
      if (p.mount && canMount(s, p.x)) {
        s.dragonSeed = (Math.imul(s.dragonSeed, 1664525) + 1013904223) >>> 0
        s.model = DRAGONS[Math.floor((s.dragonSeed / 2 ** 32) * DRAGONS.length)]
        s.energy = Math.round((CHARGE * (s.perks?.charge ?? 0)) / 100)
        s.rides++
        s.mounted = true
        s.flipped = false
        s.stroke = -100
        s.boarded = s.tick
        s.jumps = 0
        s.vy *= 0.32
      } else if (p.power === 'slot') {
        s.slotAt = s.tick
        // The next stretch may already be generated. Turn future machines into normal coins.
        for (let j = i + 1; j < s.pickups.length; j++) {
          if (s.pickups[j].power === 'slot') s.pickups[j].power = undefined
        }
      } else if (p.power === 'shield') {
        if (s.shield) {
          s.coins += 3
          s.coinAt = s.tick
        } else {
          s.shield = true
          s.pickup = s.tick
        }
      } else if (p.power && s.power && s.tick < s.paidPowerUntil) {
        // Field drops cannot replace a purchased effect before it expires.
        s.coins += 3
        s.coinAt = s.tick
      } else if (p.power) {
        s.power = p.power
        s.powered = s.tick
        s.powerUntil = s.tick + dropTicks[p.power] + (s.perks?.duration ?? 0)
        if (p.power === 'stream') s.streamY = Math.min(170, Math.max(66, Math.round(s.y)))
      } else {
        s.coins += s.power === 'double' || skill === 'blink' ? 2 : 1
        s.coinAt = s.tick
      }
    }
  }
  if (s.coinAt === s.tick) s.streak = (s.tick - lastCoin <= 24 ? s.streak : 0) + s.coins - previousCoins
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
      if (s.near % 3 === 0) {
        s.nearBonus = s.tick
        s.coins += 6
        s.coinAt = s.tick
      }
    }
    s.next++
  } else {
    // Resolve a third card before contact so its protection starts immediately.
    if (
      !g.picked &&
      Math.abs(dx) <= 19 &&
      (skill === 'gravity' || Math.abs(s.y - g.y) <= (s.mounted ? 33 : 26))
    ) {
      g.picked = true
      s.pickup = s.tick
      if ((typeof RUNES_ONLY !== 'undefined' && RUNES_ONLY) || s.precision) {
        s.hand.push(runePrecision(Math.max(0, Math.abs(s.y - g.y) - (s.perks?.aim ?? 0))))
        if (s.hand.length === 3) {
          const aim = s.hand[0] + s.hand[1] + s.hand[2]
          triggerRush(s, aim, runeMeters(s, aim))
        }
      } else {
        s.hand.push(gateCard(g, s.hand))
        if (s.hand.length === 3) {
          const rank = handRank(s.hand)
          triggerRush(s, rank, HANDS[rank].meters)
        }
      }
    }
    if (!g.broken) {
      const missile = g.kind === 'rocket'
      if (missile && (dx > MISSILE_LOCK || g.lock < 0)) g.lock = Math.round(s.y)
      // Teleportation has no path through the space between the two positions.
      const startY = s.mounted && s.model === 'blink' && s.stroke === s.tick ? s.y : previousY
      const overlaps = (margin: number) =>
        missile ? missileHit(s, g, dx, step, startY, margin) : touches(g, dx, s.y, s.tick, margin)
      const stomp =
        s.mounted &&
        s.model === 'mech' &&
        s.tick - s.impact < 12 &&
        dx >= -12 &&
        dx < 52 &&
        (g.kind === 'arc' || g.kind === 'rotor') &&
        touches(g, dx, FLOOR, s.tick, Math.min(60, 10 + (s.tick - s.impact) * 5))
      const ram =
        bikeBurst(s) &&
        (g.kind === 'arc' || g.kind === 'rotor') &&
        dx >= -12 &&
        dx < 53 &&
        touches(g, dx - 19, s.y, s.tick, 12)
      const contact = dx <= 60 && overlaps(0)
      const intercept =
        g.kind === 'rocket' &&
        s.mounted &&
        s.model === 'drake' &&
        thrust &&
        dx >= 0 &&
        missileOffset(dx) < 66 &&
        Math.abs(g.lock - s.y) < 17
      const protectedByRush = inRush || rushing(s) || s.power === 'rush'
      const invulnerable = skill === 'bike' || skill === 'mech' || skill === 'blink'
      if (
        (skill === 'drake' && dx <= 148) ||
        stomp ||
        ram ||
        intercept ||
        ((protectedByRush || guarding(s) || invulnerable) && contact)
      ) {
        g.broken = true
        s.blocked = missile ? (intercept ? 'fire' : protectedByRush ? 'rush' : 'mount') : ''
      } else if (contact && (missile || s.tick - s.bailed > 36)) {
        s.blocked = ''
        if (s.mounted && !missile) {
          s.mounted = false
          s.energy = 0
          s.skillUntil = 0
          s.bailed = s.tick
          s.nextMount = s.scroll + PILOT_X + 120 * METRE
          s.vy = -121
        } else if (s.shield) {
          s.shield = false
          if (missile) s.blocked = 'shield'
        } else {
          s.crashed = true
          if (missile) g.broken = true
        }
        if (!s.crashed) {
          g.broken = true
          s.hit = s.tick
        }
      }
      if (g.broken) {
        s.blast = s.tick
        s.blastX = PILOT_X + (g.kind === 'rocket' ? missileOffset(dx) : g.kind === 'laser' ? 0 : dx)
        s.blastY = g.kind === 'rocket' ? g.lock : g.center
      }
      if (!g.close && !g.broken && dx <= 60 && overlaps(10)) g.close = true
    }
  }
  advanceHunt(s, PILOT_X, inRush || rushing(s) || s.power === 'rush' || skill === 'bike', skill)
  if (s.mounted && !skill)
    s.energy = Math.min(
      CHARGE,
      s.energy +
        1 +
        Math.min(18, (s.coins - previousCoins) * 4) +
        (s.pickup === s.tick ? 24 : 0) +
        (s.hunt?.found === s.tick ? 36 : 0),
    )
  s.ended = s.crashed
}

export function replaySegment(s: Run, { ticks, edges, actions = [], starter, track, from = 0 }: Trace) {
  if (
    (starter !== undefined && (typeof starter !== 'string' || !Object.hasOwn(START_POWER, starter))) ||
    !Number.isInteger(ticks) ||
    (track !== undefined && s.track !== track) ||
    s.tick !== from ||
    ticks <= from ||
    ticks - from > MAX_SEGMENT ||
    !Array.isArray(edges) ||
    (from > 0 && starter !== undefined && s.starter !== starter) ||
    !Array.isArray(actions) ||
    actions.length > Math.ceil((ticks - from) / ACTION_INTERVAL) ||
    edges.length > ticks - from ||
    edges.some((t, i) => !Number.isInteger(t) || t < from || t >= ticks || (i && t <= edges[i - 1]))
  )
    return null
  if (!from && starter) startPower(s, starter)
  let i = 0
  let a = 0
  let held = s.pressed
  while (s.tick < ticks && !s.ended) {
    if (edges[i] === s.tick) {
      i++
      held = !held
    }
    if (a < actions.length && actions[a]?.[0] === s.tick && !applyAction(s, actions[a++])) return null
    advance(s, held)
  }
  return a === actions.length && s.tick === ticks ? s : null
}
export function replayRun(seed: number, trace: Trace, model: Chassis = 'bike') {
  if (trace.track !== undefined && !validTrack(trace.track)) return null
  const s = replaySegment(newRun(seed, model, trace.track), trace)
  return s?.ended ? s : null
}

export function replay(seed: number, trace: Trace, model: Chassis = 'bike') {
  return replayRun(seed, trace, model)?.meters ?? null
}
