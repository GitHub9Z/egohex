// 岩甲龙: a heavy quadruped under a domed shell of rock plates. Crystal seams
// glow between the plates, the tail ends in a spiked club, and crystal vents
// under the belly let it hover.
import { Raster, ease, wrap, TAU, leaf, chain, type Material, type Pattern } from './mountKit'
import {
  type Kit,
  type Mode,
  type Rig,
  saddle,
  countershade,
  both,
  ramp,
  material,
  deepen,
  brighten,
  mix,
  halo,
  washes,
  motes,
  sparkle,
  petal,
  ribbon,
  facets,
} from './mountRigs'
import { wing, type WingLook } from './mountWing'
import { dragonHead, limb, spines, type HeadSpec } from './mountDragon'

type Body = { bob: number; pitch: number; ph: number; mode: Mode }
function body(frame: number, mode: Mode): Body {
  const ph = frame / 36
  if (mode === 'run')
    // A heavy bound: the body dips as each pair of feet lands and rocks
    // nose-up while the hind legs push.
    return {
      ph,
      mode,
      bob: 1.8 * Math.cos(TAU * 2 * (ph - 0.2)) + 0.4,
      pitch: 0.045 * Math.sin(TAU * (ph - 0.1)),
    }
  if (mode === 'act') return { ph, mode, bob: 1.1 * Math.sin(TAU * ph * 2), pitch: 0.02 * Math.sin(TAU * ph) }
  return { ph, mode, bob: 0.8 * Math.sin(TAU * ph), pitch: -0.03 + 0.025 * Math.sin(TAU * ph + 0.8) }
}

export type Look = {
  shell: Pattern
  skin: Pattern
  // Shell crystals, the club, brow and nose horn may change per skin.
  crystals(r: Raster, frame: number, T: (x: number, y: number) => [number, number]): void
  club(r: Raster, x: number, y: number, angle: number, frame: number): void
  horn(r: Raster, x: number, y: number, frame: number): void
  back?(r: Raster, frame: number, T: (x: number, y: number) => [number, number]): void
  front?(r: Raster, frame: number, T: (x: number, y: number) => [number, number]): void
  // Drawn on the shell after the crystals.
  shellTop?(r: Raster, frame: number, T: (x: number, y: number) => [number, number]): void
  // Pattern over the dorsal armour plates.
  rim?: Pattern
  vent: Material
  head?: HeadSpec
  // Cut stone of the body masses and the glow in their seams.
  stone?: Material
  seam?: number
}

// Plate seeds in shell space: a crown of large plates over a smaller ring.
const SEEDS = [
  [-0.12, -0.62],
  [0.42, -0.5],
  [-0.62, -0.42],
  [0.84, -0.05],
  [-0.92, 0.12],
  [0.15, 0.05],
  [-0.4, 0.15],
  [0.55, 0.5],
  [-0.1, 0.62],
  [-0.7, 0.62],
]
// Voronoi rock plates with glowing seams. Each plate is lit on its upper
// left, so the shell reads as many small domes rather than one smooth egg.
export function plates(rock: Material, lit: Material, dim: Material, seam: Material, deep: Material, width = 0.1): Pattern {
  return (t, sv) => {
    // The ellipse's own coordinates: the pattern rides with the shell.
    const u = t * 2 - 1,
      v = sv
    let d1 = 9,
      d2 = 9,
      best = 0
    for (let i = 0; i < SEEDS.length; i++) {
      const du = u - SEEDS[i][0],
        dv = (v - SEEDS[i][1]) * 0.8
      const d = du * du + dv * dv
      if (d < d1) {
        d2 = d1
        d1 = d
        best = i
      } else if (d < d2) d2 = d
    }
    const gap = Math.sqrt(d2) - Math.sqrt(d1)
    if (gap < width * 0.4) return seam
    if (gap < width) return deep
    const s = SEEDS[best]
    const side = (u - s[0]) * 0.7 + (v - s[1]) * 1.3
    return side < -0.14 ? lit : side > 0.22 ? dim : rock
  }
}

export const mech: Rig = {
  lift: (frame, mode) => body(frame, mode).bob,
  draw(k, r, frame, mode, style) {
    const { bob, pitch, ph } = body(frame, mode)
    const f = ph * TAU
    const P = (x: number, y: number): [number, number] => [x - y * pitch, y + x * pitch + bob]
    const T = (pts: number[]) => {
      const out = pts.slice()
      for (let i = 0; i < pts.length; i += 3) {
        const [x, y] = P(pts[i], pts[i + 1])
        out[i] = x
        out[i + 1] = y
      }
      return out
    }
    const look = looks(k, style)
    const hover = mode === 'act'
    look.back?.(r, frame, P)
    // ---- legs: a heavy, deliberate gait on thick clawed limbs.
    function leg(hipX: number, phase: number, near: boolean, front: boolean) {
      const m = near ? k.skin : k.far
      const [hx, hy] = P(hipX + (near ? 0 : 3), 8)
      let fx: number, fy: number
      const c = wrap(ph + phase)
      if (mode === 'run') {
        const stance = 0.36
        if (c < stance) {
          const s = c / stance
          fx = hipX + 9 - s * 18
          fy = 22
        } else {
          const s = (c - stance) / (1 - stance)
          fx = hipX - 9 + ease(s) * 18
          fy = 22 - Math.sin(Math.PI * s) * 6
        }
      } else if (hover) {
        // Hanging under the vents, swaying a little.
        fx = hipX + (front ? 2 : -3) + Math.sin(f * 2 + phase * TAU) * 1.2
        fy = 22 + Math.cos(f * 2 + phase * TAU) * 0.8
      } else {
        // Braced for the landing: forelegs reaching, hind legs trailing.
        fx = hipX + (front ? 6 : -7) + Math.sin(f + phase * TAU) * 1.5
        fy = 19 + Math.cos(f + phase * TAU) * 1
      }
      limb(k, r, hx, hy, fx, fy, front, m, near, 1.35)
      facets(r, hx, hy + 1, front ? 7 : 8.5, front ? 6.5 : 7.5, near ? (look.stone ?? rockOf(k)) : k.p.step(look.stone ?? rockOf(k), -1), front ? 7 : 8, { sides: 7, group: near ? 62 : 63, light: near ? 0 : -0.15 })
    }
    leg(-22, 0.04, false, false)
    leg(14, 0.5, false, true)
    // ---- a thick tail with its club
    const angles: number[] = [],
      lengths = [7, 6.6, 6.2, 5.8, 5.4, 5]
    for (let i = 0; i < 6; i++) {
      const u = i / 5
      const wave = mode === 'run' ? Math.sin(f * 2 - u * 1.8) * 0.08 : Math.sin(f - u * 2) * 0.1
      angles.push(Math.PI - 0.1 + u * 0.26 + wave * (0.3 + u) - pitch)
    }
    const [tx, ty] = P(-30, 4)
    const tail = chain(tx, ty, angles, lengths, [9, 7.8, 6.8, 5.8, 5, 4.4, 3.9])
    spines(r, tail, 0, 6, 5, k.horn, 0.8)
    r.tube(tail, k.p.step(look.stone ?? rockOf(k), -1), { group: 64 })
    for (let i = 0; i < 6; i++) facets(r, tail[i * 3], tail[i * 3 + 1], tail[i * 3 + 2] * 1.05, tail[i * 3 + 2] * 0.95, look.stone ?? rockOf(k), 10 + i, { sides: 6, group: 64 })
    look.club(r, tail[tail.length - 3], tail[tail.length - 2], angles[5], frame)
    // ---- a massive body of cut stone: boulder masses with glowing seams
    const stone = look.stone ?? rockOf(k)
    const seam = look.seam ?? k.glow
    const [hx0, hy0] = P(-28, 3),
      [bx0, by0] = P(-6, 0),
      [cx0, cy0] = P(16, 2)
    r.tube(T([-32, 6, 9, -6, 8, 11, 18, 6, 9]), k.p.step(stone, -1), { group: 61 })
    facets(r, hx0, hy0, 13, 11.5, stone, 1, { sides: 9, seam, seams: 2, group: 61 })
    facets(r, cx0, cy0, 13.5, 12.5, stone, 2, { sides: 9, seam, seams: 2, group: 61 })
    facets(r, bx0, by0, 24, 15, stone, 3, { sides: 12, seam, seams: 4, group: 61, angle: 0.2 })
    const plateM = look.rim ? k.skin : k.p.step(stone, 1)
    for (let i = 0; i < 6; i++) {
      const [bx, by] = P(-30 + i * 9, -9 - Math.sin((i / 5) * Math.PI) * 5)
      const h = 8 + Math.sin((i / 5) * Math.PI) * 6
      r.shape(leaf(bx, by + 2, -1.75 - i * 0.04, h, 8, -0.25, 4), plateM, { group: 6, pattern: look.rim }, -0.4, -0.8)
    }
    look.crystals(r, frame, (x, y) => P(x, y - 3))
    leg(-19, 0.12, true, false)
    leg(17, 0.6, true, true)
    if (hover) jets(k, r, frame, P, look.vent)
    look.shellTop?.(r, frame, P)
    // ---- neck and a heavy ram-horned head
    const nod = mode === 'run' ? Math.sin(f * 2 - 1.2) * 1.2 : Math.sin(f + 0.5) * 0.8
    const [nx, ny] = P(17, -2)
    const hx = nx + 15,
      hy = ny - 10 + nod - bob * 0.3
    const neck = [nx - 2, ny, 10, nx + 7, ny - 5 + nod * 0.5, 8.4, hx - 4, hy + 2, 7.4]
    spines(r, neck, 0, 2, 5, k.horn, 0.9)
    r.tube(neck, look.stone ?? rockOf(k), { group: 1 })
    dragonHead(k, r, hx, hy, frame, { scale: 1.45, tilt: 0.14, horns: 'ram', form: 'beak', snout: 0.85, flesh: look.stone ?? rockOf(k), ...look.head })
    // A heavy stone brow slab over the eye.
    facets(r, hx + 1, hy - 5, 7, 3.6, look.stone ?? rockOf(k), 21, { sides: 6, group: 65 })
    look.horn(r, hx + 2, hy + 1, frame)
    saddle(k, r, 0, -12 + bob, pitch * 2, 12, k.back)
    look.front?.(r, frame, P)
  },
}

// A hexagonal crystal standing out of the rock: lit face, shaded face, glint.
export function crystal(k: Kit, r: Raster, x: number, y: number, angle: number, length: number, width: number, m: Material) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const px = -s * width,
    py = c * width
  const tipX = x + c * length,
    tipY = y + s * length
  const midX = x + c * length * 0.72,
    midY = y + s * length * 0.72
  r.shape([x - px, y - py, midX - px, midY - py, tipX, tipY, midX, midY, x, y], m, { group: 7 }, -0.7, -0.8)
  r.shape([x, y, midX, midY, tipX, tipY, midX + px, midY + py, x + px, y + py], m, { group: 7 }, 0.6, 0.3)
  r.line(x - px * 0.45 + c, y - py * 0.45 + s, midX - px * 0.45, midY - py * 0.45, k.glowHi)
}

function jets(k: Kit, r: Raster, frame: number, P: (x: number, y: number) => [number, number], vent: Material) {
  const f = (frame / 36) * TAU
  const hot = material(k, 'jet', [k.p.colors[vent.tones[0]], k.p.colors[vent.tones[2]], k.p.colors[vent.tones[3]], k.p.colors[vent.tones[4]], k.p.colors[vent.tones[5]], '#ffffff'])
  for (const vx of [-22, -6, 10]) {
    const [x, y] = P(vx, 14)
    const len = 13 + 3 * Math.sin(f * 4 + vx) + 2 * Math.sin(f * 6 + vx * 0.3)
    r.shape(leaf(x, y, Math.PI / 2 + 0.12, len, 7, 0.05 * Math.sin(f * 2 + vx), 6), k.accent, { outline: 'outer', glass: true }, 0, -1)
    r.shape(leaf(x, y + 1, Math.PI / 2 + 0.12, len * 0.6, 3.6, 0, 5), hot, { outline: 'none' }, 0, -1)
  }
}

// Lamellar armour: rows of lacquered scales laced with a bright cord.
function lamellar(plate: Material, lace: Material, rows = 4, cols = 9): Pattern {
  return (t, v) => {
    const row = (v + 1) * 0.5 * rows
    const ri = Math.floor(row),
      rv = row - ri
    if (rv < 0.16) return lace
    const c = wrap(t * cols + (ri & 1) * 0.5)
    if (c < 0.08) return lace
    return rv > 0.72 ? plate : null
  }
}
// A banner on a pole, its fly edge rippling.
function banner(k: Kit, r: Raster, x: number, y: number, frame: number, cloth: Material, pole: Material, seed: number) {
  const f = (frame / 36) * TAU
  r.tube([x, y, 0.9, x - 1, y - 22, 0.8], pole, { outline: 'outer' })
  const pts: number[] = [x - 1, y - 21]
  for (let i = 0; i <= 6; i++) {
    const u = i / 6
    pts.push(x - 1 - u * 13, y - 21 + Math.sin(f * 2 - u * 3 + seed) * 2 * u)
  }
  for (let i = 6; i >= 0; i--) {
    const u = i / 6
    pts.push(x - 1 - u * 12, y - 9 + Math.sin(f * 2 - u * 3 + seed + 0.6) * 2 * u)
  }
  r.shape(pts, cloth, {}, -0.3, -0.8)
  r.ellipse(x - 1, y - 23, 1.4, 1.4, 0, k.gold, { outline: 'outer' })
}
function tree(r: Raster, x: number, y: number, size: number, frame: number, trunk: Material, canopy: Material, seed: number) {
  const sway = Math.sin((frame / 36) * TAU + seed) * 0.6
  r.tube([x, y, 1.4 * size, x + sway * 0.5, y - 7 * size, 1 * size], trunk, {})
  const cx = x + sway,
    cy = y - 9 * size
  r.ellipse(cx - 3 * size, cy + 1, 3.4 * size, 3 * size, 0, canopy, { group: 80 + seed })
  r.ellipse(cx + 3 * size, cy + 1.2, 3.2 * size, 2.8 * size, 0, canopy, { group: 80 + seed })
  r.ellipse(cx, cy - 2 * size, 3.8 * size, 3.4 * size, 0, canopy, { group: 80 + seed })
}
function coral(r: Raster, x: number, y: number, frame: number, m: Material, seed: number) {
  const sway = Math.sin((frame / 36) * TAU + seed) * 0.08
  const branch = (bx: number, by: number, a: number, len: number, w: number, depth: number) => {
    const ex = bx + Math.cos(a) * len,
      ey = by + Math.sin(a) * len
    r.tube([bx, by, w, ex, ey, w * 0.75], m, { group: 90 })
    if (depth > 0) {
      branch(ex, ey, a - 0.5 + sway, len * 0.7, w * 0.75, depth - 1)
      branch(ex, ey, a + 0.45 + sway, len * 0.65, w * 0.7, depth - 1)
    } else r.ellipse(ex, ey, w * 1.2, w * 1.2, 0, m, { group: 90 })
  }
  branch(x, y, -Math.PI / 2 + sway, 5, 1.7, 2)
}

// Weathered stone in the ride's earth colours.
function rockOf(k: Kit) {
  let m = k.custom.get('stone')
  if (!m) {
    m = k.p.hide(deepen(k.paint.dark, 0.2), mix(k.paint.dark, k.paint.base, 0.55), mix(k.paint.base, '#d8c8a8', 0.4), undefined, 0.26)
    k.custom.set('stone', m)
  }
  return m
}
function looks(k: Kit, style: number): Look {
  const { dark, base, light, glow } = k.paint
  const rock = ramp(k, 'rock', dark, base, light, k.p.colors[k.glow])
  const lit = k.p.step(rock, 1),
    dim = k.p.step(rock, -1)
  const seam = material(k, 'seam', Array(6).fill(k.p.colors[rock.tones[1]]))
  const glass = ramp(k, 'crystal', deepen(glow, 0.6), glow, '#ffffff')
  const plain: Look = {
    shell: plates(rock, lit, dim, k.accent, seam),
    skin: countershade(k, -0.5, 0.45),
    vent: k.accent,
    crystals(r, frame, P) {
      const sway = Math.sin((frame / 36) * TAU) * 0.02
      for (const [x, y, a, l, w] of [
        [-29, -3, -2.35, 12, 3.6],
        [-19, -7, -2.05, 16, 4.2],
        [-11, -8.5, -1.8, 10, 3.4],
        [13, -6, -1.15, 11, 3.4],
      ]) {
        const [cx, cy] = P(x, y)
        crystal(k, r, cx, cy, a + sway, l, w, glass)
      }
    },
    club(r, x, y, angle) {
      for (let i = 0; i < 5; i++) {
        const a = angle - 1.7 + i * 0.85
        r.shape(leaf(x, y, a, 11.5, 4.8, 0, 3), k.horn, {}, -0.4, -0.7)
      }
      r.ellipse(x, y, 7, 6.2, angle, rock, { group: 1, pattern: (t) => (Math.abs(t - 0.5) < 0.06 ? k.accent : null) })
    },
    horn(r, x, y) {
      crystal(k, r, x + 9, y - 3, -1.25, 9, 2.6, glass)
      crystal(k, r, x - 6, y - 7, -2.55, 8, 2.4, glass)
    },
  }
  if (style === 1) {
    // 赤鬼将军: lacquered lamellar armour, war banners, oni horns and a kanabo.
    const lacquer = ramp(k, 'lacquer', deepen(dark, 0.3), dark, base, k.p.colors[k.glow])
    const lace = k.gold
    const cloth = ramp(k, 'banner', deepen(base, 0.3), base, light)
    const iron = material(k, 'iron', ['#120c1c', '#241c30', '#3c3448', '#5c5468', '#8a8296', '#c4bcd0'])
    return {
      ...plain,
      shell: lamellar(k.p.step(lacquer, 1), lace),
      rim: (t) => (wrap(t * 10) < 0.18 ? lace : null),
      crystals(r, frame, P) {
        const [ax, ay] = P(-22, -6),
          [bx, by] = P(-12, -8)
        banner(k, r, ax, ay, frame, cloth, iron, 0)
        banner(k, r, bx, by, frame, cloth, iron, 1.4)
      },
      horn(r, x, y) {
        // Oni horns and a gold crescent crest.
        r.shape(leaf(x - 3, y - 6, -2.1, 12, 4.6, -0.5, 5), k.horn, {}, -0.4, -0.8)
        r.shape(leaf(x + 3, y - 6, -1.6, 11, 4.2, 0.45, 5), k.horn, {}, -0.4, -0.8)
        r.shape(leaf(x + 1, y - 8, -1.2, 10, 3, -0.9, 5), lace, { gloss: true }, -0.4, -0.8)
        r.shape(leaf(x + 1, y - 8, -1.95, 10, 3, 0.9, 5), lace, { gloss: true }, -0.4, -0.8)
      },
      club(r, x, y, angle) {
        // Studded iron kanabo.
        const ex = x + Math.cos(angle) * 12,
          ey = y + Math.sin(angle) * 12
        r.tube([x, y, 3.6, ex, ey, 5.4], iron, { group: 1 })
        for (let i = 0; i < 4; i++) {
          const u = 0.3 + i * 0.22
          const sx = x + (ex - x) * u,
            sy = y + (ey - y) * u
          r.dot(sx, sy - 3 - u * 2, k.white, 1)
          r.dot(sx - 1, sy + 3 + u * 2, k.gold.tones[4], 1)
        }
      },
      vent: ramp(k, 'oniFire', deepen(glow, 0.3), glow, '#fff2b0'),
    }
  }
  if (style === 2) {
    // 白金圣铠: polished platinum plate trimmed in gold, a halo and
    // angel wings folded along the shell.
    const plat = material(k, 'platinum', [deepen(dark, 0.4), dark, mix(dark, base, 0.6), base, brighten(base, 0.45), '#ffffff', '#ffffff'])
    const plume = ramp(k, 'seraphPlume', mix(base, light, 0.4), brighten(light, 0.3), '#ffffff')
    const wingLook: WingLook = { top: plume, under: plume, covert: k.gold, primaries: 6, secondaries: 5, arm: [6, 9, 7], plume: [20, 14, 6], width: 1.2 }
    const rings = washes(k, glow, 1.2)
    return {
      ...plain,
      shell: (t, v) => {
        const band = wrap((v + 1) * 1.6)
        if (band < 0.12) return k.gold
        if (Math.abs(t - 0.5) < 0.025) return k.gold
        return null
      },
      skin: countershade(k, -0.5, 0.45),
      rim: () => k.gold,
      crystals(r, frame, P) {
        const f = (frame / 36) * TAU
        const [sx, sy] = P(-10, -6)
        wing(r, [sx, sy, -3], { lift: 0.75 + Math.sin(f) * 0.12, hand: 0.6 + Math.sin(f - 0.5) * 0.12, fold: 0.35, sweep: 0.55 }, wingLook, true, -0.2)
      },
      shellTop(r, frame, P) {
        const f = (frame / 36) * TAU
        const [sx, sy] = P(-10, -6)
        wing(r, [sx, sy, 4], { lift: 0.7 + Math.sin(f) * 0.12, hand: 0.55 + Math.sin(f - 0.5) * 0.12, fold: 0.35, sweep: 0.55 }, wingLook, false, 0.05)
        // A halo floating over the shell.
        const [hx, hy] = P(-8, -26)
        for (let i = 0; i < 40; i++) {
          const a = (i * TAU) / 40
          r.wash(hx + Math.cos(a) * 11, hy + Math.sin(a) * 3 + Math.sin(f) * 1, rings[i % 3 ? 2 : 1])
        }
      },
      horn(r, x, y) {
        r.shape(leaf(x + 6, y - 5, -1.2, 13, 4, -0.15, 5), k.gold, { gloss: true }, -0.4, -0.8)
        r.tube([x - 6, y - 6, 1.8, x + 4, y - 7.6, 1.6], k.gold, { gloss: true })
        r.dot(x - 1, y - 8.6, k.white, 1)
      },
      club(r, x, y, angle) {
        // A gold sun mace.
        for (let i = 0; i < 8; i++) {
          const a = angle + (i * TAU) / 8
          r.shape(leaf(x, y, a, 10, 3.6, 0, 3), k.gold, { gloss: true }, -0.4, -0.7)
        }
        r.ellipse(x, y, 5.6, 5.6, 0, plat, { group: 1, gloss: true })
      },
      front(r, frame, P) {
        motes(r, frame, 5, (u, i) => {
          const [x, y] = P(-30 + i * 12, -14)
          return [x - u * 12, y - u * 16]
        }, (x, y, u) => sparkle(r, x, y, u < 0.5 ? 2 : 1, k.glow, k.white))
      },
      vent: ramp(k, 'holyJet', deepen(glow, 0.3), glow, '#ffffff'),
    }
  }
  if (style === 3) {
    // 潜渊泰坦: an abyssal titan crusted with barnacles and coral, a
    // glowing lure dangling over its brow and an anchor for a tail.
    const coralM = ramp(k, 'coral', deepen('#ff6f91', 0.3), '#ff8fa8', '#ffd6dd')
    const weed = ramp(k, 'weed', deepen('#2f9e7a', 0.4), '#2f9e7a', '#8af0c8')
    const iron = material(k, 'anchor', ['#0c1220', '#1c2638', '#32405a', '#4c5e7e', '#7a8eae', '#b4c6de'])
    const glowDots: Pattern = (t, v) => {
      const c = wrap(t * 11 + (v > 0 ? 0.5 : 0))
      return Math.abs(v + 0.2) < 0.12 && Math.abs(c - 0.5) < 0.07 ? k.accent : null
    }
    return {
      ...plain,
      shell: both(glowDots, (t, v) => {
        // Barnacles: small pale rings scattered over dark shell.
        const c = wrap(t * 13 + Math.floor((v + 1) * 3) * 0.37),
          rv = wrap((v + 1) * 3)
        return (c - 0.5) ** 2 + (rv - 0.5) ** 2 * 0.6 < 0.025 ? k.belly : rv < 0.5 ? null : k.p.step(k.skin, -1)
      }),
      crystals(r, frame, P) {
        for (const [x, y, seed] of [
          [-28, -3, 0],
          [-15, -8, 2],
          [10, -6, 4],
        ]) {
          const [cx, cy] = P(x, y)
          coral(r, cx, cy, frame, coralM, seed)
        }
        const f = (frame / 36) * TAU
        for (const x of [-20, -2]) {
          const [wx, wy] = P(x, -8)
          const pts: number[] = []
          for (let i = 0; i <= 6; i++) pts.push(wx - i * 1.5 + Math.sin(f * 2 - i * 0.8) * 1.5, wy - i * 2.8)
          ribbon(r, pts, 3.4, weed)
        }
      },
      horn(r, x, y, frame) {
        // Anglerfish lure.
        const f = (frame / 36) * TAU
        const tipX = x + 16 + Math.sin(f * 2) * 1.5,
          tipY = y - 13 + Math.cos(f * 2) * 1
        r.tube([x - 2, y - 7, 1, x + 7, y - 16, 0.9, tipX, tipY, 0.8], k.skin, { outline: 'outer' })
        for (let i = 0; i < 24; i++) {
          const a = (i * TAU) / 24
          r.wash(tipX + Math.cos(a) * 4.5, tipY + Math.sin(a) * 4.5, k.haze[1])
        }
        r.ellipse(tipX, tipY, 2.6, 2.6, 0, k.accent, { outline: 'outer' })
        r.dot(tipX - 0.6, tipY - 0.6, k.white, 1)
      },
      club(r, x, y, angle) {
        // An anchor: shank, stock and two flukes.
        const c = Math.cos(angle),
          sn = Math.sin(angle)
        const ex = x + c * 13,
          ey = y + sn * 13
        r.tube([x, y, 2, ex, ey, 2], iron, {})
        r.tube([x + c * 3 - sn * 6, y + sn * 3 + c * 6, 1.4, x + c * 3 + sn * 6, y + sn * 3 - c * 6, 1.4], iron, {})
        r.shape(leaf(ex, ey, angle + 2.3, 9, 4, 0.5, 4), iron, {}, -0.4, -0.7)
        r.shape(leaf(ex, ey, angle - 2.3, 9, 4, -0.5, 4), iron, {}, -0.4, -0.7)
      },
      front(r, frame, P) {
        motes(r, frame, 6, (u, i) => {
          const [x, y] = P(-30 + i * 9, 10)
          return [x - u * 6, y - u * 40]
        }, (x, y) => {
          r.dot(x - 1, y, k.light, 1)
          r.dot(x + 1, y, k.light, 1)
          r.dot(x, y - 1, k.light, 1)
          r.dot(x, y + 1, k.light, 1)
        })
      },
      vent: ramp(k, 'abyssJet', deepen(glow, 0.5), glow, '#ffffff'),
    }
  }
  if (style === 4) {
    // 苍翠巨像: a walking grove. Moss over the shell, trees and flowers on it.
    const moss = ramp(k, 'moss', deepen(base, 0.35), base, light)
    const bark = material(k, 'bark', ['#1a120c', '#3a2616', '#5a3c22', '#7a5430', '#9c7044', '#c49860'])
    const canopy = ramp(k, 'canopy', deepen(light, 0.6), mix(base, light, 0.6), brighten(light, 0.3))
    const bloom = ramp(k, 'bloom', deepen(glow, 0.35), glow, '#fffbe0')
    return {
      ...plain,
      shell: (t, v) => {
        const n = Math.sin(t * 31 + v * 7) + Math.sin(t * 13 - v * 17 + 2)
        return v < 0.1 ? (n > 0.6 ? k.p.step(moss, 1) : moss) : n > 1.1 ? moss : null
      },
      crystals(r, frame, P) {
        for (const [x, y, size, seed] of [
          [-27, -4, 0.85, 1],
          [-15, -8, 1.15, 2],
          [12, -6, 0.9, 3],
        ]) {
          const [tx, ty] = P(x, y)
          tree(r, tx, ty, size, frame, bark, canopy, seed)
        }
        for (const [x, y] of [
          [-21, -6],
          [-5, -9],
          [5, -8],
        ]) {
          const [fx, fy] = P(x, y)
          for (let i = 0; i < 5; i++) {
            const a = (i * TAU) / 5
            r.dot(fx + Math.cos(a) * 1.4, fy - 1 + Math.sin(a) * 1.4, bloom.tones[4], 1)
          }
          r.dot(fx, fy - 1, k.p.tone('#c4561c'), 1)
        }
      },
      horn(r, x, y, frame) {
        // Branch antlers sprouting leaves.
        const f = (frame / 36) * TAU
        r.tube([x - 3, y - 6, 1.6, x - 7, y - 14, 1.1, x - 4, y - 20, 0.6], bark, {})
        r.tube([x - 6, y - 12, 0.9, x - 12, y - 15, 0.5], bark, {})
        petal(r, x - 3, y - 21, -1.4 + Math.sin(f) * 0.1, 6, canopy, 'full')
        petal(r, x - 13, y - 16, -2.6 + Math.sin(f) * 0.1, 6, canopy, 'full')
        r.tube([x + 4, y - 5, 1.4, x + 6, y - 12, 0.7], bark, {})
        petal(r, x + 7, y - 13, -1.0, 5, canopy, 'full')
      },
      club(r, x, y, angle) {
        // A mossy log with a cap of mushrooms.
        const ex = x + Math.cos(angle) * 11,
          ey = y + Math.sin(angle) * 11
        r.tube([x, y, 4.4, ex, ey, 4.8], bark, { group: 1, pattern: (t, v) => (v < -0.3 ? moss : null) })
        r.ellipse(ex - 1, ey - 5, 3.4, 2, 0, material(k, 'shroom', ['#4a0c10', '#8a1a1e', '#c43030', '#e8584a', '#ff8a70', '#ffc0a8']), {})
        r.dot(ex - 2, ey - 6, k.white, 1)
        r.dot(ex + 0.5, ey - 5.5, k.white, 1)
      },
      front(r, frame, P) {
        motes(r, frame, 5, (u, i) => {
          const [x, y] = P(-10 - i * 6, -10)
          return [x - u * 28, y + u * 14 + Math.sin(u * 7 + i) * 3]
        }, (x, y, u, i) => petal(r, x, y, u * 6 + i, 3.4, canopy, 'outer'))
      },
      vent: ramp(k, 'leafJet', deepen(light, 0.4), light, '#ffffff'),
    }
  }
  if (style === 5) {
    // 天穹圣盾: a gilded dome with a sun emblem, gem studs, a radiant
    // corona behind it, a crown and a sun shield on the tail.
    const gold = k.gold
    const gem = ramp(k, 'gem', deepen(base, 0.4), base, brighten(base, 0.5))
    const rays = washes(k, '#ffcf4a', 1.1)
    return {
      ...plain,
      shell: (t, v) => {
        // Radial gores of gold and lacquer meeting at the crown.
        const u = t * 2 - 1
        const a = Math.atan2(v * 1.4 + 0.9, u)
        const gore = wrap(a * 2.2)
        if (gore < 0.08) return gem
        if (v < -0.55 && Math.abs(u) < 0.12) return gem
        return gore < 0.5 ? gold : null
      },
      rim: (t) => (wrap(t * 8) < 0.3 ? gem : gold),
      back(r, frame, P) {
        const [cx, cy] = P(-6, -12)
        halo(k, r, cx, cy, 36, frame, 18, 1, rays)
      },
      crystals(r, frame, P) {
        for (const [x, y, a] of [
          [-30, -2, -2.4],
          [-20, -7, -2.0],
          [-8, -9, -1.7],
          [10, -7, -1.25],
        ]) {
          const [cx, cy] = P(x, y)
          r.shape(leaf(cx, cy, a, 9, 3.6, 0, 3), gold, { gloss: true }, -0.4, -0.8)
          r.ellipse(cx, cy, 1.8, 1.8, 0, gem, { outline: 'outer' })
        }
      },
      horn(r, x, y) {
        // A three-pointed crown.
        r.tube([x - 7, y - 6.5, 1.6, x + 4, y - 8, 1.6], gold, { gloss: true })
        for (const [dx, h] of [
          [-6, 6],
          [-1, 8],
          [4, 6],
        ])
          r.shape(leaf(x + dx, y - 7.5 + dx * 0.15, -1.7 + dx * 0.04, h, 3, 0, 3), gold, { gloss: true }, -0.4, -0.8)
        r.dot(x - 1, y - 8.6, k.white, 1)
      },
      club(r, x, y, angle) {
        // A round sun shield.
        r.ellipse(x, y, 8, 8, 0, gold, { group: 1, gloss: true })
        r.ellipse(x, y, 4.6, 4.6, 0, gem, { group: 1, outline: 'none' })
        for (let i = 0; i < 8; i++) {
          const a = angle + (i * TAU) / 8
          r.dot(x + Math.cos(a) * 6.4, y + Math.sin(a) * 6.4, k.white, 1)
        }
      },
      vent: ramp(k, 'sunJet', deepen(glow, 0.3), glow, '#fffbd8'),
    }
  }
  return plain
}
