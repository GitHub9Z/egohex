// Wings built in 3D and projected for a camera a little above the flight
// path: x forward, y down, z towards the viewer. Feathers foreshorten through
// the stroke, the hand trails the arm, and the wing folds at elbow and wrist
// on the upstroke the way a bird's does.
import { Raster, type Material, type Pattern } from './mountKit'

export type V3 = [number, number, number]
const SE = Math.sin(0.3),
  CE = Math.cos(0.3)
export const project = (p: V3): [number, number] => [p[0], p[1] * CE + p[2] * SE]
const VIEW: V3 = [0, -SE, CE]
const LIGHT: V3 = (() => {
  const l = Math.hypot(0.3, 0.85, 0.42)
  return [-0.3 / l, -0.85 / l, 0.42 / l] as V3
})()
const add = (a: V3, b: V3, s = 1): V3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
// A direction in the spread wing plane: 0 points straight out, PI/2 back.
const flat = (a: number): V3 => [-Math.sin(a), 0, Math.cos(a)]
// The same direction pitched below the wing plane by `p` radians.
const pitched = (a: number, p: number): V3 => [-Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)]
// Raise a flat-wing vector by `lift` about the body axis. The far wing mirrors the near one.
function lifted(v: V3, lift: number, far: boolean): V3 {
  const c = Math.cos(lift),
    s = Math.sin(lift)
  const y = v[1] * c - v[2] * s,
    z = v[1] * s + v[2] * c
  return [v[0], y, far ? -z : z]
}

export type WingPose = {
  // Elevation of the arm and of the hand, radians, positive up.
  lift: number
  hand: number
  // 0 spread wide, 1 folded against the body.
  fold: number
  // Positive sweeps the whole wing back.
  sweep: number
  // Spread of the primary fan, 1 normal.
  fan?: number
  // Feathers pitch below the wing plane: a cupped, feathered upstroke.
  droop?: number
}
export type WingLook = {
  top: Material
  under: Material
  // Covert band over the feather roots and the leading edge.
  covert: Material
  // Optional colour for the outer primaries.
  tip?: Material
  primaries: number
  secondaries: number
  arm: [number, number, number]
  // Primary length, secondary length, covert depth.
  plume: [number, number, number]
  width?: number
}

// Shade of a flat surface with normal n: the visible side, lit from the key light.
function facing(n: V3) {
  const front = dot(n, VIEW) > 0
  const m: V3 = front ? n : [-n[0], -n[1], -n[2]]
  return { front, light: dot(m, LIGHT) }
}

type Plume = { base: V3; dir: V3; side: V3; length: number; width: number; m: Material; light: number }
function feather(r: Raster, f: Plume, group: number, outline: 'full' | 'outer') {
  // Seen nearly edge-on, a feather keeps only its silhouette: inner lines
  // between slivers would read as a comb of dark pixels.
  const [px, py] = project(f.side),
    [qx, qy] = project(f.dir)
  const across = Math.abs(px * qy - py * qx) * f.width
  if (across < 1.4) return
  const sliver = across < 2.8
  const pts: number[] = []
  const steps = 5
  const half = (u: number) => f.width * 0.5 * Math.sin(Math.PI * (0.16 + u * 0.84)) * (u < 0.15 ? 0.75 : 1)
  for (let i = 0; i <= steps; i++) {
    const u = i / steps
    pts.push(...project(add(add(f.base, f.dir, f.length * u), f.side, -half(u))))
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps
    pts.push(...project(add(add(f.base, f.dir, f.length * u), f.side, half(u))))
  }
  r.shape(pts, f.m, { group, outline: sliver ? 'none' : outline, shine: f.light - (sliver ? 0.25 : 0) })
}

export function wing(r: Raster, shoulder: V3, pose: WingPose, look: WingLook, far: boolean, lift = 0) {
  const { fold, sweep } = pose
  const fan = pose.fan ?? 1
  const droop = pose.droop ?? 0.1
  const [l1, l2, l3] = look.arm
  // Z fold: humerus swings back, forearm forward, hand back along the body.
  const a1 = 0.3 + sweep + fold * 0.9,
    a2 = -0.1 + sweep - fold * 1.5,
    a3 = 0.3 + sweep + fold * 2.15
  const L1 = pose.lift,
    L2 = pose.lift + (pose.hand - pose.lift) * 0.45,
    L3 = pose.hand
  const S = shoulder
  const E = add(S, lifted(flat(a1), L1, far), l1)
  const W = add(E, lifted(flat(a2), L2, far), l2)
  const H = add(W, lifted(flat(a3), L3, far), l3)
  const sideA = facing(lifted([0, -1, 0], L2, far)),
    sideB = facing(lifted([0, -1, 0], L3, far))
  const surf = (s: { front: boolean }) => (s.front ? look.top : look.under)
  const shine = (s: { light: number; front: boolean }) => 0.05 + s.light * 0.7 + lift + (s.front ? 0 : -0.06)
  const group = far ? 21 : 20
  const width = look.width ?? 1
  // Primaries fan from the hand, drawn outermost first so inner ones overlap.
  for (let i = look.primaries - 1; i >= 0; i--) {
    const u = i / Math.max(1, look.primaries - 1)
    const base = add(W, [H[0] - W[0], H[1] - W[1], H[2] - W[2]], 0.12 + u * 0.88)
    const a = Math.PI / 2 - (0.16 + u * 0.92) * fan * (1 - fold * 0.75) + fold * 0.55 + sweep * 0.25
    const length = look.plume[0] * (1 - (u - 0.6) * (u - 0.6) * 0.6) * (1 - fold * 0.15)
    const m = look.tip && u > 0.5 ? look.tip : surf(sideB)
    feather(r, { base, dir: lifted(pitched(a, droop * (1 - u * 0.5)), L3, far), side: lifted(flat(a - Math.PI / 2), L3, far), length, width: 4.6 * width, m, light: shine(sideB) - u * 0.04 }, group, 'full')
  }
  for (let i = look.secondaries - 1; i >= 0; i--) {
    const u = (i + 0.5) / look.secondaries
    const base = add(E, [W[0] - E[0], W[1] - E[1], W[2] - E[2]], u)
    const a = Math.PI / 2 + 0.06 - u * 0.16 + fold * 0.25
    const length = look.plume[1] * (0.92 + 0.08 * u) * (1 - fold * 0.3)
    feather(r, { base, dir: lifted(pitched(a, droop), L2, far), side: lifted(flat(a - Math.PI / 2), L2, far), length, width: 5 * width, m: surf(sideA), light: shine(sideA) }, group, 'full')
  }
  // Tertials fill the inner wing up to the body.
  const sideS = facing(lifted([0, -1, 0], L1, far))
  for (let i = 2; i >= 0; i--) {
    const u = (i + 0.5) / 3
    const base = add(S, [E[0] - S[0], E[1] - S[1], E[2] - S[2]], u)
    const a = Math.PI / 2 + 0.12 + fold * 0.2
    const length = look.plume[1] * (0.7 + 0.25 * u) * (1 - fold * 0.25)
    feather(r, { base, dir: lifted(pitched(a, droop * 1.1), L1, far), side: lifted(flat(a - Math.PI / 2), L1, far), length, width: 5.4 * width, m: surf(sideS), light: shine(sideS) + 0.04 }, group, 'full')
  }
  // Coverts: a soft band over the feather roots along the leading edge.
  const depth = look.plume[2]
  const behind = (p: V3, s: number, L: number) => add(p, lifted(flat(Math.PI / 2 + 0.05), L, far), depth * s)
  const band = [S, E, W, H, behind(H, 0.3, L3), behind(W, 0.85, L2), behind(E, 1, L1), behind(S, 1, L1)]
  const pts: number[] = []
  for (const p of band) pts.push(...project(p))
  r.shape(pts, look.covert, { group, shine: shine(sideA) + 0.12 })
  const [sx, sy] = project(S),
    [ex, ey] = project(E),
    [wx, wy] = project(W),
    [hx, hy] = project(H)
  r.tube([sx, sy, 3.4, ex, ey, 2.8, wx, wy, 2.1, hx, hy, 1.1], look.covert, { group, light: lift })
  return { E: [ex, ey], W: [wx, wy], H: [hx, hy], front: sideA.front }
}

// ---------------------------------------------------------------- membrane wings
export type BatLook = {
  membrane: Material
  bone: Material
  claw: Material
  // Humerus and forearm, then each finger from the leading edge back.
  arm: [number, number]
  fingers: number[]
  // How far the membrane reaches back along the flank.
  root?: number
  // Cuts holes and ragged edges in the membrane, for ghosts.
  tatter?: number
  // Pattern over the membrane panels.
  pattern?: Pattern
}
// Ragged holes from a fixed noise field in screen space.
function holes(amount: number): Pattern {
  return (_t, v, x, y) => {
    const n = Math.sin(x * 0.71 + y * 1.37) + Math.sin(x * 0.33 - y * 0.91 + 1.3) + Math.sin(x * 1.9 + y * 0.2)
    return n > 2.6 - amount * 1.6 || (v > 0.82 && n > 1.2 - amount) ? 0 : null
  }
}
// A bat's wing: arm bones to the wrist, long fingers fanning from it and a
// scalloped membrane between them that catches the light by its own normal.
// Folding swings the fingers shut along the forearm.
// Membranes are seen from a little higher than the body, so a spread wing
// stays broad on screen through most of the stroke.
const BE = 0.48
const bproject = (p: V3): [number, number] => [p[0], p[1] * Math.cos(BE) + p[2] * Math.sin(BE)]
const BVIEW: V3 = [0, -Math.sin(BE), Math.cos(BE)]
export function batWing(r: Raster, shoulder: V3, pose: WingPose, look: BatLook, far: boolean, lift = 0) {
  const project = bproject
  const { fold, sweep } = pose
  const fan = pose.fan ?? 1
  const [l1, l2] = look.arm
  // The forearm reaches forward and high, so the fingers can fan back.
  const a1 = 0.3 + sweep * 0.8 + fold * 0.85,
    a2 = -0.6 + sweep * 0.5 - fold * 1.2
  const L1 = pose.lift,
    L2 = pose.lift + (pose.hand - pose.lift) * 0.5,
    L3 = pose.hand
  const S = shoulder
  const E = add(S, lifted(flat(a1), L1, far), l1)
  const W = add(E, lifted(flat(a2), L2, far), l2)
  // Fingers fan from forward of straight out to back along the body.
  const n = look.fingers.length
  const tips: V3[] = []
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : i / (n - 1)
    const a = (0.2 + u * 1.75) * fan * (1 - fold * 0.6) + sweep * 0.4 + fold * 1.7
    const L = L2 + (L3 - L2) * (1 - u * 0.6)
    tips.push(add(W, lifted(flat(a), L, far), look.fingers[i] * (1 - fold * 0.3)))
  }
  // Where the trailing membrane meets the flank.
  const body = add(S, [-(look.root ?? 16), 3, far ? -1 : 1])
  const group = far ? 23 : 22
  const opts = (light: number) => ({ group, shine: light, outline: 'outer' as const, pattern: look.pattern ?? (look.tatter ? holes(look.tatter) : undefined) })
  const shade = (a: V3, b: V3, c: V3) => {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      w: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const nn: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    const len = Math.hypot(nn[0], nn[1], nn[2]) || 1
    let m: V3 = [nn[0] / len, nn[1] / len, nn[2] / len]
    const front = dot(m, BVIEW) > 0
    if (!front) m = [-m[0], -m[1], -m[2]]
    return 0.1 + dot(m, LIGHT) * 0.62 + lift + (front ? 0 : -0.1)
  }
  // A scallop pulled in towards the wrist between two tips.
  const scallop = (a: V3, b: V3, depth = 0.26): V3 => {
    const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    return [m[0] + (W[0] - m[0]) * depth, m[1] + (W[1] - m[1]) * depth, m[2] + (W[2] - m[2]) * depth]
  }
  const poly = (pts: V3[]) => {
    const out: number[] = []
    for (const p of pts) out.push(...project(p))
    return out
  }
  // Leading membrane between shoulder, elbow and wrist.
  r.shape(poly([S, E, W, scallop(W, S, 0.1)]), look.membrane, opts(shade(S, E, W) + 0.05))
  for (let i = 0; i + 1 < n; i++) r.shape(poly([W, tips[i], scallop(tips[i], tips[i + 1]), tips[i + 1]]), look.membrane, opts(shade(W, tips[i], tips[i + 1])))
  // The broad inner panel from the last finger back to the flank.
  const last = tips[n - 1]
  r.shape(poly([W, last, scallop(last, body, 0.3), body, E]), look.membrane, opts(shade(W, last, body) - 0.04))
  // Bones over the membrane: arm, a thumb claw at the wrist, then fingers.
  const [sx, sy] = project(S),
    [ex, ey] = project(E),
    [wx, wy] = project(W)
  r.tube([sx, sy, 3.2, ex, ey, 2.6, wx, wy, 1.9], look.bone, { group, light: lift })
  for (let i = 0; i < n; i++) {
    const [tx, ty] = project(tips[i])
    r.tube([wx, wy, 1.4 - i * 0.15, tx, ty, 0.5], look.bone, { outline: 'none', light: lift - 0.05 })
  }
  const thumb = add(W, lifted(flat(-0.9 + fold * 0.6), L2, far), 4)
  const [hx, hy] = project(thumb)
  r.tube([wx, wy, 1.3, hx, hy, 0.5], look.claw, { outline: 'outer' })
  return { W: [wx, wy], E: [ex, ey] }
}
const smooth = (x: number) => x * x * (3 - 2 * x)
// One wingbeat: a fast spread downstroke, then a folded upstroke, the hand
// lagging the arm so the tip whips through.
export function flap(u: number, span = 1): WingPose {
  const t = ((u % 1) + 1) % 1
  const top = 1.22 * span,
    bottom = -0.5 * span
  const down = 0.6
  const at = (x: number) => {
    const c = ((x % 1) + 1) % 1
    return c < down ? top + (bottom - top) * smooth(c / down) : bottom + (top - bottom) * smooth((c - down) / (1 - down))
  }
  const fold = t < down ? 0.02 : Math.sin(Math.PI * ((t - down) / (1 - down))) * 0.68
  const lift = at(t)
  const droop = 0.12 + (t < down ? 0 : Math.sin(Math.PI * ((t - down) / (1 - down))) * 0.35)
  return { lift, hand: at(t - 0.09), fold, droop, sweep: 0.3 + fold * 0.15 + Math.max(0, lift) * 0.15 }
}
