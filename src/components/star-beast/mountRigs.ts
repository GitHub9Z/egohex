import type { Ride } from '@/lib/jetMounts'
import { Palette, Raster, mix, brighten, deepen, alpha, shift, desaturate, wrap, TAU, leaf, type Material, type Pattern, type Tone, type PartOptions } from './mountKit'

// 'run' on the ground, 'fly' in the air, 'act' while the action is held:
// gliding wings, hovering vents or fire breath, depending on the species.
export type Mode = 'fly' | 'run' | 'act'

export type Kit = ReturnType<typeof kit>
export function kit(p: Palette, ride: Ride) {
  const [dark, base, light, glow] = ride.paint as readonly string[]
  // Body materials are natural hides; the ride's bright colours live on in
  // the eyes, markings, energy and other accents.
  // A glow-coloured rim light along the lower edges: lit by its own magic.
  const skin = p.hide(dark, base, light, desaturate(glow, 0.15))
  const far = p.hide(deepen(dark, 0.35), deepen(mix(dark, base, 0.5), 0.3), deepen(base, 0.35))
  const cream = desaturate(mix(base, '#d8ccb4', 0.5), 0.45)
  const belly = p.hide(deepen(dark, 0.2), mix(dark, cream, 0.55), cream, undefined, 0.14)
  const accent = p.ramp(deepen(glow, 0.42), glow, brighten(glow, 0.6))
  const cloth = p.ramp(deepen(mix(dark, glow, 0.5), 0.45), deepen(mix(dark, glow, 0.65), 0.1), mix(glow, light, 0.2))
  // Countershading: a deeper back above the flanks, as on real animals.
  const back = p.hide(deepen(dark, 0.5), deepen(dark, 0.12), mix(dark, base, 0.45), desaturate(mix(glow, light, 0.4), 0.3))
  const horn = p.material(['#1e1418', '#3e2e2c', '#64503f', '#8e7a5e', '#b9a47e', '#ddd0aa'])
  const claw = p.material(['#1a1024', '#2f2236', '#4d3d50', '#7c6a76', '#b7a6a6', '#e9ddd2'])
  const gold = p.material(['#4a1e0c', '#8a4511', '#c8761b', '#f4b23a', '#ffdc6e', '#fff3b8', '#ffffff'])
  const steel = p.material(['#1a1838', '#3a3d6a', '#6a74a8', '#a3b2dd', '#d9e4fb', '#ffffff', '#ffffff'])
  const leather = p.material(['#261019', '#4c2117', '#7a3a22', '#a85a32', '#d58a4f', '#f7c487'])
  return {
    p,
    paint: { dark, base, light, glow },
    skin,
    back,
    far,
    belly,
    accent,
    cloth,
    horn,
    claw,
    gold,
    steel,
    leather,
    ink: p.tone(desaturate(deepen(dark, 0.72), 0.2)),
    white: p.tone('#fffdf2'),
    eye: p.tone(glow),
    eyeHi: p.tone(brighten(glow, 0.65)),
    glow: p.tone(glow),
    glowHi: p.tone(brighten(glow, 0.55)),
    light: p.tone(light),
    mouth: p.tone(deepen(mix(dark, '#7a1830', 0.5), 0.35)),
    tongue: p.tone('#ff7d93'),
    // Translucent washes for auras and trails.
    haze: [0.18, 0.32, 0.5].map((a) => p.tone(alpha(glow, a))),
    mist: [0.16, 0.3, 0.46].map((a) => p.tone(alpha(light, a))),
    custom: new Map<string, Material>(),
  }
}
// Extra ramps a species or skin needs, cached on the kit.
export function ramp(k: Kit, key: string, dark: string, base: string, light: string, rim?: string) {
  let m = k.custom.get(key)
  if (!m) {
    m = k.p.ramp(dark, base, light, rim)
    k.custom.set(key, m)
  }
  return m
}
export function material(k: Kit, key: string, colors: string[], rim?: string) {
  let m = k.custom.get(key)
  if (!m) {
    m = k.p.material(colors, rim)
    k.custom.set(key, m)
  }
  return m
}

// ---------------------------------------------------------------- patterns
// Pale underside along a tube: v runs -1 (top) to 1 (underside).
export function underside(k: Kit, from = 0.38, extra?: Pattern): Pattern {
  return (t, v, x, y) => {
    if (extra) {
      const m = extra(t, v, x, y)
      if (m !== null) return m
    }
    return v > from ? k.belly : null
  }
}
// Overlapping scales in staggered rows: the top edge of each scale catches
// the light and its lower edge drops into shadow. `count` scales along the
// part, `rows` across it. The belly below `from` gets broad scutes instead.
export function scaled(k: Kit, m: Material, count: number, rows: number, belly?: Material, from = 0.45, back?: Material): Pattern {
  const lit = k.p.step(m, 1),
    dim = k.p.step(m, -1)
  const bl = belly ? k.p.step(belly, -1) : undefined
  const bk = back ? k.p.step(back, 1) : undefined
  const bkd = back ? k.p.step(back, -1) : undefined
  return (t, v) => {
    if (belly && v > from) return wrap(t * count * 0.45) < 0.22 ? bl! : belly
    const row = (v + 1) * 0.5 * rows
    const ri = Math.floor(row)
    const c = wrap(t * count + (ri & 1) * 0.5)
    const rv = row - ri
    const onBack = back && v < -0.4
    // A scale is an arc: lighter crown, darker rim.
    if (rv < 0.28 && c > 0.15 && c < 0.85) return onBack ? bk! : lit
    if (rv > 0.78 || c < 0.08) return onBack ? bkd! : dim
    return onBack ? back! : null
  }
}
// Dark back, own-colour flanks and a pale belly.
export function countershade(k: Kit, top = -0.45, bottom = 0.4, from = 0, to = 1): Pattern {
  return (t, v) => (v > bottom ? k.belly : v < top && t >= from && t <= to ? k.back : null)
}
// Transverse belly scutes: the underside in bands.
export function scutes(k: Kit, count: number, from = 0.42): Pattern {
  const seam = k.p.step(k.belly, -1)
  return (t, v) => (v > from ? (wrap(t * count) < 0.2 ? seam : k.belly) : null)
}
// Chevron stripes across the back.
export function chevrons(m: Material, count: number, width: number, below = 0.35, lean = 0.3): Pattern {
  return (t, v) => (v < below && wrap(t * count + Math.abs(v) * lean) < width ? m : null)
}
// Spots that keep their place on the surface while the body moves.
export function spots(m: Material, count: number, size: number, below = 0.3, seed = 0): Pattern {
  return (t, v) => {
    if (v > below) return null
    const cell = t * count
    const i = Math.floor(cell)
    const cy = -0.55 + 0.5 * wrap(Math.sin((i + seed) * 12.9898) * 43758.5)
    const dx = (cell - i - 0.5) * 2,
      dy = (v - cy) * 2.4
    return dx * dx + dy * dy < size * size ? m : null
  }
}
export function both(...patterns: (Pattern | undefined)[]): Pattern {
  const list = patterns.filter((p): p is Pattern => !!p)
  if (list.length === 1) return list[0]
  if (list.length === 2) {
    const [a, b] = list
    return (t, v, x, y) => {
      const m = a(t, v, x, y)
      return m !== null ? m : b(t, v, x, y)
    }
  }
  return (t, v, x, y) => {
    for (let i = 0; i < list.length; i++) {
      const m = list[i](t, v, x, y)
      if (m !== null) return m
    }
    return null
  }
}

// ---------------------------------------------------------------- shared parts
// A riding saddle: a padded seat with a front horn, girth strap and stirrup.
// The seat is fixed at the origin; species move it only through their lift.
export function saddle(k: Kit, r: Raster, x = 0, y = -8, tilt = 0, strap = 9, cloth: Material = k.cloth) {
  const s = tilt * 4
  // Blanket draped over the back, with a bright hem.
  r.shape([x - 11, y - 1, x + 9, y - 1 + s, x + 8, y + 5 + s, x + 5, y + 7 + s, x - 8, y + 7, x - 11, y + 4], cloth, {}, -0.2, -0.7)
  r.line(x - 8, y + 6, x + 5, y + 6 + s, k.glowHi)
  // Girth strap round the barrel and a dangling stirrup.
  r.tube([x - 1, y + 6, 1.1, x - 2, y + 6 + strap, 1.1], k.leather, { outline: 'outer' })
  r.dot(x - 2, y + 6 + strap * 0.5, k.p.tone('#ffd98a'), 1)
  // Seat between a raised cantle and pommel.
  r.tube([x - 9, y - 1.8, 2.2, x - 4, y - 0.8, 2.2, x + 3, y - 0.8 + s * 0.6, 2.2, x + 7, y - 1.8 + s, 2], k.leather, { group: 9 })
  r.ellipse(x - 9.4, y - 2.8, 2.2, 2.4, -0.4, k.leather, { group: 9 })
  r.ellipse(x + 7.6, y - 3 + s, 1.9, 2.3, 0.4, k.leather, { group: 9 })
  r.line(x - 6, y - 2.2, x + 4, y - 2.2 + s * 0.6, k.p.tone('#f2b47a'))
}

export function eye(k: Kit, r: Raster, x: number, y: number, size: number, closed = false, look = 0.35) {
  if (closed) {
    r.line(x - size, y + 0.5, x + size * 0.8, y + 0.5, k.ink)
    return
  }
  const iris = { tones: [k.ink, k.ink, k.eye, k.eye, k.eye, k.eyeHi], rim: 0 }
  r.ellipse(x, y, size + 0.9, size * 0.82 + 0.7, -0.12, { tones: [k.ink, k.ink, k.ink, k.ink, k.ink, k.ink], rim: 0 }, { outline: 'none' })
  r.ellipse(x + 0.2, y, size, size * 0.8, -0.12, iris, { outline: 'none' })
  // Slit pupil and two catchlights.
  const px = x + size * look
  r.line(px, y - size * 0.55, px, y + size * 0.55, k.ink)
  if (size >= 2.4) r.line(px + 1, y - size * 0.3, px + 1, y + size * 0.3, k.ink)
  r.dot(x - size * 0.35, y - size * 0.4, k.white, size >= 3 ? 2 : 1)
  r.dot(x + size * 0.55, y + size * 0.4, k.eyeHi, 1)
}

// Deterministic, seamlessly looping particles over the 36 frame cycle.
export function motes(
  r: Raster,
  frame: number,
  count: number,
  path: (u: number, i: number) => [number, number] | null,
  draw: (x: number, y: number, u: number, i: number) => void,
  cycles = 1,
) {
  for (let i = 0; i < count; i++) {
    const u = wrap((frame / 36) * cycles + i / count + Math.sin(i * 7.31) * 0.11)
    const at = path(u, i)
    if (at) draw(at[0], at[1], u, i)
  }
}

// A flame tongue that flickers over the cycle: hot core inside a glowing rim.
export function flame(
  k: Kit,
  r: Raster,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  frame: number,
  seed: number,
  hot: Material,
  core?: Material,
) {
  const f = (frame / 36) * TAU
  const flick = 1 + 0.16 * Math.sin(f * 3 + seed * 2.1) + 0.08 * Math.sin(f * 5 + seed)
  const sway = 0.35 * Math.sin(f * 2 + seed * 1.7)
  r.shape(leaf(x, y, angle, length * flick, width, sway * 0.4, 7), hot, { outline: 'outer', flat: true }, -0.4, -0.6)
  if (core)
    r.shape(leaf(x, y, angle, length * flick * 0.6, width * 0.5, sway * 0.3, 5), core, { outline: 'none', flat: true }, -0.6, -0.8)
}

// Rays of light that turn slowly round a centre, drawn as translucent washes.
export function halo(k: Kit, r: Raster, cx: number, cy: number, radius: number, frame: number, rays = 12, spin = 1, tones: Tone[] = k.haze) {
  const a0 = (frame / 36) * (TAU / rays) * spin
  for (let i = 0; i < rays; i++) {
    const a = a0 + (i * TAU) / rays
    const long = i % 2 ? 0.7 : 1
    for (let d = radius * 0.62; d < radius * (0.9 + 0.3 * long); d += 1) {
      const fade = (d - radius * 0.62) / (radius * 0.6)
      r.wash(cx + Math.cos(a) * d, cy + Math.sin(a) * d, tones[fade < 0.3 ? 2 : fade < 0.65 ? 1 : 0])
    }
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * TAU) / 48
    r.wash(cx + Math.cos(a) * radius * 0.58, cy + Math.sin(a) * radius * 0.58, tones[i % 2 ? 2 : 1])
  }
}
// Translucent washes of one colour at three strengths.
export function washes(k: Kit, color: string, strength = 1): Tone[] {
  return [0.28, 0.5, 0.78].map((a) => k.p.tone(alpha(color, Math.min(1, a * strength))))
}

// Small swept spikes along the top of a tube, drawn before it.
export function dorsal(r: Raster, pts: number[], m: Material, from: number, to: number, size: number) {
  for (let i = from; i < Math.min(to, pts.length / 3 - 1); i++) {
    const a = i * 3,
      b = a + 3
    const dx = pts[b] - pts[a],
      dy = pts[b + 1] - pts[a + 1]
    const len = Math.hypot(dx, dy) || 1
    // Up-normal of a leftward chain, leaning back along it.
    const nx = dy / len,
      ny = -dx / len
    const up = ny < 0 ? 1 : -1
    const rr = pts[a + 2]
    const bx = pts[a] + nx * up * rr * 0.6,
      by = pts[a + 1] + ny * up * rr * 0.6
    const h = size * (1 - (i - from) / (to - from + 1)) + 1.5
    const ang = Math.atan2(ny * up, nx * up) + (dx < 0 ? -0.6 : 0.6)
    r.shape(leaf(bx, by, ang, h + rr * 0.4, 3.4, 0, 4), m, {}, -0.3, -0.8)
  }
}
// Swept quills: each lags the head a little more, like hair in the wind.
export function quills(r: Raster, x: number, y: number, frame: number, m: Material[], count: number, length: number) {
  const f = (frame / 36) * TAU
  for (let i = count - 1; i >= 0; i--) {
    const a = Math.PI + 0.55 - i * 0.26 + Math.sin(f * 2 - i * 0.9) * 0.05
    const bx = x - 3 - i * 2.4,
      by = y - 7 + i * 3
    r.shape(leaf(bx, by, a, length - i * 3, 5.6 - i * 0.6, -0.06, 6), m[i % m.length], {}, -0.3, -0.8)
  }
}
// Zig-zag lightning blade along an angle.
export function bolt(x: number, y: number, angle: number, length: number, width: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const pts = [
    [-1, -width * 0.3],
    [length * 0.5, -width * 0.62],
    [length * 0.42, -width * 0.1],
    [length, -width * 0.32],
    [length * 0.5, width * 0.42],
    [length * 0.58, width * 0.05],
    [-1, width * 0.32],
  ]
  const out: number[] = []
  for (const [u, v] of pts) out.push(x + u * c - v * s, y + u * s + v * c)
  return out
}

// ---------------------------------------------------------------- skin decorations
// A four-point star.
export function sparkle(r: Raster, x: number, y: number, arm: number, tone: Tone, core: Tone) {
  for (let i = 1; i <= arm; i++) {
    r.dot(x - i, y, tone, 1)
    r.dot(x + i, y, tone, 1)
    r.dot(x, y - i, tone, 1)
    r.dot(x, y + i, tone, 1)
  }
  r.dot(x, y, core, 1)
}
// A petal or leaf blade at an angle.
export function petal(r: Raster, x: number, y: number, angle: number, size: number, m: Material, outline: 'full' | 'outer' | 'none' = 'outer') {
  r.shape(leaf(x - Math.cos(angle) * size * 0.5, y - Math.sin(angle) * size * 0.5, angle, size, size * 0.62, 0.15, 4), m, { outline }, -0.3, -0.8)
}
// A band of even width along a polyline [x, y, ...], tapering at both ends.
export function ribbon(r: Raster, pts: number[], width: number, m: Material, options: PartOptions = {}) {
  const left: number[] = [],
    right: number[] = []
  const n = pts.length / 2
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1),
      b = Math.min(n - 1, i + 1)
    const dx = pts[b * 2] - pts[a * 2],
      dy = pts[b * 2 + 1] - pts[a * 2 + 1]
    const l = Math.hypot(dx, dy) || 1
    const taper = Math.sin(Math.PI * Math.min(1, (i + 0.5) / n + 0.08)) * 0.75 + 0.25
    const hw = (width / 2) * taper
    left.push(pts[i * 2] - (dy / l) * hw, pts[i * 2 + 1] + (dx / l) * hw)
    right.push(pts[i * 2] + (dy / l) * hw, pts[i * 2 + 1] - (dx / l) * hw)
  }
  const poly = left.slice()
  for (let i = n - 1; i >= 0; i--) poly.push(right[i * 2], right[i * 2 + 1])
  r.shape(poly, m, options, -0.3, -0.8)
}
// A vine winding round a tube [x, y, r, ...]: the front half of each turn
// is drawn as a line, with a leaf at every crest.
export function vine(r: Raster, pts: number[], turns: number, stem: Tone, m: Material, phase = 0) {
  const n = pts.length / 3
  const steps = Math.round(turns * 14)
  for (let s = 0; s <= steps; s++) {
    const u = (s / steps) * (n - 1)
    const i = Math.min(n - 2, Math.floor(u)),
      f = u - i
    const x = pts[i * 3] + (pts[i * 3 + 3] - pts[i * 3]) * f,
      y = pts[i * 3 + 1] + (pts[i * 3 + 4] - pts[i * 3 + 1]) * f,
      rad = pts[i * 3 + 2] + (pts[i * 3 + 5] - pts[i * 3 + 2]) * f
    const a = (s / steps) * turns * TAU + phase
    // Only the half of the helix facing the viewer.
    if (Math.cos(a) < -0.1) continue
    r.dot(x, y + Math.sin(a) * rad * 0.92, stem, 1)
    if (s % 7 === 3) petal(r, x - 1.5, y + Math.sin(a) * rad - 1, -2.2, 4, m)
  }
}
// Overlapping armour plates along a tube [x, y, r, ...]: domed bands over its top.
export function plating(r: Raster, pts: number[], from: number, to: number, m: Material, size = 0.62, group = 70) {
  const n = pts.length / 3
  for (let i = Math.max(0, from); i < Math.min(n, to); i++) {
    const x = pts[i * 3],
      y = pts[i * 3 + 1],
      rad = pts[i * 3 + 2]
    r.ellipse(x, y - rad * 0.42, rad * size + 1.2, rad * 0.5, 0, m, { group, gloss: true })
  }
}
// A faceted mass: a jittered ring of vertices fanned into triangles round a
// centre, each facet shaded flat by the way it faces. Seams between facets
// can glow. Reads as cut stone or crystal rather than smooth flesh.
export function facets(
  r: Raster,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  m: Material,
  seed: number,
  options: { sides?: number; angle?: number; seam?: Tone; seams?: number; light?: number; group?: number; core?: number; glass?: boolean } = {},
) {
  const n = options.sides ?? 9
  const rot = options.angle ?? 0
  const pts: number[] = []
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU
    const j = 0.82 + 0.28 * wrap(Math.sin((i + 1) * 12.9898 + seed * 78.233) * 43758.5)
    pts.push(cx + Math.cos(a) * rx * j, cy + Math.sin(a) * ry * j)
  }
  // An off-centre apex, up and to the left towards the light, gives a domed cut.
  const core = options.core ?? 0.28
  const ax = cx - rx * core * 0.6,
    ay = cy - ry * core
  // Each facet's light step from the direction it faces.
  const steps: Material[] = []
  const lift = options.light ?? 0
  for (let i = 0; i < n; i++) {
    const b = (i + 1) % n
    const mx = (pts[i * 2] + pts[b * 2]) / 2 - ax,
      my = (pts[i * 2 + 1] + pts[b * 2 + 1]) / 2 - ay
    const len = Math.hypot(mx, my) || 1
    const shine = (-(mx / len) * 0.35 - (my / len) * 0.8) * 0.62 + lift
    steps.push(r.palette!.step(m, shine > 0.3 ? 1 : shine < -0.28 ? -1 : 0))
  }
  const pattern: Pattern = (t) => steps[(t * n) | 0]
  r.fan(ax, ay, pts, m, { group: options.group ?? 60, outline: 'outer', glass: options.glass, pattern })
  if (options.seam)
    for (let i = 0; i < n; i += Math.max(1, Math.round(n / (options.seams ?? 3)))) r.line(ax, ay, pts[i * 2], pts[i * 2 + 1], options.seam)
  return pts
}
export { leaf, TAU }

export type Rig = {
  // Paint one pose into the raster around the saddle origin.
  draw(k: Kit, r: Raster, frame: number, mode: Mode, style: number): void
  // Vertical saddle displacement in this pose, so the rider stays seated.
  lift(frame: number, mode: Mode): number
}
export { mix, brighten, deepen, alpha, shift, type Tone }
