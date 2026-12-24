// Western dragon parts shared by every species: a wedge-shaped horned head
// with a heavy brow over narrow glowing eyes, clawed legs and dorsal spines.
// Nothing round-eyed: the look is fierce rather than cute.
import { Raster, TAU, knee, leaf, wrap, type Material, type Pattern, type Tone } from './mountKit'
import type { Kit, Mode } from './mountRigs'

export type Horns = 'swept' | 'ram' | 'spire' | 'crescent' | 'branch' | 'blade' | 'crown' | 'none'
export type HeadSpec = {
  scale?: number
  // Radians, positive turns the nose down.
  tilt?: number
  // Jaw opening in radians.
  jaw?: number
  horns?: Horns
  hornM?: Material
  skull?: Pattern
  // Spikes fanning back from the jaw hinge.
  frill?: Material | null
  noseHorn?: boolean
  // Snout length relative to the default.
  snout?: number
  eye?: Tone
  // 'dragon' default; 'raptor' low and flat; 'beak' blunt and armoured;
  // 'skull' bare bone with empty sockets.
  form?: 'dragon' | 'raptor' | 'beak' | 'skull'
  // Material of the skull itself, defaulting to the kit's skin.
  flesh?: Material
  // Hook for skins: called with the head's local-to-screen transform.
  extra?: (r: Raster, P: (u: number, v: number) => [number, number], s: number) => void
}

export function dragonHead(k: Kit, r: Raster, x: number, y: number, frame: number, spec: HeadSpec = {}) {
  const s = spec.scale ?? 1,
    tilt = spec.tilt ?? 0
  const c = Math.cos(tilt),
    sn = Math.sin(tilt)
  const P = (u: number, v: number): [number, number] => [x + (u * c - v * sn) * s, y + (u * sn + v * c) * s]
  const T = (pts: number[]) => {
    const out: number[] = []
    for (let i = 0; i < pts.length; i += 3) {
      const [a, b] = P(pts[i], pts[i + 1])
      out.push(a, b, pts[i + 2] * s)
    }
    return out
  }
  const snout = spec.snout ?? 1
  const tip = 15.5 * snout
  const hornM = spec.hornM ?? k.horn
  const horns = spec.horns ?? 'swept'
  const f = (frame / 36) * TAU
  horn(k, r, P, s, horns, hornM, true, f)
  // Lower jaw hinged under the ear, opening for fire or a roar.
  const jaw = spec.jaw ?? 0.03
  const hu = -4,
    hv = 2.6
  const J = (u: number, v: number) => {
    const du = u - hu,
      dv = v - hv
    return P(hu + du * Math.cos(jaw) - dv * Math.sin(jaw), hv + du * Math.sin(jaw) + dv * Math.cos(jaw))
  }
  if (jaw > 0.12) {
    const m1 = P(tip - 1, 3.2),
      m2 = J(tip - 2.5, 3.8)
    r.shape([...P(-3, 2.6), ...m1, ...m2, ...J(-2, 3.6)], k.custom.get('maw') ?? mawOf(k), { outline: 'none' }, 0, 0)
    r.tube([...J(tip - 5, 3.6), 1.1 * s, ...J(-1, 3.6), 1.2 * s], material(k, 'tongue', ['#5a0c18', '#8a1424', '#c02838', '#e8485a', '#ff7486', '#ffa8b4']), { outline: 'none' })
  }
  const lj = [...J(-4.5, 3.4), 3.8 * s, ...J(5, 4.8), 2.8 * s, ...J(tip - 1.5, 4.4), 1.6 * s]
  r.tube(lj, spec.form === 'skull' ? (spec.flesh ?? k.belly) : k.belly, { group: 1 })
  for (let u = 5; u < tip - 1; u += 2.6) {
    const [tx, ty] = J(u, 3.3)
    r.dot(tx, ty, k.white, 1)
  }
  const flesh = spec.flesh ?? k.skin
  const form = spec.form ?? 'dragon'
  // Skull: a wedge from a broad occiput to a long narrow snout.
  if (form === 'raptor') r.tube(T([-6, -0.6, 4.6, 1, -1.2, 4, 8 * snout, 0.6, 3, tip, 1.6, 2]), flesh, { group: 1, pattern: spec.skull })
  else if (form === 'beak') {
    r.tube(T([-6.5, -0.6, 6.2, 1, -1.2, 5.6, 7 * snout, 0.6, 4.6, tip - 2, 2, 3.4]), flesh, { group: 1, pattern: spec.skull })
    // A hooked horn beak over the mouth.
    r.shape([...P(tip - 6, -1.8), ...P(tip + 1.5, 0.6), ...P(tip + 0.5, 4.2), ...P(tip - 3, 3.4), ...P(tip - 6, 2.6)], spec.hornM ?? k.horn, {}, -0.4, -0.8)
  } else r.tube(T([-6.5, -0.4, 5.6, 0.5, -1.4, 5, 8 * snout, 0.2, 3.7, tip, 1.3, 2.4]), flesh, { group: 1, pattern: spec.skull })
  // Cheek muscle and the hard line of the mouth.
  if (form !== 'raptor') r.ellipse(...P(-2.5, 1.8), 4.6 * s, 3.4 * s, tilt, flesh, { group: 1, pattern: spec.skull })
  r.line(...P(-2.5, 2.8), ...P(tip + 0.2, 3.1), k.mouth)
  for (let u = 6; u < tip; u += 2.6) {
    const [tx, ty] = P(u, 3.6)
    r.dot(tx, ty, k.white, 1)
  }
  // Fangs at the front of both jaws.
  const [fx, fy] = P(tip - 2.6, 3.8)
  r.line(fx, fy, fx, fy + 1.6 * s, k.white)
  const [nx, ny] = P(tip - 0.6, 0.3)
  r.dot(nx, ny, k.ink, 1)
  const eye = spec.eye ?? k.eye
  if (form === 'skull') {
    // Empty sockets, a burning pupil in each and the bare nasal hole.
    r.ellipse(...P(1.6, -1.6), 2.8 * s, 2.2 * s, tilt - 0.2, k.p.material(Array(6).fill(k.p.colors[k.ink])), { outline: 'none' })
    r.dot(...P(2.2, -1.4), eye, 2)
    r.dot(...P(2.6, -1.8), k.white, 1)
    r.ellipse(...P(tip - 3, 0.2), 1.4 * s, 1 * s, tilt, k.p.material(Array(6).fill(k.p.colors[k.ink])), { outline: 'none' })
  } else {
    // A heavy brow ridge sloping down to the snout shades the eye.
    r.tube(T([-5, -5.2, 2, 1.5, -3.6, 1.7, 6.5, -1.9, 1.1]), k.back, { group: 1 })
    const [e1x, e1y] = P(0.3, -2.1),
      [e2x, e2y] = P(4.2, -1.3)
    r.line(e1x, e1y, e2x, e2y, eye)
    r.line(e1x, e1y + 1, e2x - 1, e2y + 1, k.ink)
    r.dot(...P(3, -1.6), k.glowHi, 1)
  }
  if (spec.noseHorn) r.shape(leaf(...P(tip - 4, -0.8), -1.15 + tilt, 6 * s, 3 * s, -0.2, 4), hornM, {}, -0.4, -0.8)
  if (spec.frill !== null) {
    const m = spec.frill ?? hornM
    for (let i = 0; i < 3; i++) {
      const [bx, by] = P(-6 + i, 1.5 + i * 1.6)
      r.shape(leaf(bx, by, Math.PI - 0.15 + i * 0.32 + Math.sin(f * 2 + i) * 0.04 + tilt, (7 - i * 1.4) * s, 2.8 * s, 0.15, 4), m, {}, -0.4, -0.8)
    }
  }
  horn(k, r, P, s, horns, hornM, false, f)
  spec.extra?.(r, P, s)
  return { P, nose: P(tip, 2.6), mouth: J(tip - 1, 3.8) }
}

function mawOf(k: Kit) {
  const m = k.p.material(['#2a0a14', '#3e0c18', '#5a1020', '#7a1626', '#a01e2c', '#c42a34'])
  k.custom.set('maw', m)
  return m
}
function material(k: Kit, key: string, colors: string[]) {
  let m = k.custom.get(key)
  if (!m) k.custom.set(key, (m = k.p.material(colors)))
  return m
}

// Horns in the head's local frame. The far horn sits higher and darker.
function horn(k: Kit, r: Raster, P: (u: number, v: number) => [number, number], s: number, style: Horns, m: Material, far: boolean, f: number) {
  if (style === 'none') return
  const dv = far ? -1.6 : 0,
    du = far ? 1.6 : 0
  const opt = { light: far ? -0.18 : 0, group: far ? 0 : 8 }
  const chain = (pts: number[]) => {
    const out: number[] = []
    for (let i = 0; i < pts.length; i += 3) {
      const [a, b] = P(pts[i] + du, pts[i + 1] + dv)
      out.push(a, b, pts[i + 2] * s)
    }
    return out
  }
  if (style === 'swept') {
    r.tube(chain([-4.5, -4, 2.4, -11, -7.4, 1.7, -18, -8.2, 1, -23, -6.6, 0.4]), m, opt)
    if (!far) r.tube(chain([-6.5, -0.6, 1.6, -12, 0.4, 1, -16.5, 2.6, 0.4]), m, opt)
  } else if (style === 'ram') {
    // A heavy horn curling back, down and forward round the ear.
    const pts: number[] = []
    for (let i = 0; i <= 8; i++) {
      const a = -1.6 - i * 0.46
      const rad = 7.4 - i * 0.35
      pts.push(-6 + Math.cos(a) * rad * 1.05, 0 + Math.sin(a) * rad * 0.95, 2.9 - i * 0.28)
    }
    r.tube(chain(pts), m, { ...opt, pattern: (t) => (wrap(t * 7) < 0.22 ? k.p.step(m, -1) : null) })
  } else if (style === 'spire') {
    r.tube(chain([-3.5, -4.5, 2.2, -8.5, -12, 1.5, -11.5, -19.5, 0.8, -12, -24, 0.3]), m, opt)
  } else if (style === 'crescent') {
    r.tube(chain([-3.5, -4.6, 2.1, -9, -10, 1.7, -10.5, -16, 1.2, -7.5, -20.5, 0.6, -3.5, -22, 0.3]), m, opt)
  } else if (style === 'branch') {
    r.tube(chain([-4, -4.4, 1.9, -9, -10, 1.4, -15, -14, 0.7]), m, opt)
    r.tube(chain([-8, -8.6, 1.1, -7, -15, 0.5]), m, opt)
    r.tube(chain([-12, -12, 0.9, -18, -11, 0.4]), m, opt)
  } else if (style === 'blade') {
    const [bx, by] = P(-4 + du, -4 + dv)
    const [tx, ty] = P(-21 + du, -10 + dv + Math.sin(f) * 0.3)
    r.shape(leaf(bx, by, Math.atan2(ty - by, tx - bx), Math.hypot(tx - bx, ty - by), 4.6 * s, 0.12, 6), m, { ...opt, gloss: true }, -0.4, -0.8)
  } else if (style === 'crown') {
    for (let i = 0; i < 4; i++) {
      const [bx, by] = P(-5.5 + i * 2.2 + du, -4.2 + i * 0.5 + dv)
      r.shape(leaf(bx, by, -1.95 + i * 0.22, (9 - Math.abs(i - 1) * 2.2) * s, 2.6 * s, -0.1, 4), m, { ...opt, gloss: true }, -0.4, -0.8)
    }
  }
}

// Dorsal spines along a chain of [x, y, r] points, leaning back.
export function spines(r: Raster, pts: number[], from: number, to: number, size: number, m: Material, lean = 0.7, step = 1) {
  const n = pts.length / 3
  for (let i = Math.max(0, from); i < Math.min(to, n - 1); i += step) {
    const a = i * 3,
      b = a + 3
    const dx = pts[b] - pts[a],
      dy = pts[b + 1] - pts[a + 1]
    const len = Math.hypot(dx, dy) || 1
    // The normal that points up the screen.
    let nx = dy / len,
      ny = -dx / len
    if (ny > 0) {
      nx = -nx
      ny = -ny
    }
    const rr = pts[a + 2]
    const bx = pts[a] + nx * rr * 0.7,
      by = pts[a + 1] + ny * rr * 0.7
    const h = size * (1 - ((i - from) / Math.max(1, to - from)) * 0.6) + rr * 0.25
    // Lean towards the tail: the tail is towards -x for these chains.
    const ang = Math.atan2(ny, nx) - lean * Math.sign(dx || 1)
    r.shape(leaf(bx, by, ang, h, Math.max(2.4, h * 0.55), 0, 3), m, {}, -0.4, -0.8)
  }
}

// A clawed leg. Forelegs bend the elbow back, hind legs the knee forward and
// the ankle back. `reach` swings the foot forward (+) or back (-).
export function limb(
  k: Kit,
  r: Raster,
  x: number,
  y: number,
  fx: number,
  fy: number,
  front: boolean,
  m: Material,
  near: boolean,
  thick = 1,
  pattern?: Pattern,
) {
  const opt = { group: near ? 2 : 3, light: near ? -0.04 : -0.16, pattern }
  if (front) {
    const [ex, ey] = knee(x, y, fx, fy - 2, 9 * thick, 8 * thick, -1)
    r.tube([x, y, 5.6 * thick, ex, ey, 3.8 * thick], m, opt)
    r.tube([ex, ey, 3.4 * thick, fx, fy - 1.5, 2.6 * thick], m, opt)
  } else {
    const ax = fx - 4 * thick,
      ay = fy - 6 * thick
    const [kx, ky] = knee(x, y, ax, ay, 9.5 * thick, 8 * thick, 1)
    r.tube([x, y, 7.4 * thick, kx, ky, 4.6 * thick], m, opt)
    r.tube([kx, ky, 4 * thick, ax, ay, 2.8 * thick], m, opt)
    r.tube([ax, ay, 2.6 * thick, fx, fy - 1.4, 2.2 * thick], m, opt)
  }
  // Three hooked talons.
  for (let i = 0; i < 3; i++) {
    const a = 0.25 + i * 0.42
    r.tube([fx + (i - 1) * 1.2, fy - 1.2, 1.2 * thick, fx + (i - 1) * 1.2 + Math.cos(a) * 3.6 * thick, fy - 1.2 + Math.sin(a) * 3 * thick, 0.4], k.claw, { outline: 'none', light: opt.light })
  }
}

// Foot targets for a gait. Flight tucks the forelegs and trails the hind legs.
export function foot(mode: Mode, ph: number, phase: number, x: number, y: number, front: boolean, stride = 10, lift = 6) {
  if (mode === 'run') {
    const c = wrap(ph + phase)
    const stance = 0.4
    if (c < stance) {
      const s = c / stance
      return [x + stride - s * stride * 2, y]
    }
    const s = (c - stance) / (1 - stance)
    const e = s * s * (3 - 2 * s)
    return [x - stride + e * stride * 2, y - Math.sin(Math.PI * s) * lift]
  }
  const sway = Math.sin(TAU * (ph + phase))
  return front ? [x + 3 + sway * 1.2, y - 4 + Math.cos(TAU * (ph + phase)) * 0.8] : [x - 9 + sway * 1.5, y - 2]
}

// A spade at the tip of a tail.
export function spade(r: Raster, x: number, y: number, angle: number, size: number, m: Material) {
  r.shape(leaf(x - Math.cos(angle) * 2, y - Math.sin(angle) * 2, angle - 0.55, size, size * 0.6, 0.3, 4), m, {}, -0.4, -0.8)
  r.shape(leaf(x - Math.cos(angle) * 2, y - Math.sin(angle) * 2, angle + 0.55, size, size * 0.6, -0.3, 4), m, {}, -0.4, -0.8)
}
