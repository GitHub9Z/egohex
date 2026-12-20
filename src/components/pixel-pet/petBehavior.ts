import type { PetSpecies, PetStage } from '../../lib/pixelPet'
import type { Motion, MotionMode } from './petRig'

const common: Motion[] = ['idle', 'walk', 'run', 'jump', 'climb', 'roll', 'nuzzle', 'sleep',
  'sit', 'sniff', 'stretch', 'paw', 'shake', 'yawn', 'scratch', 'butterfly']

export function motionsFor(species: PetSpecies): Motion[] {
  switch (species) {
    case 'dog': return [...common, 'dig', 'beg', 'playBow', 'fetch']
    case 'cat': return [...common, 'groom', 'pounce', 'knead', 'arch']
    case 'rabbit': return [...common, 'dig', 'groom', 'beg', 'pounce']
    case 'chinchilla': return [...common, 'groom', 'pounce', 'beg']
    case 'hamster': return [...common, 'dig', 'groom', 'beg']
    case 'guineaPig': return [...common, 'groom', 'beg']
    case 'hedgehog': return [...common, 'dig', 'groom']
  }
}

// Each card and each preview control has its own shuffle bag.
export function createMotionPicker(random = Math.random, tap = false) {
  let lastSpecies: PetSpecies | undefined
  let pool: Motion[] = []
  return (species: PetSpecies, active: MotionMode): Motion => {
    if (species !== lastSpecies) {
      lastSpecies = species
      pool = []
    }
    if (!pool.some(m => m !== active)) pool = motionsFor(species).filter(m => tap || m !== 'idle')
    const available = pool.filter(m => m !== active)
    const choice = tap ? reactionFor(species, active, random, available)
      : available[Math.floor(random() * available.length)]
    pool.splice(pool.indexOf(choice), 1)
    return choice
  }
}

type Weights = Partial<Record<Motion, number>>
const calm: Weights = { walk: 22, sniff: 16, sit: 12, stretch: 8, yawn: 5, sleep: 4, shake: 5, scratch: 8, knead: 9, arch: 7 }
const playful: Weights = { run: 9, jump: 6, roll: 5, climb: 5, nuzzle: 6, paw: 6, butterfly: 7, playBow: 7, fetch: 6 }
const after: Partial<Record<Motion, Weights>> = {
  sleep: { yawn: 2, stretch: 5 },
  yawn: { sleep: 3, stretch: 2, sit: 1 },
  walk: { sniff: 5, sit: 3, climb: 3, jump: 3, butterfly: 4, playBow: 3, arch: 3 },
  run: { shake: 3, sit: 4, sniff: 2, jump: 4, fetch: 4, arch: 3 },
  sniff: { dig: 4, pounce: 4, walk: 2 },
  sit: { paw: 3, beg: 3, groom: 4, nuzzle: 2, scratch: 5, knead: 4 },
  scratch: { shake: 5, groom: 3, stretch: 2 },
  butterfly: { pounce: 5, playBow: 4, jump: 3, walk: 1 },
  knead: { yawn: 3, sleep: 6, nuzzle: 2 },
  arch: { stretch: 3, run: 4, pounce: 3 },
  playBow: { run: 5, fetch: 5, jump: 3 },
  fetch: { playBow: 4, run: 3, sit: 3 },
  roll: { shake: 4, stretch: 1 },
}

function choose(weights: Weights, candidates: Motion[], random: () => number) {
  const options = candidates.filter(m => weights[m])
  let value = random() * options.reduce((total, m) => total + (weights[m] ?? 0), 0)
  for (const m of options) {
    value -= weights[m] ?? 0
    if (value < 0) return m
  }
  return undefined
}

export function reactionFor(species: PetSpecies, last?: MotionMode, random = Math.random, pool = motionsFor(species)): Motion {
  const reactions = { ...calm, ...playful, idle: 3, dig: 8, groom: 8, nuzzle: 18, paw: 15, beg: 12, pounce: 12, shake: 6,
    butterfly: 13, playBow: 12, fetch: 12, knead: 11, arch: 8, scratch: 6 }
  return choose(reactions, pool.filter(m => m !== last), random) ?? 'nuzzle'
}

export type Travel = { x: number; facing: number }
export type GroundPose = { action: Motion; time: number; gait: number; turn?: number; stride?: number; weight?: number }

// Only translate during the airborne part of a leap or the spin of a roll.
// The feet must stay put during anticipation and landing.
const travelWindows: Partial<Record<Motion, [number, number, number]>> = {
  jump: [.22, .62, 56],
  pounce: [.30, .72, 62],
  roll: [.18, .82, 48],
}
function progress(phase: number, start: number, end: number) {
  const t = Math.min(1, Math.max(0, (phase - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

// With no ground contact there is no propulsive force or braking.
function travelProgress(action: Motion, phase: number, start: number, end: number) {
  return action === 'jump' ? Math.max(0, Math.min(1, (phase - start) / (end - start))) : progress(phase, start, end)
}

// Interrupt a gesture without resetting the skeleton. A moving pet brakes
// along its current stride, while a leap or roll completes its landing.
export function finishGround(from: GroundPose, position: Travel, durations: Record<Motion, number>) {
  const { action, time, gait, turn = 0, stride = 0 } = from
  if (action === 'idle' && !turn) return
  const start = position.x
  const direction = position.facing
  const speed = action === 'run' ? 137.5 : action === 'walk' ? 23 : 0
  const period = durations[action]
  const phase = (time / period) % 1
  const travel = travelWindows[action]
  const landing = travel && phase >= travel[0] && phase < .99
  const duration = landing ? Math.min(action === 'jump' ? period : .75, (1 - phase) * period) : speed ? .22 : .28
  return {
    duration,
    at(seconds: number, lane: number): GroundPose {
      const t = Math.min(1, Math.max(0, seconds / duration))
      const ease = progress(t, 0, 1)
      let delta = 0
      let next = time
      if (landing) {
        const p = phase + (1 - phase) * t
        next = p * period
        delta = stride * (travelProgress(action, p, travel[0], travel[1]) - travelProgress(action, phase, travel[0], travel[1]))
      } else if (speed) {
        // Integral of 1 - smoothstep(t) keeps feet and body in phase.
        const advance = duration * gait * (t - t ** 3 + .5 * t ** 4)
        next += advance
        delta = lane ? speed * advance / lane : 0
      }
      position.x = Math.max(0, Math.min(1, start + direction * delta))
      return { action, time: next, gait: gait * (1 - ease), turn: turn * (1 - ease), stride,
        weight: (from.weight ?? 1) * (landing ? 1 : 1 - ease) }
    },
  }
}

// The caller supplies a visible-time clock. Only sample randomness at transitions.
export function createPetBehavior(
  species: PetSpecies, form: PetStage | undefined, durations: Record<Motion, number>,
  mode: MotionMode, position: Travel, reaction?: Motion, random = Math.random,
) {
  const energy = form === 'baby' || form === 'junior' ? 1.6 : 1
  const weights: Weights = { ...calm, ...playful, dig: 13, beg: 8, groom: 14, pounce: 11 }
  for (const m of Object.keys(playful) as Motion[]) weights[m] = playful[m]! * energy
  if (species === 'rabbit') Object.assign(weights, { jump: 23, pounce: 18, dig: 19 })
  if (species === 'chinchilla') Object.assign(weights, { climb: 20, jump: 22, roll: 20 })
  if (species === 'hedgehog') Object.assign(weights, { sniff: 34, roll: 28 })
  if (species === 'hamster' || species === 'guineaPig') Object.assign(weights, { groom: 24, beg: 19, sniff: 25 })
  const history: Motion[] = reaction ? [reaction] : []
  const repertoire = motionsFor(species).filter(m => m !== 'idle')
  const pending = new Set<Motion>(repertoire)
  if (reaction) pending.delete(reaction)
  let action: Motion = reaction ?? (mode === 'auto' ? 'idle' : mode)
  let remaining = reaction ? durations[reaction] * (reaction === 'run' || reaction === 'walk' ? 3 : 1)
    : mode === 'auto' ? .4 + random() * 1.8 : Infinity
  let time = 0
  let rate = 1
  let previous = 0
  let turn = false
  let stride = 0
  let plannedCycle = -1
  let onPath = false
  let gaitTime = 0
  let pivot: { from: number; time: number } | undefined
  function turnAround(from: number) {
    pivot = { from, time: 0 }
    position.facing = from
  }
  function next(lane: number) {
    time = 0
    gaitTime = 0
    plannedCycle = -1
    onPath = false
    if (mode !== 'auto') {
      action = mode
      remaining = Infinity
      return
    }
    if (action !== 'idle') {
      const pause = action === 'sleep' || action === 'run' ? .85 : 2.3
      remaining = .22 + random() ** 1.6 * pause
      rate = 1
      action = 'idle'
      return
    }
    // Keep natural follow-ups, but draw only from moves not yet seen this round.
    // Standing still is the pause between gestures, including between rounds.
    if (!pending.size) for (const move of repertoire) pending.add(move)
    const candidates = [...pending].filter(move => !history.includes(move))
    const last = history[0]
    const edge = lane > 0 && (position.x < .12 || position.x > .88)
    const investigate = edge && (last === 'run' || last === 'walk') && random() < .55
    const follow = investigate ? { sniff: 5, climb: 4, arch: 4, playBow: 4, butterfly: 2 } : after[last]
    const linked = follow && (investigate || last === 'sleep' || random() < .65)
      ? choose(follow, candidates, random) : undefined
    // Vary the opening across visible posts. Spread moving actions throughout
    // the round so the whole set of leaps isn't used up at the start.
    const explore = lane > 60 && (!history.length ? random() < .35 :
      history.length >= 2 && history.every(m => m !== 'walk' && m !== 'run' && m !== 'climb' && !travelWindows[m]) && random() < .72)
    const roam = explore ? choose({ walk: 1, run: lane > 300 ? 4 : 1.4 }, candidates, random)
      ?? choose({ jump: 3, roll: 2, climb: 2, pounce: 2 }, candidates, random) : undefined
    action = (history[0] === 'sleep' ? linked : roam) ?? linked ?? choose(weights, candidates, random) ?? candidates[0]
    pending.delete(action)
    history.unshift(action)
    history.length = Math.min(3, history.length)
    if (roam && action === roam && Math.abs(position.x - .5) > .12) {
      position.facing = position.x > .5 ? -1 : 1
      turn = false
    } else if (turn || ((action === 'walk' || action === 'run') && random() < .22)) {
      position.facing *= -1
      turn = false
    }
    if (position.x < .08) position.facing = 1
    if (position.x > .92) position.facing = -1
    let cycles = 1
    if (action === 'walk' || action === 'run') {
      const distance = lane * (position.facing > 0 ? 1 - position.x : position.x)
      // Vary stride count, not ground speed, so the paws still plant correctly.
      const strideLength = durations[action] * (action === 'run' ? 137.5 : 23)
      const target = distance * (.72 + random() * .42)
      cycles = Math.min(action === 'run' ? 14 : 6, Math.max(2, Math.ceil(target / strideLength)))
    }
    remaining = durations[action] * cycles
    rate = (.87 + random() * .26) * (form === 'baby' ? 1.08 : 1)
  }

  return (elapsed: number, lane: number, beginTrip?: (motion: 'climb' | 'jump', repeat: boolean) => number | undefined) => {
    const dt = Math.min(.1, Math.max(0, elapsed - previous))
    previous = elapsed
    if (remaining <= 0) {
      const from = position.facing
      next(lane)
      if (position.facing !== from) turnAround(from)
    }
    if (pivot) {
      pivot.time += dt
      const p = Math.min(1, pivot.time / .46)
      position.facing = p < .5 ? pivot.from : -pivot.from
      if (p < 1) return { action: 'idle' as const, time: pivot.time, gait: 0, turn: Math.sin(p * Math.PI) ** 2 }
      pivot = undefined
    }
    if ((action === 'climb' || action === 'jump') && !time && beginTrip) {
      const duration = beginTrip(action, !Number.isFinite(remaining))
      onPath = duration !== undefined
      if (duration === undefined) {
        if (action === 'climb') action = lane > 0 ? 'walk' : 'idle'
      } else if (Number.isFinite(remaining)) remaining = duration
    }
    const travel = lane > 0 && !onPath ? travelWindows[action] : undefined
    const cycle = Math.floor(time / durations[action])
    if (travel && cycle !== plannedCycle) {
      plannedCycle = cycle
      const ahead = position.facing > 0 ? 1 - position.x : position.x
      const reverse = ahead < .5 && ahead * lane < travel[2]
      stride = Math.min(reverse ? 1 - ahead : ahead, travel[2] / lane)
      if (reverse) {
        turnAround(position.facing)
        return { action: 'idle' as const, time: 0, gait: 0, turn: 0 }
      }
    }
    const before = time
    const advance = Math.min(dt * rate, remaining)
    time += advance
    remaining -= advance
    let gait = 1
    if (action === 'walk' || action === 'run') {
      const speed = action === 'walk' ? 23 : 137.5
      const distance = (position.facing === 1 ? 1 - position.x : position.x) * lane
      if (lane > 0) {
        const ramp = action === 'run' ? .36 : .24
        const v = Math.max(0, Math.min(1, time / ramp, remaining / ramp, Math.sqrt(distance * 2 / (speed * ramp))))
        gait = v * v * (3 - 2 * v)
        const strideTime = advance * gait
        gaitTime += strideTime
        const step = speed * strideTime / lane
        position.x = Math.min(1, Math.max(0, position.x + step * position.facing))
        if (distance < 1 || position.x === 0 || position.x === 1) {
          if (mode === 'auto') {
            remaining = 0
            turn = true
          } else {
            turnAround(position.facing)
            time = 0
            gaitTime = 0
          }
        }
      }
    } else if (travel) {
      const [start, end] = travel
      const from = (before / durations[action]) % 1
      const to = Math.min(1, time / durations[action] - cycle)
      const delta = travelProgress(action, to, start, end) - travelProgress(action, from, start, end)
      position.x = Math.min(1, Math.max(0, position.x + delta * stride * position.facing))
    }
    const walking = lane > 0 && (action === 'run' || action === 'walk')
    return { action, time: walking ? gaitTime : time, gait, turn: 0, stride }
  }
}
