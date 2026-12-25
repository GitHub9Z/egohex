import { rule, baseline, weights } from '@/lib/miniBalance'
import { ACTION_INTERVAL, activeSkill, applyAction, type Action } from './jetSkills'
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
import { drawOffer, pickCard, type CardId } from './jetCards'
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
  Math.round((rule('rune' + aim) * (100 + (s.perks?.rush ?? 0))) / 100)
export const runePrecision = (delta: number) =>
  Math.abs(delta) <= rule('aim2') ? 2 : Math.abs(delta) <= rule('aim1') ? 1 : 0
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

export const MOUNT_GUARD = baseline.guard
export { METRE }
export const guarding = (s: Run) => s.mounted && s.tick - s.boarded < rule('guard') + (s.perks?.guard ?? 0)
export const canMount = (s: Run, worldX: number) => !s.mounted && worldX >= s.nextMount
// Launch assist: a fresh pilot, or a dragon boarded on the way, holds its
// altitude until the first touch, at most this long, so a new player has
// time to learn the controls.
export const START_HOVER = 4 * HZ
export const hovering = (s: Run) => s.tapped < 0 && s.tick < s.hoverUntil
const nextSeed = (seed: number) => (Math.imul(seed, 1664525) + 1013904223) >>> 0
// The species the next mount pickup will roll. Renderers prepare its art early.
export const nextDragon = (s: Run): Chassis => weights(DRAGONS, 'weight_', nextSeed(s.dragonSeed) / 2 ** 32)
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
  card: '肉鸽卡牌',
} as const
export type Power = keyof typeof POWERS
export const START_POWER = { magnet: 4, double: 4, rush: 3 }
export type Starter = keyof typeof START_POWER
type RegularDrop = Exclude<Power, 'slot' | 'card'>
const drops: RegularDrop[] = ['magnet', 'double', 'rush', 'shield', 'slow', 'stream']
function weightedDrop(draw: number) {
  const total = drops.reduce((n, id) => n + rule('weightTool_' + id), 0)
  return weights(drops, 'weightTool_', ((draw % total) + 0.5) / total)
}
export function startPower(s: Run, key: Starter) {
  if (s.tick !== 0) return
  s.starter = key
  s.power = key
  s.powerUntil =
    (key === 'rush' ? Math.round(rule('boost') * HZ) : START_POWER[key] * HZ) + (s.perks?.launch ?? 0)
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
  rogue?: boolean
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
      i < rule('introSafe')
        ? 'arc'
        : i % rule('rocketEvery') === 3
          ? 'rocket'
          : i % rule('laserEvery') === 5
            ? 'laser'
            : i % rule('rotorEvery') === 0 || rand(rule('rotorRoll') - level) === 0
              ? 'rotor'
              : 'arc'
    const below = i < 2 || (i > 2 && (prev >= 157 || (prev > 88 && rand(2) === 0)))
    // Keep the introductory die. Later rolls are at least two phrases apart.
    const mount = i % rule('mountEvery') === 1
    const density = Math.min(1, Math.max(0, x - rule('densityStart') * METRE) / (rule('densitySpan') * METRE))
    const spacing =
      i === 0
        ? rule('intro')
        : mount
          ? rule('mountGap')
          : kind === 'rocket'
            ? rule('rocketGap')
            : kind === 'laser'
              ? rule('laserGap')
              : rule('basicGap') +
                rand(rule('gapSpread')) -
                level * rule('gapLevel') -
                Math.round(density * rule('densityGap'))
    x += spacing
    // Each phrase leaves room to switch controls, then introduces a hazard.
    center = i < 2 ? 119 : i === 2 ? 153 : below ? 75 + rand(43) : 137 + rand(40)
    const half =
      (kind === 'rotor'
        ? rule('rotorLength') + rand(rule('rotorSpread'))
        : rule('arcLength') + rand(rule('arcSpread'))) +
      (i < rule('introSafe') ? 0 : level * rule('armLevel'))
    const angle = kind === 'rotor' ? rand(63) * 0.1 : i < 2 ? 0 : (rand(3) - 1) * rule('tilt')
    const obstacle = below ? Math.max(168, center + 79) : Math.min(68, center - 78)
    gates.push({
      ...(track.hunt && !mount && i % rule('cacheEvery') === 0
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
    const rows = rule('rows' + (i % 9))
    // Derive a separate drop roll without consuming the obstacle generator.
    const roll = Math.imul(seed ^ (seed >>> 16) ^ i, 0x9e3779b1) >>> 0
    const candidate = weightedDrop(roll >>> 8)
    // Shields have a second retention roll, independent of tool weights.
    const regular =
      i % rule(track.rogue ? 'rogueToolEvery' : 'toolEvery') === 2 &&
      !mount &&
      (candidate !== 'shield' || roll % rule('shieldOneIn') === 0)
        ? candidate
        : undefined
    // Card pickups exist only in the new rules, on a separate segment cadence.
    const card =
      track.rogue &&
      !mount &&
      !regular &&
      i >= rule('cardFirst') &&
      (i - rule('cardFirst')) % rule('cardEvery') === 0
    // Use spare lanes and a separate roll so the other powers and obstacles keep their timings.
    const slot =
      track.slotAt === 0 &&
      i % rule('chestEvery') === 1 &&
      !mount &&
      roll / 2 ** 32 < rule('chestChance') / 100
    const power = slot ? 'slot' : card ? 'card' : regular
    const start = x - spacing
    const steps = Math.floor(spacing / 20)
    const special = (index: number, pod: boolean) => {
      const u = index / steps
      const mid = prev + (center - prev) * (0.5 - 0.5 * Math.cos(u * Math.PI))
      const y = Math.round(mid + (mount || slot || card ? 0 : Math.sin(u * Math.PI) * (i % 2 ? -19 : 19)))
      pickups.push({ x: start + spacing * u, y, taken: 0, mount: pod, power: pod ? undefined : power })
    }
    const stripe = (left: number, right: number) => {
      const columns = 1 + Math.floor((right - left) / rule('coinGap'))
      const firstX = Math.round((left + right - (columns - 1) * rule('coinGap')) / 2)
      for (let col = 0; col < columns; col++) {
        for (let row = 0; row < rows; row++)
          pickups.push({
            x: firstX + col * rule('coinGap'),
            y: center + ((2 * row - rows + 1) * rule('rowGap')) / 2,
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
  // Health, cards, a single dash ultimate and wider spacing. Off for 1.8 flights and the website.
  rogue = false,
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
    ...(rewardsEnabled ? { hunt: newHunt(seed, level, rogue) } : {}),
    ...(rogue ? { rogue } : {}),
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
    // Set from the flight's loadout. Zero for flights of older clients.
    hoverUntil: 0,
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
    // New rules state. Inert unless `rogue` is set.
    rogue,
    hp: 0,
    maxHp: 0,
    armor: 0,
    hurt: -100,
    regen: 0,
    chargeBonus: 0,
    iframeBonus: 0,
    grit: 0,
    revive: false,
    aegis: 0,
    aegisAt: 0,
    damage: 0,
    offer: null as CardId[] | null,
    offerLevels: null as number[] | null,
    cards: [] as CardId[],
    cardLevels: {} as Partial<Record<CardId, number[]>>,
    chose: -100,
    cardSeed: (seed ^ 0x51ed2701) >>> 0,
    cardDraws: 0,
    dashFrom: 0,
    got: '' as Got,
    gotAt: -100,
  }
}
// The latest kind of pickup, for first-time explanations in the client.
export type Got = '' | Power | 'mount' | 'reroll'
export type Run = ReturnType<typeof newRun>

export function speed(tick: number, track = 0, rogue = false) {
  const seconds = tick / HZ
  // Legacy flights keep their recorded capped curve. 1.9 rogue flights keep
  // accelerating without an upper limit, as the race has no time cap.
  if (!rogue) return rule('pace' + track) + (130 * seconds) / (seconds + 58)
  return rule('pace' + track) + (rule('accel') * seconds) / rule('halfTime')
}
// Shared by the renderer and collision checks. Both ends rotate around the hub.
export function arcVector(g: Gate, tick: number) {
  const a = g.angle + (g.kind === 'rotor' ? tick * rule('rotation') : 0)
  return { dx: Math.sin(a) * g.half, dy: Math.cos(a) * g.half }
}
export const MISSILE_LOCK = baseline.lock
export const LASER_WARN = 440
export const LASER_ON = 10
export const LASER_OFF = -36
export const missileOffset = (dx: number) => dx * rule('missile')
export const BLINK_COOLDOWN = 51
export const blinkTarget = (tick: number) =>
  Math.round(119 + rule('blinkHeight') * Math.sin(tick * rule('blinkRate')))
export const RUN_BONUS = 10
export const RUN_TARGET = 50
// Sweep the missile nose/body across the pilot's central silhouette. A rider
// sits above the saddle (below it in reversed gravity). Wings and tail are safe.
function missileHit(s: Run, g: Gate, dx: number, step: number, previousY: number, margin: number) {
  const reach = (s.mounted ? rule('rideRocketReach') : rule('rocketReach')) + margin
  const end = missileOffset(dx)
  const travel = missileOffset(step)
  const enter = Math.max(0, 1 + (end - reach) / travel)
  const leave = Math.min(1, 1 + (end + reach) / travel)
  if (enter > leave) return false
  const dy = s.y - previousY
  const y1 = previousY + dy * enter
  const y2 = previousY + dy * leave
  const reversed = s.mounted && s.model === 'gravity' && s.flipped
  const above = s.mounted && !reversed ? rule('rocketRider') : rule('rocketAbove')
  const below = reversed ? rule('rocketRider') : rule('rocketBelow')
  return g.lock >= Math.min(y1, y2) - above - margin && g.lock <= Math.max(y1, y2) + below + margin
}

function touches(g: Gate, dx: number, y: number, tick: number, margin = 0) {
  if (g.kind === 'laser')
    return (
      dx <= rule('laserOn') &&
      dx >= -rule('laserOff') &&
      Math.abs(y - g.center) < rule('laserRadius') + margin
    )
  const v = arcVector(g, tick)
  const dy = g.center - y
  const t = Math.max(-1, Math.min(1, -(dx * v.dx + dy * v.dy) / (g.half * g.half)))
  const radius = Math.abs(t) > rule('tipStart') / 100 ? rule('tipRadius') : rule('arcRadius')
  return (dx + t * v.dx) ** 2 + (dy + t * v.dy) ** 2 < (radius + margin) ** 2
}

export function steer(s: Run, down: boolean) {
  const tap = down && !s.pressed
  if (tap) s.tapped = s.tick
  if (!down && s.pressed) s.released = s.tick
  s.pressed = down
  if (hovering(s)) s.vy = 0
  else if (!s.mounted) {
    if (down && s.y === FLOOR) s.vy = -rule('lift')
    // A short squeeze brakes a fall immediately. It cannot stack upward
    // velocity by rapid tapping or increase the maximum ascent speed.
    else if (tap && s.vy > 0) s.vy *= rule('brake') / 100
    s.vy = Math.max(
      -rule('maxVy'),
      Math.min(rule('maxVy'), s.vy + (down ? -rule('thrust') : rule('gravity')) / HZ),
    )
  } else if (s.model === 'mech') {
    if (tap && (s.y === FLOOR || s.jumps === 0)) {
      s.stroke = s.tick
      s.jumps = 1
      s.vy = -rule('jumpMech')
    }
    const hover = down && s.vy >= 0 && s.stroke >= 0 && s.tick - s.stroke < rule('hover')
    s.vy = hover
      ? rule('mechGlide')
      : Math.min(rule('mechFall'), s.vy + (s.vy < 0 ? rule('mechRise') : rule('mechDrop')) / HZ)
  } else if (s.model === 'gravity') {
    if (tap && (s.stroke < 0 || s.tick - s.stroke >= rule('flipCooldown'))) {
      s.stroke = s.tick
      s.flipped = !s.flipped
      s.vy = (s.flipped ? -1 : 1) * rule('flip')
    }
    s.vy = Math.max(
      -rule('gravityMax'),
      Math.min(rule('gravityMax'), s.vy + ((s.flipped ? -1 : 1) * rule('gravityPull')) / HZ),
    )
  } else if (s.model === 'blink') {
    if (tap && (s.stroke < 0 || s.tick - s.stroke >= rule('blinkCooldown'))) {
      s.warpY = s.y
      s.stroke = s.tick
      s.y = blinkTarget(s.tick)
    }
    s.vy = 0
  } else if (s.model === 'bike') {
    if (tap && s.jumps < 2) {
      s.vy = s.jumps === 0 ? -rule('jumpBike') : -rule('jumpBike2')
      s.stroke = s.tick
      s.jumps++
    }
    // Releasing early cuts the jump short. Holding the button never auto-jumps.
    if (!down && s.vy < -rule('bikeBrake')) s.vy = -rule('bikeBrake')
    s.vy = Math.min(rule('bikeFall'), s.vy + (down && s.vy < 0 ? rule('bikeUp') : rule('bikeDown')) / HZ)
  } else if (s.model === 'ray') {
    if (tap) {
      s.stroke = s.tick
      s.vy = -rule('flap')
    }
    s.vy = Math.min(
      down ? rule('rayGlide') : rule('rayFall'),
      s.vy + (down ? rule('rayUp') : rule('rayDown')) / HZ,
    )
  } else {
    s.vy = Math.min(
      rule('drakeDown'),
      Math.max(-rule('drakeUp'), s.vy + (down ? rule('dive') : -rule('rise')) / HZ),
    )
  }
  s.y += s.vy / HZ
  const top = s.mounted ? 30 : 23
  if (s.y <= top || s.y >= FLOOR) {
    if (s.y >= FLOOR) {
      if (s.vy > (s.mounted && s.model === 'mech' ? rule('impactSpeed') : 66)) {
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
  const pace = speed(s.tick, s.track, s.rogue)
  const skill = activeSkill(s)
  const normal =
    pace *
    (skill === 'bike'
      ? rule('bikeSpeed')
      : skill === 'gravity'
        ? rule('gravitySpeed')
        : s.power === 'slow'
          ? rule('slowSpeed')
          : s.power === 'rush'
            ? rule('rushSpeed')
            : 1)
  if (!rushing(s)) return normal
  // Prorate the last boosted tick, even when another timed pickup is active.
  const boost =
    pace *
    (s.rogue
      ? rule('dashSpeed')
      : skill === 'bike'
        ? rule('boostBike')
        : skill === 'gravity'
          ? rule('boostGravity')
          : rule('boostSpeed'))
  const fraction = Math.min(1, ((s.rushEnd - s.scroll) * HZ) / boost)
  return boost * fraction + normal * (1 - fraction)
}
export function streamHeight(s: Run, age: number) {
  return Math.round(s.streamY + rule('streamWave') * Math.sin((age * Math.PI) / rule('streamPeriod')))
}
export function bikeBurst(s: Run) {
  return s.mounted && s.model === 'bike' && s.jumps === 2 && s.tick - s.stroke < rule('burst')
}

function triggerRush(s: Run, rank: number, meters: number) {
  s.lastHand = s.hand
  s.hand = []
  s.handRank = rank
  s.dealt = s.tick
  s.rushEnd = Math.max(s.scroll, s.rushEnd) + meters * METRE
}

export const energyFull = (s: Run) => rule(s.rogue ? 'ultCharge' : 'charge')
export const ultimateReady = (s: Run) =>
  s.mounted && s.energy >= energyFull(s) && (s.rogue ? !rushing(s) : !activeSkill(s))
// Distance-based dash progress, 1 at the cast and 0 when it ends.
export const dashLeft = (s: Run) =>
  s.rogue && rushing(s) ? (s.rushEnd - s.scroll) / Math.max(1, s.rushEnd - s.dashFrom) : 0
// Board a mount pod. In the new rules a rider can also swap to another species.
function board(s: Run) {
  const previous = s.mounted ? s.model : null
  for (let tries = 0; tries < 8; tries++) {
    s.dragonSeed = nextSeed(s.dragonSeed)
    s.model = weights(DRAGONS, 'weight_', s.dragonSeed / 2 ** 32)
    if (s.model !== previous) break
  }
  if (s.model === previous) s.model = DRAGONS[(DRAGONS.indexOf(previous!) + 1) % DRAGONS.length]
  s.energy = Math.round((energyFull(s) * (s.perks?.charge ?? 0)) / 100)
  s.rides++
  s.mounted = true
  s.flipped = false
  s.stroke = -100
  s.boarded = s.tick
  s.jumps = 0
  s.vy *= rule('inertia') / 100
}
function got(s: Run, kind: Got) {
  s.got = kind
  s.gotAt = s.tick
}
export function advance(s: Run, thrust: boolean) {
  if (s.ended) return
  // An unanswered card offer takes the first card, so replays never stall.
  if (s.offer) pickCard(s, 0)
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
  if (s.rogue) {
    if (s.regen && s.tick % HZ === 0 && (s.hurt < 0 || s.tick - s.hurt > 4 * HZ))
      s.hp = Math.min(s.maxHp, s.hp + s.regen)
    if (s.aegis) {
      if (s.shield) s.aegisAt = s.tick
      else if (s.tick - s.aegisAt >= s.aegis) {
        s.shield = true
        s.aegisAt = s.tick
      }
    }
  }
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
  if (
    s.power === 'stream' &&
    age % rule('streamEvery') === 0 &&
    Math.abs(s.y - streamHeight(s, age)) < rule('streamRadius')
  ) {
    s.coins += rule('streamCoins')
    s.coinAt = s.tick
  }
  const attraction = s.perks?.magnet ?? 0
  const range = Math.max(
    89 + attraction,
    rule('magnet') + attraction,
    rule('coinRadius') + attraction,
    rule('range_' + s.model) + attraction,
    vortex ? rule('vortex') + attraction : 0,
    Math.max(rule('rideToolRadius'), rule('toolRadius'), rule('rideRadius')) + (s.perks?.pickup ?? 0),
  )
  for (let i = s.first; i < s.pickups.length; i++) {
    const p = s.pickups[i],
      dx = p.x - s.scroll - PILOT_X
    if (dx > range) break
    if (dx < -range) {
      s.first++
      continue
    }
    const pod = p.mount && (canMount(s, p.x) || (s.rogue && s.mounted))
    const baseRadius = vortex
      ? rule('vortex')
      : pod
        ? rule('rideRadius')
        : p.power
          ? s.mounted
            ? rule('rideToolRadius')
            : rule('toolRadius')
          : s.power === 'magnet'
            ? rule('magnet')
            : s.mounted
              ? rule('range_' + s.model)
              : rule('coinRadius')
    const radius =
      baseRadius +
      (p.power || pod ? (vortex ? 0 : (s.perks?.pickup ?? 0)) : attraction)
    if (!p.taken && dx * dx + (p.y - s.y) ** 2 <= radius * radius) {
      p.taken = s.tick
      if (pod) {
        const swap = s.mounted
        if (s.rogue) board(s)
        else {
          s.dragonSeed = nextSeed(s.dragonSeed)
          s.model = weights(DRAGONS, 'weight_', s.dragonSeed / 2 ** 32)
          s.energy = Math.round((rule('charge') * (s.perks?.charge ?? 0)) / 100)
          s.rides++
          s.mounted = true
          s.flipped = false
          s.stroke = -100
          s.boarded = s.tick
          s.jumps = 0
          s.vy *= rule('inertia') / 100
        }
        if (s.rogue) got(s, swap ? 'reroll' : 'mount')
      } else if (p.power === 'card') {
        if (s.rogue) {
          const offer = drawOffer(s)
          if (offer.length) {
            s.offer = offer
            s.pickup = s.tick
            got(s, 'card')
          }
        }
      } else if (p.power === 'slot') {
        if (s.rogue) got(s, 'slot')
        s.slotAt = s.tick
        // The next stretch may already be generated. Turn future machines into normal coins.
        for (let j = i + 1; j < s.pickups.length; j++) {
          if (s.pickups[j].power === 'slot') s.pickups[j].power = undefined
        }
      } else if (p.power === 'shield') {
        if (s.shield) {
          s.coins += rule('duplicate')
          s.coinAt = s.tick
        } else {
          s.shield = true
          s.pickup = s.tick
        }
        if (s.rogue) got(s, 'shield')
      } else if (p.power && s.power && s.tick < s.paidPowerUntil) {
        // Field drops cannot replace a purchased effect before it expires.
        s.coins += rule('duplicate')
        s.coinAt = s.tick
      } else if (p.power) {
        s.power = p.power
        s.powered = s.tick
        s.powerUntil = s.tick + Math.round(HZ * rule('drop_' + p.power)) + (s.perks?.duration ?? 0)
        if (p.power === 'stream') s.streamY = Math.min(170, Math.max(66, Math.round(s.y)))
        if (s.rogue) got(s, p.power)
      } else {
        s.coins += s.power === 'double' ? rule('double') : skill === 'blink' ? rule('blinkBonus') : 1
        s.coinAt = s.tick
      }
    }
  }
  if (s.coinAt === s.tick) s.streak = (s.tick - lastCoin <= 24 ? s.streak : 0) + s.coins - previousCoins
  if (
    s.mission < 0 &&
    s.coins >= rule('missionCoins') &&
    s.meters >= rule('missionMeters') &&
    s.rides >= rule('missionRides')
  ) {
    s.mission = s.tick
    s.coins += rule('missionBonus')
  }
  const g = s.gates[s.next]
  const dx = g.x - s.scroll - PILOT_X
  if (dx < -60) {
    if (g.close && !g.broken) {
      s.near++
      s.nearAt = s.tick
      if (s.near % rule('nearEvery') === 0) {
        s.nearBonus = s.tick
        s.coins += rule('nearCoins')
        s.coinAt = s.tick
      }
    }
    s.next++
  } else {
    // Resolve a third card before contact so its protection starts immediately.
    if (
      !s.rogue &&
      !g.picked &&
      Math.abs(dx) <= rule('runeWidth') &&
      (skill === 'gravity' ||
        Math.abs(s.y - g.y) <= (s.mounted ? rule('rideRuneRadius') : rule('runeRadius')))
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
      if (missile && (dx > rule('lock') || g.lock < 0)) g.lock = Math.round(s.y)
      // Teleportation has no path through the space between the two positions.
      const startY = s.mounted && s.model === 'blink' && s.stroke === s.tick ? s.y : previousY
      const overlaps = (margin: number) =>
        missile ? missileHit(s, g, dx, step, startY, margin) : touches(g, dx, s.y, s.tick, margin)
      const stomp =
        s.mounted &&
        s.model === 'mech' &&
        s.impact >= 0 &&
        s.tick - s.impact < rule('mechImpact') &&
        dx >= -12 &&
        dx < rule('impactReach') &&
        (g.kind === 'arc' || g.kind === 'rotor') &&
        touches(
          g,
          dx,
          FLOOR,
          s.tick,
          Math.min(rule('impactCap'), rule('impactBase') + (s.tick - s.impact) * rule('impactStep')),
        )
      const ram =
        bikeBurst(s) &&
        (g.kind === 'arc' || g.kind === 'rotor') &&
        dx >= -12 &&
        dx < rule('ramReach') &&
        touches(g, dx - 19, s.y, s.tick, rule('ramRadius'))
      const contact = dx <= 60 && overlaps(0)
      const intercept =
        g.kind === 'rocket' &&
        s.mounted &&
        s.model === 'drake' &&
        thrust &&
        dx >= 0 &&
        missileOffset(dx) < rule('interceptReach') &&
        Math.abs(g.lock - s.y) < rule('interceptHeight')
      const protectedByRush = inRush || rushing(s) || s.power === 'rush'
      const invulnerable = skill === 'bike' || skill === 'mech' || skill === 'blink'
      if (
        (skill === 'drake' && dx <= rule('burn')) ||
        stomp ||
        ram ||
        intercept ||
        ((protectedByRush || guarding(s) || invulnerable) && contact)
      ) {
        g.broken = true
        s.blocked = missile ? (intercept ? 'fire' : protectedByRush ? 'rush' : 'mount') : ''
      } else if (contact && s.rogue) {
        // A hit costs the mount, then a shield, then health. Missiles included:
        // a rider is never killed outright. Brief invulnerability follows.
        if (s.tick - s.hurt >= rule('iframes') + s.iframeBonus) {
          s.blocked = ''
          s.hurt = s.tick
          s.hit = s.tick
          s.damage = 0
          g.broken = true
          if (s.mounted) {
            s.mounted = false
            s.energy = 0
            s.skillUntil = 0
            s.rushEnd = Math.min(s.rushEnd, s.scroll)
            s.bailed = s.tick
            s.nextMount = s.scroll + PILOT_X + rule('mountWait') * METRE
            s.vy = -rule('disMount')
          } else if (s.shield) {
            s.shield = false
            if (missile) s.blocked = 'shield'
          } else {
            const base = missile ? rule('dmgRocket') : g.kind === 'laser' ? rule('dmgLaser') : rule('dmgArc')
            const depth = 1 + Math.min(1, s.meters / 4000)
            s.damage = Math.max(1, Math.round((base * depth * (100 - Math.min(rule('armorCap'), s.armor))) / 100))
            s.hp -= s.damage
            if (s.hp <= 0) {
              if (s.grit > 0) {
                s.grit--
                s.hp = 1
              } else if (s.revive) {
                s.revive = false
                s.hp = Math.max(1, Math.round((s.maxHp * rule('reviveHp')) / 100))
              } else {
                s.hp = 0
                s.crashed = true
              }
            }
          }
        }
      } else if (contact && (missile || s.bailed < 0 || s.tick - s.bailed > rule('bail'))) {
        s.blocked = ''
        if (s.mounted && !missile) {
          s.mounted = false
          s.energy = 0
          s.skillUntil = 0
          s.bailed = s.tick
          s.nextMount = s.scroll + PILOT_X + rule('mountWait') * METRE
          s.vy = -rule('disMount')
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
      if (!g.close && !g.broken && !(s.rogue && contact) && dx <= 60 && overlaps(rule('nearMargin')))
        g.close = true
    }
  }
  advanceHunt(s, PILOT_X, inRush || rushing(s) || s.power === 'rush' || skill === 'bike', skill)
  if (s.rogue) {
    // The single dash ultimate charges slowly, and never during the dash.
    if (s.mounted && !rushing(s))
      s.energy = Math.min(
        rule('ultCharge'),
        s.energy +
          ((rule('ultAuto') +
            (s.coins - previousCoins) * rule('ultCoin') +
            (s.pickup === s.tick ? rule('ultTool') : 0) +
            (s.hunt?.found === s.tick ? rule('ultLoot') : 0)) *
            (100 + s.chargeBonus)) /
            100,
      )
  } else if (s.mounted && !skill)
    s.energy = Math.min(
      rule('charge'),
      s.energy +
        rule('autoCharge') +
        Math.min(rule('chargeMax'), (s.coins - previousCoins) * rule('coinCharge')) +
        (s.pickup === s.tick ? rule('toolCharge') : 0) +
        (s.hunt?.found === s.tick ? rule('lootCharge') : 0),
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
