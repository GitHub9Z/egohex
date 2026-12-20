import type { Grip, JumpPhase } from './petClimb'
import type { PetStage, PetBreed, PetCatalogItem, PixelPetState } from '../../lib/pixelPet'

export const WIDTH = 80
export const HEIGHT = 72
export const GROUND = 67
const CENTER = WIDTH / 2 - 3

export const motionSeconds = {
  idle: 4, walk: 1, run: .5, jump: 1.08, climb: 3.2, roll: 1.9, nuzzle: 2.5, sleep: 5,
  sit: 3.6, sniff: 2.65, stretch: 2.9, paw: 2.2, shake: 1.65, yawn: 2.8,
  dig: 2.4, beg: 2.7, groom: 3.3, pounce: 1.85,
  scratch: 2.7, butterfly: 3.25, playBow: 2.3, fetch: 3.1, knead: 3.65, arch: 2.15,
}
export type Motion = keyof typeof motionSeconds
export type MotionMode = Motion | 'auto'
export type Mood = 'idle' | 'happy' | 'curious' | 'sleeping'

type Point = [number, number]
type Build = {
  back: number
  height: number
  depth: number
  muzzle: number
  ear: 'point' | 'bat' | 'fold' | 'drop' | 'round' | 'long' | 'lop' | 'disc' | 'flap' | 'fan' | 'tiny'
  tail: 'curl' | 'bob' | 'plume' | 'saber' | 'hook' | 'brush' | 'puff' | 'fan' | 'none'
}

const builds: Record<PetBreed, Build> = {
  shiba:            { back: 20, height: 17, depth: 7, muzzle: 6, ear: 'point', tail: 'curl' },
  corgi:            { back: 24, height: 13, depth: 7, muzzle: 6, ear: 'bat',   tail: 'bob' },
  golden:           { back: 21, height: 19, depth: 7, muzzle: 7, ear: 'drop',  tail: 'plume' },
  frenchie:         { back: 16, height: 15, depth: 8, muzzle: 2, ear: 'round', tail: 'bob' },
  borderCollie:     { back: 20, height: 19, depth: 7, muzzle: 7, ear: 'fold',  tail: 'brush' },
  dachshund:        { back: 26, height: 12, depth: 6, muzzle: 8, ear: 'drop',  tail: 'saber' },
  britishShorthair: { back: 18, height: 15, depth: 8, muzzle: 2, ear: 'point', tail: 'hook' },
  orangeTabby:      { back: 20, height: 16, depth: 7, muzzle: 2, ear: 'point', tail: 'hook' },
  blackCat:         { back: 19, height: 17, depth: 6, muzzle: 2, ear: 'bat',   tail: 'saber' },
  ragdoll:          { back: 18, height: 16, depth: 8, muzzle: 2, ear: 'point', tail: 'plume' },
  tuxedo:           { back: 18, height: 17, depth: 6, muzzle: 2, ear: 'point', tail: 'hook' },
  siamese:          { back: 21, height: 18, depth: 5, muzzle: 3, ear: 'bat',   tail: 'hook' },
  dwarfRabbit:      { back: 16, height: 14, depth: 8, muzzle: 2, ear: 'long',  tail: 'puff' },
  lopRabbit:        { back: 17, height: 13, depth: 8, muzzle: 2, ear: 'lop',   tail: 'puff' },
  goldenHamster:    { back: 12, height: 12, depth: 8, muzzle: 2, ear: 'disc',  tail: 'none' },
  guineaPig:        { back: 20, height: 12, depth: 8, muzzle: 3, ear: 'flap',  tail: 'none' },
  chinchilla:       { back: 17, height: 15, depth: 8, muzzle: 3, ear: 'fan',   tail: 'fan' },
  hedgehog:         { back: 17, height: 12, depth: 8, muzzle: 6, ear: 'tiny',  tail: 'none' },
}

// A pup keeps a large head relative to its shorter spine and legs.
function growthBuild(base: Build, form?: PetStage): Build {
  if (form === 'baby' || form === 'junior') {
    const young = form === 'baby'
    return {
      ...base,
      back: Math.round(base.back * (young ? .68 : .86)),
      height: Math.max(11, base.height - (young ? 5 : 3)),
      depth: Math.max(5, base.depth - (young ? 1 : 0)),
      muzzle: Math.max(2, base.muzzle - (young ? 2 : 1)),
    }
  }
  if (form === 'star') return { ...base, height: base.height + 3, depth: Math.min(8, base.depth + 1) }
  return base
}

const tau = Math.PI * 2
const round = Math.round

// Integer scanlines keep every pixel either solid ink or completely transparent.
class Ink {
  pixels = new Uint8Array(WIDTH * HEIGHT)

  box(x: number, y: number, w: number, h: number, color = 1) {
    x = round(x)
    y = round(y)
    const left = Math.max(0, x)
    const right = Math.min(WIDTH, x + w)
    if (left >= right) return
    for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++) {
      this.pixels.fill(color, row * WIDTH + left, row * WIDTH + right)
    }
  }

  oval(x: number, y: number, rx: number, ry: number, color = 1) {
    for (let row = Math.ceil(y - ry); row <= y + ry; row++) {
      const dx = rx * Math.sqrt(Math.max(0, 1 - ((row - y) / ry) ** 2))
      const start = Math.ceil(x - dx)
      this.box(start, row, Math.floor(x + dx) - start + 1, 1, color)
    }
  }

  // A tapered stroke along a chain of joints, including rounded pivots.
  chain(points: [number, number, number][], color = 1) {
    for (let i = 1; i < points.length; i++) {
      const [x, y, r] = points[i - 1]
      const [u, v, s] = points[i]
      const steps = Math.max(1, Math.ceil(2 * Math.hypot(u - x, v - y)))
      for (let j = 0; j <= steps; j++) {
        const t = j / steps
        const radius = r + (s - r) * t
        this.oval(x + (u - x) * t, y + (v - y) * t, radius, radius, color)
      }
    }
  }

  // Closed contours in local coordinates, anchored to the moving body part.
  shape(x: number, y: number, vertices: Point[], color = 1) {
    const ys = vertices.map(p => p[1])
    const bottom = Math.max(...ys)
    for (let row = Math.min(...ys); row < bottom; row++) {
      const slice = row + 0.5
      const intersections: number[] = []
      for (let i = 0; i < vertices.length; i++) {
        const [ax, ay] = vertices[i]
        const [bx, by] = vertices[(i + 1) % vertices.length]
        if ((ay > slice) !== (by > slice)) {
          intersections.push(round(ax + (bx - ax) * (slice - ay) / (by - ay)))
        }
      }
      intersections.sort((a, b) => a - b)
      for (let i = 0; i < intersections.length; i += 2) {
        this.box(x + intersections[i], y + row, intersections[i + 1] - intersections[i], 1, color)
      }
    }
  }
}

function smooth(t: number) {
  const v = Math.max(0, Math.min(1, t))
  return v * v * (3 - 2 * v)
}

function hold(t: number, start: number, end: number) {
  return smooth(t / start) * smooth((1 - t) / (1 - end))
}

// The first pair of paws leaves before takeoff and touches down before the
// hind pair. Keep loading, flight and recovery on separate clocks, even if
// the card stretches a long jump across a wide desktop layout.
function jumpPose(t: number, weight: number, route?: JumpPhase) {
  const { load, air, peak, landing, drop } = route ?? {
    load: Math.min(1, t / .22), air: Math.min(1, Math.max(0, (t - .22) / .4)),
    peak: .5, landing: Math.max(0, (t - .62) / .38),
  }
  const up = peak ? smooth(air / peak) : 1
  const down = smooth((air - peak) / (1 - peak))
  const launch = drop ? 0 : smooth((load - .55) / .45) * (1 - up) * weight
  const gather = drop ? 0 : up * (1 - down)
  const reach = (drop ? smooth((air - .25) / .65) : down) * (1 - smooth(landing / .55))
  const brace = (1 - (1 - Math.min(1, landing / .21)) ** 2) * (1 - smooth((landing - .21) / .58))
  const follow = smooth((landing - .14) / .22) * (1 - smooth((landing - .36) / .54))
  const loadLegs = smooth(load / .61) * (1 - smooth((load - .61) / .39)) * weight
  const rebound = Math.sin(Math.PI * smooth((landing - .64) / .36))
  const lift = route ? 0 : 16 * 4 * air * (1 - air)
  // The body comes forward over the fixed toes after contact. Its travel
  // continues briefly even though the feet have stopped moving.
  const shift = round(-2 * loadLegs + 2 * launch - 5 * reach * (1 - Math.min(1, landing / .28)) ** 2)
  const contact = drop ? smooth(air / .55) * (1 - smooth((landing - .5) / .5)) : 1
  return { loadLegs, launch, gather, reach, brace, follow, rebound, lift, air, landing, shift, contact }
}

function gesturePose(motion: Motion, t: number, weight: number) {
  const pulse = (center: number, width: number) => smooth(1 - Math.abs(t - center) / width)
  const butterfly = motion === 'butterfly' ? weight * hold(t, .24, .77) : 0
  const fetch = motion === 'fetch' ? weight * hold(t, .09, .92) : 0
  return {
    scratch: motion === 'scratch' ? weight * hold(t, .31, .74) : 0,
    butterfly,
    swat: butterfly * (pulse(.37, .145) + pulse(.67, .13)),
    playBow: motion === 'playBow' ? weight * hold(t, .23, .8) : 0,
    fetch,
    dip: fetch * pulse(.3, .19),
    knead: motion === 'knead' ? weight * hold(t, .2, .82) : 0,
    arch: motion === 'arch' ? weight * hold(t, .33, .64) : 0,
  }
}

type Pose = {
  gesture: ReturnType<typeof gesturePose>
  jump?: ReturnType<typeof jumpPose>
  grip?: Grip
  turn: number
  climb: number
  tuck: number
  bow: number
  leap: number
  rest: number
  sit: number
  stretch: number
  paw: number
  dig: number
  beg: number
  groom: number
  pounce: number
  gait: number
}

// The planted foot travels at ground speed. The swing phase lifts the paw
// and brings it forward. The two front paws lead the hind pair in a gallop.
function leg(ink: Ink, joint: Point, front: boolean, near: boolean, motion: Motion, t: number, build: Build, pose: Pose) {
  const [x, y] = joint
  const run = motion === 'run'
  const idle = (!run && motion !== 'walk' && !pose.climb) || pose.gait === 0
  const rabbit = build.tail === 'puff'
  const delay = run ? (front ? 0 : .44) + (near ? rabbit ? .04 : .13 : 0) : (front ? .22 : 0) + (near ? .5 : 0)
  const phase = (t + 1 - delay) % 1
  const stance = run ? .32 : .61
  const swing = Math.max(0, (phase - stance) / (1 - stance))
  const lift = idle ? 0 : Math.sin(swing * Math.PI) * pose.gait
  const stride = Math.min(1, (build.height - 4) / 12) * (run ? 11 : 7)
  const travel = phase < stance ? 1 - 2 * phase / stance : -Math.cos(swing * Math.PI)
  const reach = run ? (front ? 1 : -1) * .44 * lift ** 2 : 0
  const planted = near ? -4 : 4
  const offset = idle ? planted : round(planted + (stride * (travel + reach) - planted) * pose.gait)
  let pawX = x + (front ? 0 : -2) + offset
  let pawY = GROUND - 2 - round(lift * (run ? 6 : 4))
  const { climb, tuck, bow, leap, rest } = pose
  if (climb) {
    // Local +x is tangent to the measured surface. Each diagonal pair
    // grips for 60% of the cycle, cancelling exactly 24 pixels of travel.
    const step = (t + (front === near ? .5 : 0)) % 1
    const swing = Math.max(0, (step - .6) / .4)
    const reach = step <= .6 ? 12 - 40 * step : -12 * Math.cos(Math.PI * swing)
    pawX = x + (front ? 0 : -2) + planted + (reach - planted) * pose.gait
    pawY = GROUND - 2 - 6 * Math.sin(Math.PI * swing) * pose.gait
  }
  if (pose.turn) {
    // The near paw steps across while the far one holds the pivot.
    pawX += (front ? -1 : 1) * (near ? 3 : 1) * pose.turn
    if (near) pawY -= (front ? 4 : 2) * Math.sin(Math.PI * pose.turn)
  }
  if (pose.grip) {
    const { progress, ascending, inside, corner } = pose.grip
    const high = front === ascending
    const phase = high ? progress : 1 - progress
    // The two paws on each axle reach a little apart in time. The other
    // pair stays planted until the shoulders have moved over the grip.
    const catchAt = (near ? .13 : .025) + (high ? 0 : .035)
    const reach = smooth((phase - catchAt) / .29)
    const release = smooth((phase - (near ? .67 : .78)) / (near ? .29 : .21))
    if (corner) {
      // Project two fixed footholds back into the rotating rig. Offset the
      // contact by the width of the paw pad, so the toes touch the edge.
      const { sin, cos, reach: r, push: p } = corner
      const hold = high ? (near ? 39 : 33) : (near ? 48 : 42)
      const along = r * cos * cos - p * sin * sin + hold * (high ? sin : -cos)
      const lift = high ? (hold - (r + p) * sin) * cos : (hold - (r + p) * cos) * sin
      const target = WIDTH / 2 + (ascending ? along : -along) - (front ? 4 : -2)
      const catchWeight = high ? smooth((progress - (near ? .23 : .12)) / .28) : smooth(progress / .16)
      const releaseWeight = high ? smooth((progress - .72) / .26) : smooth((progress - (near ? .43 : .33)) / .23)
      const contact = catchWeight * (1 - releaseWeight)
      pawX += (target - pawX) * contact
      pawY -= Math.max(0, lift) * contact + (high ? 0 : 3 * Math.sin(Math.PI * releaseWeight))
    } else {
      const target = inside ? (front ? 53 : 24) : (front ? 42 : 37)
      pawX += (target - pawX) * reach * (1 - release)
      pawY -= (high ? 6 : 4) * Math.sin(Math.PI * reach) + (near ? 3 : 0) * Math.sin(Math.PI * release)
    }
  }
  let fold = 0
  if (pose.jump) {
    const j = pose.jump
    const size = Math.min(1, build.height / 17)
    const lead = near ? .74 : 1
    const previousX = pawX
    const anchor = CENTER - Math.floor(build.back / 2) + (front ? build.back : -2) + planted
    // Plant the back toes through the drive. On the way down the forelegs
    // open to catch the weight, while the hocks swing forward underneath.
    if (front) {
      fold = lead * (.82 * j.launch + j.gather)
      const extend = j.reach * (1 - smooth((j.air - .76) / .24))
      pawX = anchor + size * (lead * (9 * j.launch + 8 * extend) - 3 * j.gather)
      pawY -= j.lift + size * (10 * fold + (near ? 3 : 0) * j.reach * (1 - smooth(j.landing / .1)))
    } else {
      const trail = j.launch * smooth(j.air / .21)
      const lag = (1 - smooth(j.landing / (near ? .26 : .19))) * j.reach
      fold = .8 * j.gather + lag
      pawX = anchor + size * (lead * (-11 * trail + 5 * j.gather) + 3 * lag)
      pawY -= j.lift + size * (2 * trail + (near ? 9 : 7) * fold)
    }
    pawX = previousX + (pawX - previousX) * j.contact
  }
  pawX += (front ? 1 : -1) * leap * 9 + (front ? 9 : 2) * (bow + rest) + (front ? -4 : 6) * tuck
  pawY -= 19 * leap + 6 * tuck
  const { sit, stretch, paw, dig, beg, groom, pounce } = pose
  const { playBow, knead, arch, swat, butterfly, scratch } = pose.gesture
  if (front) {
    // Only one paw leaves the floor to wave or wash. Digging alternates both.
    const stroke = tau * 4 * t + (near ? Math.PI : 0)
    const wave = near ? paw : 0
    const wash = near ? groom : 0
    pawX += stretch * 11 + (near ? 13 : 6) * beg + (16 + 3 * Math.sin(stroke)) * wave
      + (10 + 2 * Math.cos(stroke)) * wash + dig * (5 + 6 * Math.sin(stroke)) + pounce * 4
    pawY -= (build.height + 1 + 2 * Math.cos(stroke)) * beg
      + (build.height - 2 + 3 * Math.cos(stroke)) * wave
      + (build.height + 7 + 3 * Math.cos(stroke)) * wash
      + dig * 5 * Math.max(0, Math.cos(stroke))
    // Transfer weight between the paws. One pad stays planted during each press.
    const press = knead * Math.max(0, Math.sin(tau * 5 * t + (near ? Math.PI : 0)))
    pawX += 13 * playBow + 5 * knead + 3 * press - 3 * arch
    pawY -= press * 6
    if (near && butterfly) {
      pawX += 10 * butterfly + 18 * swat
      pawY -= (build.height * .75) * butterfly + 20 * swat
    }
  } else {
    pawX += 8 * sit - 4 * stretch + 4 * arch - playBow * 3
    // The raised hind paw is drawn over the coat and ear below.
    if (near && scratch > .24) return
    if (sit) ink.oval(x + 1, y + 1, 6.4 * sit, 6.4 * sit)
  }
  pawX = round(pawX)
  pawY = round(pawY)
  const bend = (front ? -1 : 1) * ((front ? 1.3 + lift * 2 : 3 + lift * 1.5) + fold * 3)
  const kneeX = x + (pawX - x) * .43 + bend
  const kneeY = y + (pawY - y) * .47
  const wristX = pawX + (x - pawX) * .22 + (front ? lift * 2 - 2 * fold : -1.3 - 2 * fold)
  const wristY = y + (pawY - y) * .8
  const r = build.depth > 6 ? 2.55 : 2.15
  const limb: [number, number, number][] = [
    [x, y, front ? 4.4 : 6.1], [kneeX, kneeY, front ? 2.7 : 3.4],
    [wristX, wristY, r], [pawX, pawY, r],
  ]
  if (near && idle && !climb && !tuck && !rest && !sit && !paw && !dig) {
    ink.chain([[kneeX + 3, kneeY, 1], [wristX + 3, wristY, 1], [pawX + 4, pawY + 1, 1]], 0)
  }
  ink.chain(limb)
  if (rabbit && !front) {
    ink.oval(x + 1, y, 7.8, 8.4)
    ink.box(pawX - 3, pawY, 9, 2)
  }
  ink.box(pawX - 2, pawY, 6, 3)
  ink.box(pawX + 4, pawY + 1, 1, 2)
}

function tail(ink: Ink, [x, y]: Point, build: Build, wag: number, flatten: number, breed: PetBreed, foldWeight: number) {
  const dy = round(wag)
  switch (build.tail) {
    case 'none': return
    case 'puff':
      ink.oval(x - 9, y - 3 + dy, 4.6, 4.4)
      ink.oval(x - 11, y - 4 + dy, 1, 1, 0)
      break
    case 'fan': {
      const sweep = round(4 * flatten + 3 * foldWeight)
      ink.chain([[x,y,3],[x-10,y-2,3.2],[x-14,y-8,4],[x-13,y-15+dy+sweep,5.5],
        [x-8,y-19+dy+sweep,4.2],[x-3,y-18+dy+sweep,1.6]])
      ink.chain([[x-15,y-12+dy+sweep,.8],[x-12,y-17+dy+sweep,.85],[x-9,y-18+dy+sweep,.6]],0)
      break
    }
    case 'curl':
      ink.chain([[x, y, 4], [x - 7, y - 4, 3.4], [x - 10, y - 10 + dy, 3.5]])
      ink.oval(x - 5, y - 12 + dy, 8.6, 8.3)
      ink.chain([[x - 8, y - 6 + dy, .9], [x - 9, y - 10 + dy, 1.3],
        [x - 8, y - 13 + dy, 1.2], [x - 5, y - 14 + dy, 1.1], [x - 3, y - 12 + dy, .7]], 0)
      ink.shape(x, y + dy, [[-5,-5],[-2,-8],[5,-10],[5,-6]], 0)
      break
    case 'bob':
      ink.chain([[x, y, 3], [x - 7, y - 4, 3.7], [x - 10, y - 7 + dy, 2.4]])
      break
    case 'saber':
    case 'hook': {
      const r = breed === 'siamese' || breed === 'dachshund' ? 1.7 : breed === 'britishShorthair' ? 3 : 2.3
      if (breed === 'dachshund') x += round(5 * foldWeight)
      const arch = breed === 'dachshund' ? 14 : 22
      const endY = y - arch + round((arch - 8) * flatten) + dy
      ink.chain([[x, y, r + 1], [x - 9, y - 3, r + .5], [x - 13, y - 8, r],
        [x - 15 + dy, endY + 3, r], [x - 14 + dy, endY, r],
        [x - 11 + dy, endY - 2, r], [x - 8 + dy, endY + (build.tail === 'hook' ? 0 : -4), r]])
      if (breed === 'orangeTabby') {
        ink.box(x - 17 + dy, endY + 4, 5, 1, 0)
        ink.box(x - 16 + dy, endY + 8, 5, 1, 0)
      }
      break
    }
    default: {
      const fold = round(9 * foldWeight)
      const tip = Math.min(GROUND - y - 6, (build.tail === 'brush' ? 5 : -10) + dy - fold)
      ink.chain([[x, y, 3], [x - 7, y - 4, 3.6], [x - 13 + fold * .6, y + tip / 2, 4.6], [x - 18 + fold, y + tip, 2]])
      ink.shape(x + fold, y, [[-10,0],[-16,tip+6],[-15,tip+3],[-20,tip+4],[-17,tip],[-21,tip-3],[-11,tip-1]])
    }
  }
}

// Ear pivots, nose and cheek markings follow the face joint, including on walls.
function smallHead(ink: Ink, [x, y]: Point, build: Build, blink: boolean, twitch: number, yawn: number, trail: number) {
  const { ear } = build
  const flick = Math.max(-2, Math.min(3, twitch))
  if (ear === 'long') {
    const top = Math.max(5, y - 26 + round(10 * trail))
    const sweep = round(13 * trail) + flick
    ink.chain([[x,y-4,3],[x+3-sweep,top+7,3.4],[x+3-sweep,top+1,2.2]])
    ink.chain([[x-4,y-5,3],[x-9-sweep,top+7,4],[x-11-sweep,top+3,2.8]])
    ink.chain([[x-6,y-8,1],[x-10-sweep,top+5,1.25]],0)
  } else if (ear === 'disc' || ear === 'fan') {
    const r = ear === 'fan' ? 7 : 4
    ink.oval(x + 4, y - 8, r - 1, r + 1)
    ink.oval(x - 6 - flick, y - 9, r, r + 1)
    ink.oval(x - 6 - flick, y - 10, r - 2, r - 2, 0)
  }
  const pointed = ear === 'tiny'
  ink.oval(x, y, pointed ? 9 : 10.5, pointed ? 8 : 9)
  if (pointed) {
    ink.shape(x,y,[[3,-6],[15,3],[14,6],[4,8]])
    ink.oval(x+15,y+2,2,2)
    ink.oval(x-4,y-6,3.5,4)
    ink.oval(x-4,y-6,1.6,2,0)
    ink.box(x+9,y+5,3,1,0)
  } else {
    ink.oval(x+6,y+3,6,5)
    ink.box(x+11,y+1,3,2)
    ink.box(x+10,y+4,2,1,0)
    if (ear === 'disc') {
      ink.oval(x-3,y+4,8,6)
      ink.chain([[x-8,y+2,.8],[x-7,y+5,.8],[x-4,y+6,.8]],0)
    } else if (ear === 'flap') {
      ink.oval(x-6,y-6,5,4.5)
      ink.chain([[x-10,y-6,.7],[x-7,y-3,1],[x-4,y-5,1]],0)
      ink.shape(x,y,[[2,-9],[6,-9],[3,-4],[2,-2],[0,-4]],0)
    } else if (ear === 'lop') {
      const tip = x - 11 - round(8 * trail) - flick
      const end = Math.min(GROUND-6, y+7-round(7*trail))
      ink.chain([[x-4,y-7,4],[x-10,y-4,5],[tip,end,5.6]])
      ink.chain([[x-3,y-6,.8],[x-5,y-1,.9],[tip+4,end+1,1],[tip,end+4,1],[tip-3,end+2,.8]],0)
    }
    if (ear === 'fan' || ear === 'disc') {
      ink.box(x+10,y+4,6,1)
      ink.box(x+12,y+6,3,1)
    }
  }
  if (yawn > .2) ink.oval(x+8,y+5,2.5,2*yawn,0)
  ink.box(x+3,y-(blink ? 0 : 2),4,blink ? 1 : 4,0)
  if (!blink) ink.box(x+5,y-2,1,1)
}

function head(ink: Ink, [x, y]: Point, build: Build, cat: boolean, breed: PetBreed, blink: boolean, twitch: number, yawn: number) {
  const { ear, muzzle } = build
  const tip = (ear === 'bat' ? -17 : cat ? -13 : -15) + twitch
  if (ear === 'round') {
    ink.oval(x - 7, y - 10, 4.6, 8)
    ink.oval(x + 4, y - 10, 4, 7)
  } else if (ear !== 'drop') {
    ink.shape(x, y, [[-11,-3],[-10,tip+2],[-9,tip],[-7,tip],[1,-7],
      [4,tip+1],[6,tip+1],[8,-3]])
  }
  ink.oval(x, y, cat ? 11.7 : 11, cat ? 10.3 : 9.5)
  if (cat) {
    ink.oval(x + 4, y + 3, 8.8, 6.4)
    ink.box(x + 10, y + 1, muzzle + 2, 3)
    ink.box(x + 11, y + 4, 6, 1)
    ink.box(x + 12, y + 6, 4, 1)
    ink.box(x + 9, y + 4, 2, 1, 0)
    ink.box(x + 8, y + 6, 2, 1, 0)
    if (breed === 'orangeTabby') {
      ink.box(x + 1, y - 10, 2, 4, 0)
      ink.box(x + 5, y - 9, 1, 3, 0)
      ink.box(x - 9, y, 4, 1, 0)
      ink.box(x - 9, y + 3, 3, 1, 0)
    }
  } else {
    // Stepped bridge, nose and smile in profile.
    const nose = x + 10 + muzzle
    ink.box(x + 5, y + 1, 5 + muzzle, 5)
    ink.box(nose - 2, y, 4, 3)
    ink.box(x + 6, y + 5, 3 + muzzle, 3)
    ink.box(x + 4, y + 8, 3 + muzzle, 1)
    ink.box(nose - 4, y + 1, 2, 1, 0)
    ink.box(nose - 6, y + 4, 2, 1, 0)
    ink.box(nose - 5, y + 5, 6, 1, 0)
    if (breed === 'shiba') ink.box(x + 3, y - 5, 3, 1, 0)
    if (breed === 'borderCollie' || breed === 'corgi') {
      ink.shape(x,y,[[0,-9],[4,-9],[2,-4],[1,-2]],0)
    }
  }
  if (ear === 'drop' || ear === 'fold') {
    const end = ear === 'fold' ? 1 : 9
    ink.oval(x - 8, y + end - 6, 5.6, 7.2)
    ink.chain([[x - 3,y - 4, .8], [x - 3, y + end - 2, .8], [x - 6, y + end + 1, .8],
      [x - 10, y + end + 1, .8]], 0)
  } else if (ear === 'round') {
    ink.oval(x - 7, y - 11, 2.1, 4.2, 0)
  } else {
    ink.shape(x, y, [[-8,tip+4],[-4,-7],[-8,-5]],0)
  }
  if (yawn > .15) {
    const mouth = round(yawn * 6)
    ink.oval(x + 8, y + 6 + mouth / 2, 6, 3 + mouth / 2)
    ink.oval(x + 10, y + 5 + mouth / 2, 4.6, .6 + mouth / 2, 0)
    ink.box(x + 7, y + 5 + mouth, 4, 1)
  }
  if (blink) {
    ink.box(x + 3, y, 4, 1, 0)
  } else {
    ink.box(x + 4, y - 2, cat ? 4 : 3, 4, 0)
    if (cat) ink.box(x + 6, y - 2, 1, 3)
    else ink.box(x + 6, y - 2, 1, 1)
  }
}
function clothes(ink: Ink, outfit: PixelPetState['outfit'], [x, y]: Point, [sx, sy]: Point, depth: number, arch: number, wave: number) {
  // Track the spine between hip and shoulder, including seated and bowed poses.
  const spine = (u: number) => {
    const t = Math.max(0, Math.min(1, (u - x) / (sx - x)))
    return round(y + (sy - y) * t - arch * (1 - Math.abs(2 * t - 1)))
  }
  const top = y - depth
  const mid = round((x + sx) / 2)
  const center = spine(mid)
  switch (outfit) {
    case 'none': return
    case 'hoodie':
      ink.oval(sx - 4, sy - 8, 7.5, 5.4)
      ink.chain([[sx - 10,sy - 9,.8],[sx - 6,sy - 6,.8],[sx + 2,sy - 7,.8]], 0)
      ink.chain([[sx + 2,sy - 6,.8],[sx,sy,.8],[sx + 1,sy + 3,.8]],0)
      ink.box(sx, sy + 3, 3, 2, 0)
      ink.box(x + 2, spine(x + 2) - depth + 1, 1, depth * 2 - 2, 0)
      ink.shape(mid,center,[[-4,3],[-2,0],[3,0],[5,3]],0)
      ink.box(mid - 2, center + 1, 5, 2)
      return
    case 'raincoat':
      ink.shape(x,y,[[-6,-3],[-3,-depth],[mid-x,center-y-depth-1],[sx-x-4,sy-y-depth-1],
        [sx-x+6,sy-y+depth-1],[mid-x,center-y+depth],[-11,depth]])
      ink.oval(sx - 5, sy - 9, 7, 5)
      ink.chain([[sx - 11,sy-10,.8],[sx - 8,sy-7,.8],[sx-2,sy-6,.8]],0)
      for (let u = x - 7; u < sx - 1; u++) ink.box(u, spine(u) + depth - 4, 1, 2, 0)
      ink.box(x - 2, top + 2, 5, 1, 0)
      ink.box(x - 4, top + 3, 2, 2, 0)
      ink.box(sx + 1, sy - 2, 2, 2, 0)
      ink.box(sx + 1, sy + 2, 2, 2, 0)
      return
    case 'sweater':
      ink.box(x + 1, spine(x + 1) - depth, 2, depth * 2, 0)
      ink.box(sx - 4, spine(sx - 4) - depth, 2, depth * 2, 0)
      for (let u = x + 5; u < sx - 5; u += 5) {
        const v = spine(u + 1)
        ink.box(u, v - 1, 3, 1, 0)
        ink.box(u + 1, v - 2, 1, 3, 0)
        ink.box(u + 1, v - 5, 1, 1, 0)
        ink.box(u + 1, v + 3, 1, 1, 0)
      }
      return
    case 'overalls':
      ink.chain([[mid - 4,spine(mid - 4) - depth,.8],[mid,center,.8],[sx + 2,sy - 1,.8],[sx + 4,sy - 5,.8]],0)
      ink.chain([[mid,center - depth,.8],[mid + 3,spine(mid + 3) - 3,.8],[sx - 1,sy - 4,.8],[sx + 1,sy - 7,.8]],0)
      ink.box(mid + 1,center - 2,2,2)
      ink.box(mid + 1,center - 2,1,1,0)
      ink.shape(x,y,[[-3,-1],[4,-1],[4,4],[1,6],[-3,4]],0)
      ink.shape(x,y,[[-2,0],[3,0],[3,3],[1,5],[-2,3]])
      return
    case 'cape': {
      // The collar stays fixed. The outer forks flutter as the spine bends.
      const tip = top - 4 + round(wave)
      const end = x - 15
      ink.shape(0,0,[[sx,sy-8],[mid,center-depth-4],[x-3,tip-3],[end,tip-1],
        [end+6,tip+4],[end+1,tip+9],[x,tip+8],[mid,center+2],[sx,sy-2]])
      ink.chain([[end+5,tip,.85],[x-2,tip-1,.85],[mid,center-depth-2,.85],[sx-3,sy-6,.85]],0)
      ink.chain([[end+7,tip+7,1],[x,tip+6,1],[mid,center,.8],[sx-2,sy-3,.8]],0)
      ink.shape(sx,sy,[[-4,-4],[0,-7],[4,-4],[0,0]],0)
      ink.box(sx-1,sy-5,2,3)
      return
    }
    case 'sailor': {
      // Broad squared lapel with a double stripe and a knotted neckerchief.
      ink.shape(mid,center,[[-6,-depth-2],[sx-mid,sy-center-depth-1],
        [sx-mid+3,sy-center+2],[-5,3]])
      for (const offset of [0, 3]) {
        ink.chain([[mid-4+offset,center-depth-1,.8],[mid-4+offset,center+1-offset,.8],
          [sx+2,sy-offset,.8]],0)
      }
      ink.box(x-2,y-4,2,9,0)
      ink.shape(sx,sy,[[0,0],[4,-2],[8,6],[4,4],[1,8]],0)
      ink.box(sx+2,sy-2,3,3)
      return
    }
    case 'dino': {
      for (let u = x-4; u < sx-3; u += 6) {
        const high = u < x ? 5 : 8
        ink.shape(u,spine(u)-depth,[[-3,3],[-2,-high+1],[0,-high],[5,2]])
        ink.box(u-1,spine(u)-depth-3,1,3,0)
      }
      for (let u = x; u < sx-2; u += 7) {
        ink.box(u,spine(u)-3,3,3,0)
        ink.box(u+3,spine(u)+1,2,2,0)
      }
      ink.chain([[sx-3,sy-depth,1],[sx-2,sy+2,1],[sx+3,sy+5,1]],0)
      return
    }
    case 'dress': {
      const waist = mid-1
      const hem = Math.min(GROUND-2, y+depth+2)
      const edge = x-11+round(wave)
      ink.shape(0,0,[[waist,center-depth],[x-4,top-2],[edge,hem-1],[waist+2,hem-1]])
      for (let u = edge+2; u < waist+2; u += 5) {
        ink.oval(u,hem-1,3,2)
        ink.box(u-1,hem-2,3,1,0)
        ink.chain([[waist+(u-waist)*.5,spine(waist)-3,.7],[u,hem-5,.9]],0)
      }
      ink.box(waist,center-depth,2,2*depth,0)
      ink.shape(waist,center-depth,[[-7,-4],[0,-1],[5,-4],[5,3],[0,1],[-7,3]])
      ink.box(waist-1,center-depth-1,2,2,0)
      return
    }
    case 'hiker': {
      // A rolled mat, folded flap, buckle and two straps.
      const pack = x+3
      const v = spine(pack)-depth
      ink.box(pack-7,v-8,15,15)
      ink.oval(pack-5,v-9,4,4)
      ink.box(pack-5,v-13,12,7)
      ink.oval(pack+6,v-10,3,3)
      ink.oval(pack-5,v-9,2.3,2.3,0)
      ink.box(pack-5,v-10,2,2)
      ink.box(pack+3,v-12,2,6,0)
      ink.shape(pack,v,[[-6,-4],[7,-4],[7,4],[5,6],[-4,6],[-6,4]],0)
      ink.box(pack-4,v-3,9,7)
      ink.box(pack-3,v-1,7,1,0)
      ink.box(pack,v-2,2,4,0)
      ink.chain([[sx-4,sy-depth,.9],[sx-1,sy+1,.9],[sx-2,sy+depth,.9]],0)
      return
    }
    case 'knight': {
      for (let u = x-2; u < sx-6; u += 5) {
        const v = spine(u)
        ink.box(u-1,v-depth-2,5,4)
        ink.chain([[u,v-depth-1,.8],[u+2,v,.8],[u,v+depth-1,.8]],0)
        ink.box(u+2,v-depth,2,2,0)
      }
      ink.oval(sx-2,sy-3,8.5,8)
      ink.chain([[sx-10,sy-3,1],[sx-7,sy-8,1],[sx-2,sy-9,1],[sx+4,sy-5,1]],0)
      ink.shape(sx,sy,[[-9,-4],[4,-4],[3,3],[-2,7],[-8,3]],0)
      ink.shape(sx,sy,[[-7,-2],[2,-2],[1,2],[-2,5],[-6,2]])
      ink.box(sx-4,sy,4,1,0)
      ink.box(sx-3,sy-1,1,4,0)
      return
    }
    case 'bee': {
      // The upper wing flaps around the thorax. Leave ink around each stripe.
      const wing = center - depth - round(wave)
      ink.oval(mid-2,wing-6,5,9)
      ink.oval(mid-2,wing-6,3,6,0)
      ink.oval(mid-8,wing-2,7,5)
      ink.oval(mid-8,wing-2,5,3,0)
      for (let u = x-2; u < sx-3; u += 7) {
        const v = spine(u)
        ink.chain([[u,v-depth+1,1.65],[u+2,v,1.7],[u,v+depth-1,1.65]],0)
      }
      return
    }
  }
}

function accessory(ink: Ink, item: PixelPetState['accessory'], [x, y]: Point, [sx, sy]: Point, flutter: number) {
  const collar: [number,number,number][] = [[sx - 4, sy - 9, .9], [sx + 2, sy - 5, 1], [sx + 7, sy - 4, 1]]
  switch (item) {
    case 'none': return
    case 'hexTag':
      ink.chain(collar, 0)
      ink.oval(sx + 7, sy, 4, 4)
      ink.oval(sx + 7, sy, 2.7, 2.5, 0)
      ink.box(sx + 6, sy - 1, 2, 2)
      return
    case 'scarf':
      ink.shape(sx, sy, [[-2,-9],[-14,-12+flutter],[-22,-11+flutter],[-19,-14+flutter],
        [-22,-17+flutter],[-13,-17+flutter],[0,-12]])
      ink.chain(collar.map(([u,v]) => [u,v-1,3.4]))
      ink.chain(collar,0)
      ink.box(sx - 17,sy - 16 + flutter,1,4,0)
      ink.box(sx - 14,sy - 16 + flutter,1,4,0)
      return
    case 'cap':
      ink.oval(x + 1, y - 9, 11, 7)
      ink.box(x - 10,y - 10,27,3)
      ink.box(x - 10,y - 8,22,1,0)
      ink.box(x + 2,y - 13,3,3,0)
      ink.box(x - 1,y - 17,4,2)
      return
    case 'glasses':
      ink.box(x - 6, y - 2, 8, 1, 0)
      ink.oval(x + 5, y, 6.6, 6.6)
      ink.oval(x + 5, y, 5.4, 5.4, 0)
      ink.oval(x + 5, y, 4, 4)
      ink.box(x + 3,y - 2,2,2,0)
      ink.box(x + 5,y - 3,1,1,0)
      return
    case 'bow':
      ink.shape(sx,sy,[[-9,-10],[-2,-7],[5,-10],[5,-1],[-2,-4],[-9,-1]])
      ink.shape(sx,sy,[[-8,-8],[-2,-6],[4,-8],[4,-3],[-2,-5],[-8,-3]],0)
      ink.box(sx - 4,sy - 7,4,4)
      ink.box(sx - 3,sy - 6,2,2,0)
  }
}

// Rotate the articulated pose on the integer grid. Calculate its support
// point from the current silhouette, including the ears, paws and clothes.
function turn(ink: Ink, pivotY: number, angle: number, targetX: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  let top = Infinity
  let bottom = -Infinity
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      if (!ink.pixels[y * WIDTH + x]) continue
      const dy = (x - CENTER) * sin + (y - pivotY) * cos
      top = Math.min(top, dy)
      bottom = Math.max(bottom, dy)
    }
  }
  const cy = round(Math.max(2 - top, GROUND - bottom))
  const result = new Ink()
  for (let y = 0; y <= GROUND; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const u = round(CENTER + (x - targetX) * cos + (y - cy) * sin)
      const v = round(pivotY - (x - targetX) * sin + (y - cy) * cos)
      if (u >= 0 && u < WIDTH && v >= 0 && v < HEIGHT) {
        result.pixels[y * WIDTH + x] = ink.pixels[v * WIDTH + u]
      }
    }
  }
  return result
}

function spark(ink: Ink, x: number, y: number, heart: boolean) {
  if (heart) {
    ink.box(x + 1, y, 3, 1)
    ink.box(x + 5, y, 3, 1)
    ink.box(x, y + 1, 9, 3)
    for (let i = 1; i <= 4; i++) ink.box(x + i, y + i + 3, 9 - i * 2, 1)
  } else {
    ink.box(x, y, 5, 1)
    for (let i = 1; i <= 3; i++) ink.box(x + 4 - i, y + i, 1, 1)
    ink.box(x, y + 4, 5, 1)
  }
}

// Props stay inside the pet's own pixel grid and follow the same clock as
// its joints. Neither the butterfly nor the ball adds an element to a post.
function butterflyAt(ink: Ink, t: number, weight: number) {
  const beat = tau * t
  const wings = Math.sin(beat * 12)
  const swoop = smooth(1 - Math.abs(t - .34) / .14) + smooth(1 - Math.abs(t - .64) / .13)
  const x = round(52 + 18 * weight - 3 * swoop + 2 * Math.sin(beat * 3))
  const y = round(9 + 7 * weight + 13 * swoop + 2 * Math.cos(beat * 4))
  const span = round(weight * (3.5 + wings * 1.6))
  if (!span) return
  ink.box(x, y - 1, 1, 5)
  for (const side of [-1, 1]) {
    ink.oval(x + side * span * .6, y - 1, span * .63, 3 * weight)
    ink.box(x + side * 2 - 1, y + 1, 3, 2)
    if (span > 3) ink.box(x + side * 3, y - 2, 1, 1, 0)
  }
}

function fetchBall(ink: Ink, face: Point, muzzle: number, t: number, weight: number) {
  const radius = round(6 * weight)
  if (!radius) return
  const mouth = Math.min(71, face[0] + muzzle + 9)
  const jawY = Math.min(GROUND - 6, face[1] + 8)
  let x = mouth
  let y = jawY
  if (t < .3) {
    // One short bounce into the open mouth.
    const u = t / .3
    x += (72 - x) * (1 - u)
    y = GROUND - 6 - (u < .5 ? 19 * (1 - 4 * u * u) : 8 * 4 * (2 * u - 1) * (2 - 2 * u))
    y += (jawY - y) * smooth((u - .86) / .14)
  } else if (t > .68) {
    const fall = Math.min(1, (t - .68) / .19)
    const rebound = smooth((t - .87) / .13)
    x += (72 - x) * smooth((t - .68) / .32)
    y += (GROUND - 6 - y) * fall ** 2 - 6 * Math.sin(Math.PI * rebound)
  }
  ink.oval(x, y, radius + .9, radius + .9, 0)
  ink.oval(x, y, radius, radius)
  if (radius >= 4) {
    ink.chain([[x-4,y-2,.8],[x-1,y,.85],[x+3,y,.8],[x+4,y-1,.8]],0)
    ink.box(x-2,y-4,2,2,0)
  }
}

export function petFrame(
  breed: Pick<PetCatalogItem, 'id' | 'species'>,
  look: Pick<PixelPetState, 'outfit' | 'accessory'> & { form?: PetStage },
  motion: Motion, seconds: number, mood: Mood = 'idle', gait = 1, grip?: Grip, turnWeight = 0, clock = seconds, hop = 0, weight = 1, jumpPhase?: JumpPhase,
) {
  let ink = new Ink()
  const cat = breed.species === 'cat'
  const small = !cat && breed.species !== 'dog'
  const low = small && breed.species !== 'rabbit' && breed.species !== 'chinchilla'
  const base = growthBuild(builds[breed.id], look.form)
  const build = turnWeight ? { ...base, muzzle: round(base.muzzle * (1 - .85 * turnWeight)) } : base
  const running = motion === 'run'
  const moving = running || motion === 'walk'
  const t = (seconds / motionSeconds[motion]) % 1
  const cycle = t * tau
  const climb = motion === 'climb' ? grip ? smooth(grip.progress) : 1 : 0
  // A manual switch can arrive at any point in a held pose. Release only
  // the gesture, keeping breathing, blinking and the tail on their own clock.
  const envelope = (start: number, end: number) => hold(t, start, end) * weight
  const tuck = motion === 'roll' ? envelope(.2, .8) : 0
  const bow = motion === 'nuzzle' ? envelope(.23, .78) : 0
  const rest = motion === 'sleep' ? envelope(.16, .87) : 0
  const sustained = envelope(.22, .79)
  const gesture = gesturePose(motion, t, weight)
  const { scratch, butterfly, swat, playBow, knead, arch: archBack, dip, fetch } = gesture
  const sit = ['sit', 'paw', 'beg', 'groom', 'scratch', 'butterfly'].includes(motion) ? sustained : 0
  const scratchBeat = scratch * Math.sin(cycle * 8)
  const bounce = playBow * Math.cos(cycle * 3)
  const press = knead * Math.cos(cycle * 5)
  const paw = motion === 'paw' ? envelope(.32, .72) : 0
  const beg = motion === 'beg' ? envelope(.34, .71) : 0
  const groom = motion === 'groom' ? envelope(.28, .76) : 0
  const sniff = motion === 'sniff' ? sustained : 0
  const yawn = motion === 'yawn' ? weight * smooth(Math.sin(Math.PI * t) ** 4) : 0
  const shake = motion === 'shake' ? sustained * Math.sin(cycle * 5) : 0
  const dig = motion === 'dig' ? sustained : 0
  const stretch = motion === 'stretch' ? envelope(.35, .66) : 0
  const pounce = motion === 'pounce' ? envelope(.24, .78) : 0
  const spring = Math.max(0, 1 - ((t - .51) / .21) ** 2)
  const jump = motion === 'jump' || jumpPhase ? jumpPose(t, weight, jumpPhase) : undefined
  if (moving) gait *= 1 - hop
  const leap = pounce * spring * .55 + (moving && !jump ? .25 * hop : 0)
  const crouch = jump ? Math.min(1, build.height / 16) * (5 * jump.loadLegs + 3 * jump.brace
    + 2.5 * jump.follow - jump.rebound) : 3 * pounce * (1 - spring)
  const pose = { gesture, climb, grip, jump, turn: turnWeight, tuck, bow, leap, rest, sit, stretch, paw, dig, beg, groom, pounce, gait }
  const breathe = round(.65 * Math.sin(clock * 3) * (1 - climb) * (1 - tuck) * (moving ? 1 - gait : 1))
  const bound = breed.species === 'rabbit' && running ? 3 * Math.max(0, Math.sin(cycle - 1.55)) : 0
  const bob = moving ? round(gait * ((running ? 1.45 : .7) * Math.sin(2 * cycle - 1) - bound)) : 0
  const lean = jump ? round(-3.5 * jump.launch + 3 * jump.reach + 1.5 * jump.brace - 1.5 * jump.follow)
    : running ? round(gait * 1.5 * Math.sin(cycle + .5)) : 0
  const loading = grip ? Math.sin(Math.PI * grip.progress) : 0
  const height = build.height + round((Math.min(15, build.height) - build.height + gait * Math.sin(2 * cycle)) * climb
    - 3 * loading - 2 * turnWeight
    + (10 - build.height) * tuck + (build.depth + 2 - build.height) * rest
    + 15 * leap + (jump?.lift ?? 0) - crouch + bow * 2)
  const midY = GROUND - height + bob
  const extension = jump ? Math.min(2, 26 - build.back) * (jump.launch + jump.reach) - 2 * jump.gather : 0
  const back = build.back - round(-extension + (build.back - 13) * tuck + 3 * climb + sit * build.back * .32 + 3 * beg
    + (build.back - 10) * turnWeight + Math.max(0, build.back - 18) * .55 * loading)
  const hipY = midY - lean + round((build.height - 9) * sit - stretch * (cat ? 4 : 2)
    - 4 * playBow + 2 * bounce - 4 * archBack + 2 * knead)
  const hip: Point = [CENTER - Math.floor(back / 2) + (jump?.shift ?? 0) - round(4 * sit + 2 * stretch - 3 * turnWeight),
    jump ? Math.min(GROUND - build.depth - 1, hipY) : hipY]
  const lower = build.height - build.depth - 1
  const shoulder: Point = [hip[0] + back + round(shake * 1.6 + press + 2 * swat), Math.min(GROUND - Math.max(9, build.depth + (small ? 2 : 1)),
    midY + lean + breathe + round(bow * (lower + 1.2 * Math.sin(cycle * 3))
      + (stretch + sniff * .7 + dig * .55 + dip + playBow + knead * .55) * lower
      + 2 * shake - 2 * sit - 4 * beg - 4 * loading - 5 * swat - 2 * butterfly
      - 3 * archBack + 1.3 * press - 2 * bounce))]
  const [hx, hy] = hip
  const [sx, sy] = shoulder
  const rub = Math.sin(cycle * 3)
  const face: Point = [
    sx + (cat ? 7 : 6) + round((running ? 2 * gait : 0) + (1 + 2 * rub) * bow - 4 * tuck + 2 * climb
      - (build.muzzle - 2) * loading + shake + sniff * (2 + Math.sin(cycle * 3)) - 2 * sit + groom * 3 - 2 * yawn - (cat ? 12 : 11) * turnWeight
      - 4 * scratch + 2 * playBow - archBack - 3 * butterfly + swat),
    Math.min(GROUND - 10, sy - (low ? 5 : small ? 9 : cat ? 11 : 13) + (running ? round(4 * gait) : 0) - (mood === 'curious' ? 1 : 0)
      + round((cat ? 10 : 12) * rest + (5 + 2 * rub) * bow + 8 * tuck + 7 * climb + leap * 3 + 4 * turnWeight
        + (13 + 1.5 * Math.sin(cycle * 5)) * sniff + (7 + rub) * stretch + dig * (3 + Math.cos(cycle * 4))
        + groom * (7 + 2 * Math.cos(cycle * 4)) - 5 * yawn - sit + 2 * shake + pounce * (5 - spring)
        + 7 * scratch + 1.5 * scratchBeat + 7 * playBow + 2 * bounce + 6 * knead + press
        + 10 * archBack - 4 * butterfly - 2 * swat + 12 * dip - fetch * Math.sin(cycle * 3))),
  ]
  if (butterfly) face[1] = Math.max(20, face[1])
  if (jump) {
    // Look ahead on takeoff and down at the foothold before the chest follows.
    face[0] = Math.min(77 - build.muzzle - 12, face[0] + round(2 * (jump.gather + jump.reach)))
    face[1] = Math.max(19, Math.min(GROUND - 10, face[1] + round(2 * jump.loadLegs
      + 3 * jump.gather + 5 * jump.reach + 2 * jump.brace - jump.follow)))
  }
  const relaxed = Math.sin(clock * (mood === 'happy' ? 6 : 3)) * (1 - rest)
  const wag = jump ? relaxed + jump.loadLegs + jump.launch - 1.5 * jump.reach + jump.follow
    : moving ? relaxed * (1 - gait) + gait * Math.sin(cycle)
    : relaxed + (bow + beg + paw) * Math.sin(cycle * 6) + dig * Math.sin(cycle * 4) - 2 * shake
  const tailBeat = playBow * 2.7 * Math.sin(cycle * 7) + fetch * 2 * Math.sin(cycle * 5)
    + archBack * Math.sin(cycle * 2) + .6 * press
  const blink = scratch > .6 || knead > .45 || turnWeight > .65 || mood === 'sleeping' || rest > .4 || bow > .55 || tuck > .7 || yawn > .25 || groom > .45 || Math.abs(shake) > .7 || stretch > .5 || (clock + .9) % 3.8 > 3.63
  const tailRoot: Point = [hx + round(13 * turnWeight), hy - round(3 * turnWeight)]
  tail(ink, tailRoot, build, wag * (cat ? 2 : 1) + tailBeat, running ? gait : leap + tuck + climb + .75 * sit + .6 * turnWeight
    + (jump ? .7 * jump.launch + .94 * jump.gather + .28 * jump.reach : 0), breed.id, Math.min(1, climb + .6 * loading + (jump ? .55 * jump.reach : 0)))
  for (const near of [false, true]) {
    leg(ink, hip, false, near, motion, t, build, pose)
    leg(ink, shoulder, true, near, motion, t, build, pose)
  }
  const arch = (small ? 4 : cat ? 4 * stretch : 0) + 9 * archBack + 2 * knead + (jump?.gather ?? 0) * (cat ? 3 : 1.5)
  ink.chain([[hx,hy,build.depth + .8],[(hx + sx) / 2,(hy + sy) / 2 - arch,build.depth - .35],[sx,sy,build.depth + 1]])
  ink.chain([[sx,sy - 1,build.depth + 1], [face[0] - 2, Math.min(GROUND - 9,face[1] + 4),9]])
  if (small) {
    // Rounded haunches, with a separate quill fan for the hedgehog.
    ink.oval(hx+2,hy-3,build.depth+2,build.depth+3)
    if (breed.species === 'hedgehog') {
      const r = build.depth + 4
      const spine = Math.min(hy-3, GROUND-r-1)
      ink.oval(hx+4,spine,r+2,r)
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (.96 + i * .15)
        const x = hx + 4 + round((r + 1) * Math.cos(a))
        const y = spine + round((r - 1) * Math.sin(a))
        ink.shape(x,y,[[-3,2],[-5+round(2*Math.cos(a)),round(6*Math.sin(a))],[3,1]])
        if (i % 2) ink.box(x+1,y+3,2,1,0)
      }
    }
  }
  if (breed.id === 'ragdoll' || breed.id === 'golden' || breed.id === 'borderCollie') {
    ink.shape(sx,sy,[[4,-6],[12,-6],[9,-2],[12,-2],[8,2],[10,2],[5,8],[4,5],[1,9],[0,2]])
    ink.shape(hx,hy,[[0,1],[-5,8],[-5,5],[-9,7],[-7,2],[-10,4],[-7,-3]])
  }
  if (breed.id === 'tuxedo' || breed.id === 'borderCollie') {
    ink.shape(sx,sy,[[1,-6],[9,-6],[7,0],[4,5],[4,2],[1,3],[2,-1]],0)
  }
  if (look.form === 'star' && turnWeight < .65) {
    // A longer collar of fur and a four-point star cut into the chest.
    ink.shape(sx, sy, [[4,-7],[14,-5],[10,0],[13,0],[6,7],[6,4],[2,9],[0,3]])
    ink.box(sx + 5, sy, 1, 5, 0)
    ink.box(sx + 3, sy + 2, 5, 1, 0)
  }
  const wave = Math.sin(clock * 3) * 1.5 + (jump ? jump.launch - 2 * jump.reach + jump.follow : 0) + (moving ? Math.sin(cycle) * 1.5 * gait : 0)
  clothes(ink,look.outfit,hip,shoulder,build.depth,arch,wave)
  const twitch = round(2 * scratchBeat + 3 * archBack - 2 * butterfly + (jump ? 2 * jump.launch + jump.gather - jump.reach + jump.brace : 0) + 6 * turnWeight + 3 * shake + sniff * Math.sin(cycle * 5) + 2 * yawn)
  const flick = twitch || (!moving && clock % 4.5 > 4.2 ? 1 : 0)
  if (small) {
    const trail = Math.min(1, rest + tuck + (jump?.launch ?? 0) + (running ? gait * (.7 + .2 * Math.sin(cycle)) : 0))
    smallHead(ink,face,build,blink,flick,yawn,trail)
  } else head(ink,face,build,cat,breed.id,blink,flick,yawn)
  accessory(ink,look.accessory,face,shoulder,round(wag))

  if (scratch > .24) {
    // A narrow gap keeps the raised leg readable against a black coat.
    const reach = smooth((scratch - .24) / .76)
    const px = hx + round(2 + (face[0] - hx - 11) * reach + scratchBeat)
    const py = round(GROUND - 2 + (face[1] - GROUND + 5 + 4 * scratchBeat) * reach)
    const ankleX = hx + round(2 + 3 * reach)
    const ankleY = round(hy + (py - hy) * .47)
    ink.chain([[ankleX, ankleY, 4 * reach], [px, py, 4.6 * reach]], 0)
    ink.chain([[hx, hy, 3.6], [ankleX, ankleY, 2.5], [px, py, 2.3]])
    ink.oval(px + 1, py, 3, 2.3)
    if (scratchBeat < -.45) {
      ink.box(px - 8, py - 4, 4, 1)
      ink.box(px - 6, py - 7, 2, 2)
    }
  }
  if (butterfly) butterflyAt(ink, t, butterfly)
  if (fetch) fetchBall(ink, face, build.muzzle, t, fetch)
  if (groom) {
    // The near paw passes over the muzzle as the cat washes its face.
    const px = sx + round(8 * groom)
    const py = GROUND - 3 - round(groom * (build.height + 7 + 3 * Math.cos(cycle * 4)))
    ink.chain([[sx + 1, sy + 3, 2.8], [px, py, 3.1]])
    if (groom > .7) ink.box(px - 1, py - 2, 3, 1, 0)
  }
  if (dig > .4) {
    for (let i = 0; i < 3; i++) {
      const phase = (t * 4 + i / 3) % 1
      ink.box(sx + 6 - phase * 27, GROUND - 6 * Math.sin(Math.PI * phase), 2, 1)
    }
  }
  if (rest) {
    // The relaxed belly settles over folded legs.
    ink.oval(CENTER, midY + build.depth - 1, back / 2, Math.max(1, round(3 * rest)))
  }
  if (tuck) {
    const spin = smooth((t - .18) / .64)
    ink = turn(ink, midY, spin * tau, CENTER + round((spin * 2 - 1) * 6 * tuck))
  }
  if (look.form === 'star' && !tuck && !climb && !rest) {
    const x = 30 + round(2 * Math.sin(clock * 2) + 10 * turnWeight)
    const y = Math.max(5, midY - 25 + round(1.5 * wag))
    const r = Math.sin(clock * 4) > 0 ? 4 : 3
    ink.box(x - r, y, 2 * r + 1, 1)
    ink.box(x, y - r, 1, 2 * r + 1)
    ink.box(x - 1, y - 1, 3, 3)
    ink.box(x + 7, y - 2, 2, 2)
  }
  if (bow > .6) spark(ink, 65, 30 - 18 * t + rub, true)
  if (rest > .6) spark(ink, 62 + 4 * Math.sin(cycle), 39 - 13 * ((t * 3) % 1), false)
  return ink.pixels
}
