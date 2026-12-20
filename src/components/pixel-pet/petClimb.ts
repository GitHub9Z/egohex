// Coordinates are local to the spacer (posts) or canvas (the pet stage).
export type Gutter = { left: number; right: number; top: number; landing: number; apex: number }
type Obstacle = { left: number; right: number; top: number; bottom: number }
export type Surfaces = {
  blockers?: Obstacle[]
  left: number
  right: number
  floor: number
  ceiling: number
  rightSide: boolean
  leftSide?: { top: number; start: number }
  gutter?: Gutter
}

export type Grip = {
  progress: number; inside: boolean; ascending: boolean
  corner?: { sin: number; cos: number; reach: number; push: number }
}
type Point = { x: number; y: number; angle: number }
// The route owns translation. The rig only articulates the body relative to it.
export type JumpPhase = {
  load: number; air: number; peak: number; landing: number; drop?: boolean
}
type Flight = {
  from: Point; to: Point; apex: number; peak: number
  takeoff: number; touchdown: number; duration: number
}
type Action = 'walk' | 'run' | 'climb' | 'jump' | 'sniff' | 'idle'
export type SurfaceFrame = Point & {
  action: Action; facing: number; cycle: number; gait: number
  grip?: Grip; turn?: number; flight?: Flight; jump?: JumpPhase
}
type Segment = { from: Point; to: Point; action: Action; headUp?: number }
type Clip = { start: number; duration: number; pose: (t: number) => SurfaceFrame }

const vertical = Math.PI / 2
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
const point = (x: number, y: number, angle = 0) => ({ x, y, angle })
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const length = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// Velocity is a smoothstep at each end. Integrate it to obtain distance,
// rather than applying a second easing to the paws during acceleration.
function travel(u: number, ramp: number) {
  const edge = Math.min(u, 1 - u)
  const t = clamp(edge / ramp)
  const q = edge < ramp ? ramp * t ** 3 * (1 - t / 2) : edge - ramp / 2
  const p = q / (1 - ramp)
  return { p: u < .5 ? p : 1 - p, gait: smooth(t) }
}

// Solve each side of the arc against the same gravity. A jump down from
// a ledge peaks sooner than a jump back up to it. Timing is in rig pixels.
const gravity = 960
function trajectory(from: Point, to: Point, apexY: number, unit: number): Flight {
  const apex = Math.min(apexY, Math.min(from.y, to.y) - 14 * unit)
  const rise = Math.sqrt(2 * (from.y - apex) / (gravity * unit))
  const fall = Math.sqrt(2 * (to.y - apex) / (gravity * unit))
  const air = Math.max(rise + fall, Math.abs(to.x - from.x) / 540)
  const load = .24
  const recover = .32
  const duration = load + air + recover
  return { from, to, apex, peak: rise / (rise + fall),
    takeoff: load / duration, touchdown: (load + air) / duration, duration }
}

function flightY({ from, to, apex, peak }: Flight, air: number) {
  return air < peak ? mix(apex, from.y, (1 - air / peak) ** 2)
    : mix(apex, to.y, ((air - peak) / (1 - peak)) ** 2)
}

// Score the torso's overlap with measured text and controls once per path.
// A single fully hidden frame is more distracting than a partially hidden tail.
function planLeap(from: Point, to: Point, preferred: number, unit: number, blockers?: Obstacle[]) {
  let best = trajectory(from, to, preferred, unit)
  if (!blockers?.length) return best
  const samples = Math.max(24, Math.ceil(Math.abs(from.x - to.x) / (12 * unit)))
  let score = Infinity
  const top = Math.min(from.y, to.y)
  for (let apex = best.apex - 28 * unit; apex <= top - 14 * unit; apex += 4 * unit) {
    const path = trajectory(from, to, apex, unit)
    let worst = 0
    let sum = 0
    for (let i = 1; i < samples; i++) {
      const x = mix(from.x, to.x, i / samples)
      const y = flightY(path, i / samples)
      let covered = 0
      for (const box of blockers) {
        const w = Math.min(x + 22 * unit, box.right) - Math.max(x - 22 * unit, box.left)
        if (w <= 0) continue
        const h = Math.min(y - 8 * unit, box.bottom) - Math.max(y - 35 * unit, box.top)
        if (h > 0) covered += w * h
      }
      const fraction = Math.min(1, covered / (44 * 27 * unit * unit))
      worst = Math.max(worst, fraction)
      sum += fraction
    }
    const cost = worst + 2.5 * sum / samples + .0015 * Math.abs(preferred - apex) / unit
    if (cost < score) {
      best = path
      score = cost
    }
  }
  return best
}

function leap(flight: Flight, facing: number, cycle: number): SurfaceFrame {
  const { from, to, takeoff, touchdown, peak } = flight
  const air = clamp((cycle - takeoff) / (touchdown - takeoff))
  const load = clamp(cycle / takeoff)
  const landing = clamp((cycle - touchdown) / (1 - touchdown))
  const y = flightY(flight, air)
  return { action: 'jump', facing, cycle, gait: 1, angle: 0, flight,
    jump: { load, air, peak, landing }, x: mix(from.x, to.x, air), y }
}

// Build the layout once, then traverse it in either direction. A wall with
// no ledge is backed down, so the head never flips at the top of the climb.
export function climbPath(area: Surfaces, unit: number, originX: number, originY: number,
  jumpOnly = false, repeat = !jumpOnly, initialFacing?: number) {
  const { left, right, floor, ceiling, leftSide, gutter } = area
  const clearance = 36 // Long muzzles must clear the edge before the paws catch.
  const radius = clearance * unit
  if (!unit || (jumpOnly && !gutter)) return
  const peak = ceiling + 39 * unit
  const upRight = area.rightSide && peak < floor - radius - 6 * unit
  const upLeft = leftSide && leftSide.top <= floor - radius && leftSide.start < left
  if (!jumpOnly && (right - left < 2 * radius || (!upRight && !upLeft && !gutter))) return

  const route: Segment[] = []
  const strideMode = (from: Point, to: Point) => length(from, to) > 96 * unit ? 'run' : 'walk'
  const origin = point(originX, originY)
  const a = point(left + radius, floor)
  const b = point(right - radius, floor)
  const step = upLeft ? point(leftSide.start, leftSide.top) : a
  const startOnStep = upLeft && originY < floor - radius * .6
  let split = 0
  function add(from: Point, to: Point, action: Action, headUp?: number) {
    if (length(from, to) > .01 || from.angle !== to.angle || action === 'sniff') {
      route.push({ from, to, action, headUp })
    }
  }
  function ground(from: Point, to: Point, splitHere: boolean) {
    const groundStep = (f: Point, t: Point) => add(f, t, strideMode(f, t))
    if (!splitHere) return groundStep(from, to)
    // Cut the trip at its real start, not at a fraction of an eased segment.
    groundStep(from, origin)
    split = route.length
    groundStep(origin, to)
  }
  if (gutter) {
    const landing = point(gutter.landing, floor)
    const base = point(gutter.left + radius, floor)
    const upright = point(gutter.left, floor - radius, vertical)
    if (!jumpOnly && gutter.top + 39 * unit < upright.y) {
      add(point(gutter.left, gutter.top + 39 * unit, vertical), upright, 'climb', -1)
      add(upright, base, 'climb', -1)
    } else add(base, base, 'sniff')
    add(base, landing, 'walk')
    add(landing, jumpOnly ? origin : step, 'jump')
  }
  if (jumpOnly) split = route.length
  else {
    if (upLeft) {
      const lip = point(left, leftSide.top)
      const down = point(left, leftSide.top, vertical)
      const base = point(left, floor - radius, vertical)
      ground(step, lip, !!startOnStep)
      add(lip, down, 'climb')
      add(down, base, 'climb')
      add(base, a, 'climb')
    }
    ground(a, b, !startOnStep)
    if (upRight) {
      const base = point(right, floor - radius, -vertical)
      add(b, base, 'climb', 1)
      add(base, point(right, peak, -vertical), 'climb', 1)
    }
  }

  const clips: Clip[] = []
  let total = 0
  let facing = initialFacing
  function play(duration: number, pose: Clip['pose']) {
    clips.push({ start: total, duration, pose })
    total += duration
  }
  function orient(at: Point, direction: number) {
    const before = facing
    if (before && direction !== before) {
      // Turn on the ground with a weight shift and a crossing step.
      play(.46, t => ({ ...at, action: 'idle', cycle: 0, gait: 0,
        facing: t < .5 ? before : direction, turn: Math.sin(Math.PI * t) ** 2 }))
    }
    facing = direction
  }
  function traverse(parts: Segment[], direction: number) {
    for (const part of direction > 0 ? parts : [...parts].reverse()) {
      const { action, headUp } = part
      const from = direction > 0 ? part.from : part.to
      const to = direction > 0 ? part.to : part.from
      const face = headUp ?? direction
      orient(from, face)
      const base = { facing: face, action, gait: 0, cycle: 0 }
      const distance = length(from, to) / unit
      if (action === 'jump') {
        const flight = planLeap(from, to, gutter!.apex, unit, area.blockers)
        play(flight.duration, t => leap(flight, face, t))
      } else if (action === 'sniff') {
        play(1.6, t => ({ ...base, ...from, cycle: t }))
      } else if (from.angle !== to.angle) {
        const side = from.angle ? from : to
        const inside = from.y !== to.y
        const ascending = face === -Math.sign(side.angle)
        play(inside ? .94 : .72, t => {
          const progress = from.angle ? 1 - t : t
          const angle = side.angle * smooth((progress - .14) / .76)
          // Keep the hips low during the catch, then move the load onto the
          // forelegs before the hind paws leave their original foothold.
          const reach = mix(clearance, 18, smooth((progress - .17) / .37))
          const push = mix(18, clearance, smooth((progress - .52) / .46))
          const cos = Math.cos(angle)
          const sin = Math.abs(Math.sin(angle))
          const x = inside ? side.x + Math.sign(side.angle) * reach * cos * unit : from.x
          const y = inside ? floor - push * sin * unit : from.y
          const corner = inside ? { sin, cos, reach, push } : undefined
          return { ...base, x, y, angle, grip: { progress, inside, ascending, corner } }
        })
      } else {
        const stride = action === 'climb' ? 40 : action === 'run' ? 68.75 : 23
        const speed = action === 'climb' ? 51 : action === 'run' ? 137.5 : 23
        const rampSeconds = Math.min(distance / speed * .55, action === 'run' ? .36 : .22)
        const duration = distance / speed + rampSeconds
        play(duration, t => {
          const { p, gait } = travel(t, rampSeconds / duration)
          // On the way down, trace the same footfalls in reverse.
          const cycle = (face === direction ? p : 1 - p) * distance / stride
          return { ...base, x: mix(from.x, to.x, p), y: mix(from.y, to.y, p), angle: from.angle, cycle, gait }
        })
      }
    }
  }
  function rest(at: Point) {
    const face = facing ?? 1
    play(.35, () => ({ ...at, facing: face, action: at.angle ? 'climb' : 'idle', cycle: 0, gait: 0 }))
  }
  const firstLeft = jumpOnly || split === route.length ||
    (!!split && (upLeft || gutter) && (!upRight || originX < (left + right) / 2))
  const direction = firstLeft ? -1 : 1
  const outward = firstLeft ? route.slice(0, split) : route.slice(split)
  if (!outward.length) return
  const first = route[0].from
  const last = route[route.length - 1].to
  traverse(outward, direction)
  rest(firstLeft ? first : last)
  const loopStart = total
  if (repeat) {
    // A patrol passes straight through the original starting point.
    if (split && split < route.length) {
      const before = route[split - 1]
      const after = route[split]
      if (before.from.y === after.to.y && before.action !== 'jump' && after.action !== 'climb' && !before.from.angle) {
        route.splice(split - 1, 2, { from: before.from, to: after.to,
          action: strideMode(before.from, after.to) })
      }
    }
    traverse(route, -direction)
    rest(firstLeft ? last : first)
    traverse(route, direction)
    rest(firstLeft ? first : last)
  } else {
    traverse(outward, -direction)
    if (initialFacing) orient(origin, initialFacing)
  }

  return {
    duration: total,
    at(seconds: number): SurfaceFrame {
      const time = repeat && seconds >= total
        ? loopStart + (seconds - loopStart) % (total - loopStart) : Math.min(total, seconds)
      const clip = clips.find(c => time < c.start + c.duration) ?? clips[clips.length - 1]
      return clip.pose(clamp((time - clip.start) / clip.duration))
    },
  }
}
// A tap or a change of motion may interrupt a step halfway up the card.
// Keep its actual foothold and settle at the nearest usable ground point.
export function finishStep(start: SurfaceFrame, x: number, y: number, unit: number, floor = y, blockers?: Obstacle[]) {
  // Never cancel a jump at its apex. Finish the same parabola, including the
  // landing compression, before leaving the avatar gutter or changing gait.
  const flight = start.flight
  const flying = flight ? (1 - start.cycle) * flight.duration : 0
  const from: SurfaceFrame = flight
    ? { ...flight.to, facing: start.facing, action: 'idle', gait: 0, cycle: 0 } : start
  const across = Math.abs(x - from.x) > unit * 60
  const facing = across ? Math.sign(x - from.x) : from.facing
  const turning = facing !== from.facing ? .46 : 0
  const release = Math.abs(from.angle) > .01 || !!from.grip
  const base = release && across ? point(from.x + facing * 36 * unit, floor) : point(x, y)
  const distance = length(from, base)
  const drop = release || (!across && distance > unit * 6)
  const fall = Math.max(.28, Math.sqrt(2 * Math.abs(base.y - from.y) / (gravity * unit)))
  const settle = drop ? fall + .29 : flight ? 0 : .18
  const launch = drop ? base : point(from.x, from.y)
  const apex = Math.min(launch.y, y) - Math.min(90 * unit, Math.abs(launch.x - x) * .28 + 26 * unit)
  const returning = across ? planLeap(launch, point(x, y), apex, unit, blockers) : undefined
  return {
    facing,
    duration: flying + settle + turning + (returning?.duration ?? 0),
    at(time: number): SurfaceFrame {
      if (flight && time < flying) return leap(flight, start.facing, start.cycle + time / flight.duration)
      const local = time - flying
      if (local >= settle && returning) {
        const elapsed = local - settle
        if (elapsed < turning) return { ...launch, action: 'idle', gait: 0, cycle: 0,
          facing: elapsed < turning / 2 ? from.facing : facing, turn: Math.sin(Math.PI * elapsed / turning) ** 2 }
        return leap(returning, facing, clamp((elapsed - turning) / returning.duration))
      }
      const t = settle ? clamp(local / settle) : 1
      const s = smooth(t)
      const gait = from.gait * (1 - s)
      if (!drop) return { ...from, x: mix(from.x, launch.x, s), y: mix(from.y, launch.y, s),
        gait, turn: (from.turn ?? 0) * (1 - s), cycle: from.action === 'sniff' ? mix(from.cycle, 1, s) : from.cycle }
      // Release the edge, right the spine in the air, then let the legs
      // absorb the impact. The root stops moving exactly at first contact.
      const air = clamp(local / fall)
      const landing = clamp((local - fall) / (settle - fall))
      const release = smooth(air / .74)
      const progress = (from.grip?.progress ?? Math.abs(from.angle) / vertical) * (1 - release)
      return { x: mix(from.x, base.x, 1 - (1 - air) ** 2), y: mix(from.y, base.y, air * air),
        angle: from.angle * (1 - release), facing: from.facing,
        action: 'climb', cycle: from.cycle, gait: from.gait * (1 - release),
        jump: { load: 1, air, peak: 0, landing, drop: true },
        grip: { inside: true, ascending: true, ...from.grip, progress } }
    },
  }
}
