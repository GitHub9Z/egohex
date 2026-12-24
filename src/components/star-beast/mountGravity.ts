// 逆星龙: an astral dragon. Two pairs of star-membrane wings beat out of
// step like a dragonfly's, constellations shine through them, a long tail
// ends in a star and gravity stones circle it. It reads the same flipped.
import { Raster, TAU, leaf, wrap, chain, type Material, type Pattern } from './mountKit'
import {
  type Kit,
  type Rig,
  saddle,
  ramp,
  material,
  mix,
  deepen,
  alpha,
  washes,
  halo,
  motes,
  ribbon,
  vine,
  flame,
  facets,
} from './mountRigs'
import { batWing, flap, type BatLook } from './mountWing'
import { dragonHead, limb, spines, type HeadSpec } from './mountDragon'

function body(frame: number) {
  const ph = frame / 36
  return { ph, bob: 1.4 * Math.sin(TAU * ph - 0.6) }
}

export type Look = {
  // Membranes of the fore and hind wings.
  fin: Material
  under: Material
  edge: Material
  body: Pattern
  stars: number
  head: HeadSpec
  stone(r: Raster, x: number, y: number, size: number, frame: number, i: number): void
  tip(r: Raster, x: number, y: number, frame: number): void
  horns(r: Raster, x: number, y: number, frame: number): void
  back?(r: Raster, frame: number, bob: number): void
  front?(r: Raster, frame: number, bob: number): void
  // On the body, before the near wings.
  top?(r: Raster, frame: number, bob: number): void
  tail?: Pattern
  // The floating crystal shards.
  shard?: Material
}

export const gravity: Rig = {
  lift: (frame) => body(frame).bob,
  draw(k, r, frame, mode, style) {
    const { ph, bob } = body(frame)
    const f = ph * TAU
    const look = looks(k, style)
    const span = mode === 'act' ? 1 : 0.8
    const fore = flap(ph, 0.78 * span),
      hind = flap(ph + 0.5, 0.6 * span)
    const foreLook: BatLook = { membrane: look.fin, bone: look.edge, claw: k.claw, arm: [11, 14], fingers: [33, 37, 33, 26], root: 14, pattern: stars(k, look.stars) }
    const hindLook: BatLook = { membrane: look.under, bone: look.edge, claw: k.claw, arm: [8, 10], fingers: [22, 25, 21], root: 10, pattern: stars(k, look.stars) }
    look.back?.(r, frame, bob)
    orbit(k, r, frame, bob, look, false)
    batWing(r, [-24, -3 + bob, -3], hind, hindLook, true, -0.26)
    batWing(r, [-4, -6 + bob, -4], fore, foreLook, true, -0.24)
    // Legs drawn up under the body in flight.
    for (const near of [false]) {
      limb(k, r, -12, 5 + bob, -22, 13 + bob, false, k.far, near, 0.8)
      limb(k, r, 10, 5 + bob, 13, 13 + bob, true, k.far, near, 0.75)
    }
    // A long, whipping tail with a star at its tip.
    const angles: number[] = []
    for (let i = 0; i < 12; i++) {
      const u = i / 11
      angles.push(Math.PI - 0.06 + Math.sin(f - u * 3.4) * 0.16 * (0.3 + u) + u * 0.1)
    }
    const radii: number[] = []
    for (let i = 0; i <= 12; i++) radii.push(5.6 * (1 - i / 12) + 0.8)
    const tail = chain(-20, 1 + bob, angles, Array(12).fill(5.4), radii)
    spines(r, tail, 0, 8, 3, look.edge, 0.8, 2)
    r.tube(tail, k.skin, { group: 1, pattern: look.tail ?? look.body })
    look.tip(r, tail[tail.length - 3], tail[tail.length - 2], frame)
    // Lean body and a long neck to a sleek blade-horned head.
    const torso = [-22, 1 + bob, 6.4, -8, 1.5 + bob, 8, 6, 1 + bob, 8.4, 14, -1 + bob, 7.6]
    spines(r, torso, 0, 3, 3.6, look.edge, 0.8)
    r.tube(torso, k.skin, { group: 1, pattern: look.body })
    const hx = 34,
      hy = -14 + bob + Math.sin(f + 0.8) * 0.8
    const neck = [14, -2 + bob, 6.6, 22, -9 + bob, 5.4, hx - 4, hy + 1, 4.6]
    spines(r, neck, 0, 2, 3.2, look.edge, 0.9)
    r.tube(neck, k.skin, { group: 1, pattern: look.body })
    look.horns(r, hx, hy, frame)
    dragonHead(k, r, hx, hy, frame, { scale: 1, tilt: 0.06, horns: 'blade', hornM: look.edge, frill: null, ...look.head })
    limb(k, r, -12, 5 + bob, -21, 13 + bob, false, k.skin, true, 0.8)
    limb(k, r, 10, 5 + bob, 14, 13 + bob, true, k.skin, true, 0.75)
    look.top?.(r, frame, bob)
    // Armour that has come loose of gravity: crystal shards float above the
    // spine, each bobbing on its own beat, with a glowing gap beneath.
    const shard = look.shard ?? k.accent
    for (let i = 0; i < 5; i++) {
      const x = -30 + i * 9 + (i > 1 ? 10 : 0),
        lift = 5 + Math.sin(f * 2 + i * 1.3) * 1.6
      const y = -9 + bob - lift - Math.sin((i / 4) * Math.PI) * 3
      for (let q = 0; q < 3; q++) r.wash(x, y + 4 + q * 1.5, k.haze[2 - q])
      facets(r, x, y, 3.2 + (i % 2), 5.4 + (i % 3), shard, 30 + i, { sides: 5, group: 66, angle: -1.2 + Math.sin(f + i) * 0.1 })
    }
    saddle(k, r, 0, -9.5 + bob, 0, 10)
    batWing(r, [-24, -2 + bob, 3], hind, hindLook, false, -0.05)
    batWing(r, [-6, -5 + bob, 4], fore, foreLook, false, 0)
    orbit(k, r, frame, bob, look, true)
    look.front?.(r, frame, bob)
  },
}

// Constellations seen through a membrane: a sparse fixed field of stars.
function stars(k: Kit, density: number): Pattern {
  const cut = 0.993 - density * 0.0006
  return (_t, _v, x, y) => {
    const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
    const h = n - Math.floor(n)
    return h > cut ? k.white : h > cut - 0.006 ? k.glowHi : null
  }
}

// Gravity stones circle the body on a tilted ellipse, passing behind and in front.
function orbit(k: Kit, r: Raster, frame: number, bob: number, look: Look, front: boolean) {
  const n = 4
  // The orbit itself, a faint dotted ellipse.
  for (let q = 0; q < 64; q += 2) {
    const a = (q * TAU) / 64
    const z = Math.sin(a)
    if (z >= 0 !== front) continue
    r.wash(-6 + Math.cos(a) * 46, -6 + bob - Math.cos(a) * 7 + z * 10, k.haze[0])
  }
  for (let i = 0; i < n; i++) {
    const a = (frame / 36) * TAU + (i * TAU) / n
    const z = Math.sin(a)
    if (z >= 0 !== front) continue
    const x = -6 + Math.cos(a) * 46,
      y = -6 + bob + Math.cos(a) * -7 + z * 10
    look.stone(r, x, y, 3.4 + z * 0.9, frame, i)
  }
}

// A cut gem: lit upper facet, shaded lower facet, a bright edge.
export function gem(k: Kit, r: Raster, x: number, y: number, size: number, m: Material, spin = 0) {
  const w = size * (0.7 + 0.3 * Math.cos(spin)),
    h = size * 1.5
  r.shape([x, y - h, x + w, y, x - w, y], m, { group: 40, shine: 0.6 }, 0, 0)
  r.shape([x - w, y, x + w, y, x, y + h], m, { group: 40, shine: -0.05 }, 0, 0)
  r.dot(x - w * 0.3, y - h * 0.35, k.white, 1)
}

function looks(k: Kit, style: number): Look {
  const { dark, base, light, glow } = k.paint
  // Translucent star membranes with glowing edges.
  const glass = (key: string, edgeC: string, deep: string, mid: string) =>
    material(k, key, [edgeC, alpha(deepen(deep, 0.3), 0.92), alpha(deep, 0.82), alpha(mid, 0.72), alpha(mix(mid, edgeC, 0.4), 0.7), alpha(edgeC, 0.8)])
  const space = glass('space', glow, dark, mix(dark, base, 0.5))
  const under = glass('finUnder', glow, deepen(dark, 0.2), dark)
  const edge = ramp(k, 'finEdge', base, glow, '#ffffff')
  const nebula = ramp(k, 'nebula', dark, base, light)
  const obsidian = k.p.hide(deepen(dark, 0.5), deepen(mix(dark, base, 0.4), 0.25), mix(base, light, 0.2), undefined, 0.12)
  const crystal = ramp(k, 'astralShard', deepen(glow, 0.45), glow, '#ffffff')
  const plain: Look = {
    fin: space,
    under,
    edge,
    stars: 9,
    head: { flesh: obsidian },
    shard: crystal,
    body: (t, v, x, y) => {
      if (v > 0.5) return k.p.step(obsidian, 1)
      // Star specks and nebula bands in an obsidian hide.
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
      if (h - Math.floor(h) > 0.985) return k.white
      const n = Math.sin(x * 0.21 + y * 0.13) + Math.sin(x * 0.07 - y * 0.31 + 1.7)
      return n > 1.1 ? nebula : obsidian
    },
    stone(r, x, y, size, frame, i) {
      gem(k, r, x, y, size, k.accent, (frame / 36) * TAU * 2 + i)
    },
    tip(r, x, y, frame) {
      const f = (frame / 36) * TAU
      const s = 5 + Math.sin(f * 2) * 1.2
      r.shape([x - s * 1.6, y, x, y - 1.2, x + s * 0.8, y, x, y + 1.2], edge, { outline: 'none', shine: 0.5 })
      r.shape([x, y - s, x + 1.2, y, x, y + s, x - 1.2, y], edge, { outline: 'none', shine: 0.5 })
      r.dot(x, y, k.white, 2)
    },
    horns() {},
  }
  if (style === 1) {
    // 深蓝渊星: an abyssal dragon. Steel-blue wings edged in red, a shark's
    // dorsal sail, gill slits down the neck and blood-red eyes.
    const steel = glass('sharkSteel', glow, deepen(dark, 0.3), dark)
    return {
      ...plain,
      fin: steel,
      head: { horns: 'swept', hornM: k.back, eye: k.glow, snout: 1.15 },
      body: (t, v) => (v > 0.35 ? k.belly : null),
      top(r, frame, bob) {
        const f = (frame / 36) * TAU
        r.shape([-20, -6 + bob, -26 + Math.sin(f) * 0.6, -22 + bob, -30, -21 + bob, -31, -5 + bob], k.skin, {}, -0.3, -0.8)
        for (let i = 0; i < 4; i++) r.line(17 + i * 2.6, -6 + bob - i * 1.4, 16 + i * 2.6, -1 + bob - i * 1.4, k.ink)
      },
      stone(r, x, y, size, frame, i) {
        // Remoras: small fish circling instead of stones.
        r.ellipse(x, y, size * 1.4, size * 0.7, 0, k.far, { outline: 'outer' })
        r.shape(leaf(x - size * 1.2, y, Math.PI + Math.sin((frame / 36) * TAU * 4 + i) * 0.4, size * 1.2, size, 0, 3), k.far, {}, -0.3, -0.8)
      },
    }
  }
  if (style === 2) {
    // 日蚀之刃: an eclipse. A black sun with a burning corona rides behind
    // it, its fins are blades edged in molten gold.
    const blade = ramp(k, 'eclipseBlade', deepen(dark, 0.5), dark, mix(dark, base, 0.4))
    const molten = ramp(k, 'molten', deepen(glow, 0.3), glow, '#fff4c0')
    const corona = washes(k, glow, 1.2)
    const voidM = material(k, 'void', ['#05030a', '#0a0612', '#120a1c', '#1a1026', '#241834', '#302242'])
    return {
      ...plain,
      edge: molten,
      body: (t, v) => (v > 0.45 ? k.p.step(blade, 1) : Math.abs(v + 0.1) < 0.08 ? molten : null),
      fin: glass('eclipseWing', glow, '#0a0612', deepen(dark, 0.3)),
      under: glass('eclipseHind', glow, '#0a0612', '#1a1026'),
      head: { horns: 'blade', hornM: molten },
      back(r, frame, bob) {
        const cx = -34,
          cy = -26 + bob
        halo(k, r, cx, cy, 26, frame, 16, -1, corona)
        r.ellipse(cx, cy, 11, 11, 0, voidM, { outline: 'outer' })
        for (let i = 0; i < 36; i++) {
          const a = (i * TAU) / 36
          r.dot(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, molten.tones[i % 4 ? 4 : 5], 1)
        }
      },
      stone(r, x, y, size, frame, i) {
        // Spinning blade shards.
        const a = (frame / 36) * TAU * 3 + i
        r.shape([x + Math.cos(a) * size * 2, y + Math.sin(a) * size * 2, x + Math.cos(a + 2.4) * size, y + Math.sin(a + 2.4) * size, x + Math.cos(a + 3.9) * size, y + Math.sin(a + 3.9) * size], molten, { gloss: true }, -0.4, -0.8)
      },
    }
  }
  if (style === 3) {
    // 极光流星: aurora curtains stream off the fin tips and a meteor tail
    // of light trails behind.
    const curtain = [
      material(k, 'aurA', [alpha('#22ffb0', 0.18), alpha('#22ffb0', 0.32), alpha('#22ffb0', 0.46), alpha('#88ffd8', 0.55), alpha('#d0fff0', 0.6), alpha('#ffffff', 0.65)]),
      material(k, 'aurB', [alpha('#6aa8ff', 0.18), alpha('#6aa8ff', 0.3), alpha('#6aa8ff', 0.44), alpha('#a8ccff', 0.52), alpha('#e0f0ff', 0.58), alpha('#ffffff', 0.62)]),
    ]
    const streak = washes(k, light, 1)
    return {
      ...plain,
      fin: glass('auroraWing', glow, dark, mix(base, glow, 0.35)),
      head: { horns: 'spire', hornM: edge },
      back(r, frame, bob) {
        const f = (frame / 36) * TAU
        for (let c = 0; c < 2; c++) {
          const pts: number[] = []
          for (let j = 0; j <= 14; j++) pts.push(-6 - j * 6, -22 + c * 7 + bob + Math.sin(f * 2 - j * 0.5 + c * 2.2) * (2 + j * 0.4) + j * 0.8)
          ribbon(r, pts, 11 - c * 3, curtain[c], { glass: true, outline: 'none' })
        }
      },
      tip(r, x, y, frame) {
        plain.tip(r, x, y, frame)
        for (let d = 2; d < 26; d++) r.wash(x - d, y + Math.sin(d * 0.3) * 0.5, streak[d < 8 ? 2 : d < 16 ? 1 : 0])
      },
      stone(r, x, y, size, _frame, _i) {
        // Small meteors with their own trails.
        r.ellipse(x, y, size, size, 0, edge, { outline: 'outer' })
        for (let d = 1; d < 9; d++) r.wash(x - size - d, y - d * 0.3, streak[d < 3 ? 2 : d < 6 ? 1 : 0])
      },
    }
  }
  if (style === 4) {
    // 毒藤星芒: thorned vines wind round its tail and fins, toxic spots
    // glow on its hide and venom drips from its spines.
    const vineM = ramp(k, 'venomLeaf', deepen(light, 0.5), mix(light, base, 0.3), light)
    const toxic: Pattern = (t, v) => {
      const c = wrap(t * 9 + Math.floor((v + 1) * 2) * 0.41),
        rv = wrap((v + 1) * 2)
      return (c - 0.5) ** 2 + (rv - 0.5) ** 2 < 0.04 ? k.accent : null
    }
    return {
      ...plain,
      body: (t, v, x, y) => (v > 0.45 ? k.belly : toxic(t, v, x, y)),
      tail: toxic,
      fin: glass('venomWing', light, dark, mix(dark, base, 0.6)),
      head: { horns: 'branch', hornM: vineM, frill: vineM },
      top(r, frame, bob) {
        const pts = [-20, 1 + bob, 6, -8, 1.5 + bob, 7.6, 6, 1 + bob, 8, 14, -1 + bob, 7.4]
        vine(r, pts, 2.5, k.p.tone(deepen(light, 0.55)), vineM)
        // Venom drips.
        motes(r, frame, 4, (u, i) => [-20 + i * 11, 6 + bob + u * 22], (x, y, u) => r.dot(x, y, u < 0.7 ? k.glow : k.light, u < 0.3 ? 1 : 2))
      },
      stone(r, x, y, size, frame, i) {
        // Thorny seed pods.
        r.ellipse(x, y, size, size * 1.2, 0, vineM, { outline: 'outer' })
        for (let q = 0; q < 4; q++) {
          const a = (q * TAU) / 4 + i
          r.dot(x + Math.cos(a) * (size + 1), y + Math.sin(a) * (size + 1.2), k.ink, 1)
        }
      },
    }
  }
  if (style === 5) {
    // 太阳风暴: a solar storm. Flares arc off its back, its fins burn at
    // the edges and the orbiting stones are small suns.
    const [hot, core] = [ramp(k, 'solar', deepen('#ff5a1a', 0.3), '#ff8a2a', '#fff0a0'), material(k, 'solarCore', ['#ffd25a', '#ffe28a', '#fff2b8', '#fffbe2', '#ffffff', '#ffffff'])]
    const plasma = washes(k, '#ffb03a', 1.1)
    return {
      ...plain,
      edge: hot,
      fin: glass('solarWing', '#ffd25a', deepen(dark, 0.2), mix(dark, base, 0.6)),
      head: { horns: 'crown', hornM: hot },
      body: (t, v, x, y) => {
        if (v > 0.45) return k.belly
        const n = Math.sin(x * 0.3 + y * 0.2) + Math.sin(x * 0.11 - y * 0.4 + 1.7)
        return n > 0.7 ? hot : null
      },
      back(r, frame, bob) {
        const f = (frame / 36) * TAU
        // Two prominences: arcs of plasma looping off the back.
        for (let p = 0; p < 2; p++) {
          const cx = -18 + p * 20,
            span = 12 + p * 3
          const rise = 16 + Math.sin(f * 2 + p * 2) * 3
          for (let q = 0; q <= 26; q++) {
            const u = q / 26
            const x = cx - span + u * span * 2,
              y = -6 + bob - Math.sin(Math.PI * u) * rise
            r.wash(x, y, plasma[2])
            r.wash(x, y - 1, plasma[1])
            r.wash(x + 1, y, plasma[0])
          }
        }
      },
      horns(r, x, y, frame) {
        for (let i = 0; i < 3; i++) flame(k, r, x - 4 - i * 3, y - 6 + i, -2.5 + i * 0.15, 14 - i * 2, 6, frame, i, hot, core)
      },
      stone(r, x, y, size, frame, _i) {
        r.ellipse(x, y, size, size, 0, hot, { outline: 'none' })
        r.ellipse(x - 0.4, y - 0.4, size * 0.5, size * 0.5, 0, core, { outline: 'none' })
        for (let q = 0; q < 16; q++) {
          const a = (q * TAU) / 16 + (frame / 36) * TAU
          r.wash(x + Math.cos(a) * (size + 1.6), y + Math.sin(a) * (size + 1.6), plasma[q % 2])
        }
      },
      tip(r, x, y, frame) {
        flame(k, r, x + 2, y, Math.PI, 14, 7, frame, 5, hot, core)
      },
    }
  }
  return plain
}
