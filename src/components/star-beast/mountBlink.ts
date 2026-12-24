// 幻月龙: a spectral moon dragon. A translucent body with ribs showing
// through, ragged wings, crescent horns and burning eyes; behind the
// forelegs it has no hind quarters at all, only trails of moonlit mist.
import { Raster, TAU, leaf, type Material, type Pattern } from './mountKit'
import {
  type Kit,
  type Rig,
  saddle,
  ramp,
  material,
  mix,
  brighten,
  deepen,
  alpha,
  washes,
  halo,
  motes,
  sparkle,
  petal,
  ribbon,
} from './mountRigs'
import { batWing, flap, type BatLook } from './mountWing'
import { dragonHead, limb, spines, type HeadSpec } from './mountDragon'

function body(frame: number) {
  const ph = frame / 36
  return { ph, bob: -1.8 * Math.sin(TAU * ph - 0.4) }
}

export type Look = {
  // Number of mist trails the body dissolves into.
  wisps: number
  ghost: Material
  mist: Material
  wing: BatLook
  head: HeadSpec
  fur: Pattern
  mark(r: Raster, x: number, y: number, frame: number): void
  wisp(r: Raster, x: number, y: number, size: number, frame: number, i: number): void
  flames: number
  back?(r: Raster, frame: number, bob: number): void
  front?(r: Raster, frame: number, bob: number): void
}

export const blink: Rig = {
  lift: (frame) => body(frame).bob,
  draw(k, r, frame, _mode, style) {
    const { ph, bob } = body(frame)
    const f = ph * TAU
    const look = looks(k, style)
    // A slow, gliding wingbeat: a wraith drifts more than it flies.
    const pose = { ...flap(ph, 0.7), fold: Math.max(0.12, flap(ph, 0.7).fold) }
    look.back?.(r, frame, bob)
    flames(r, frame, bob, look, false)
    batWing(r, [-4, -6 + bob, -4], pose, look.wing, true, -0.22)
    // Mist trails: the body thins into streamers that wave behind it.
    for (let w = look.wisps - 1; w >= 0; w--) {
      const spread = look.wisps === 1 ? 0 : w / (look.wisps - 1) - 0.5
      const pts: number[] = []
      for (let j = 0; j <= 12; j++) {
        const u = j / 12
        pts.push(-10 - j * 6.6, 2 + bob + spread * u * 24 + Math.sin(f - u * 3.2 + w * 1.3) * (1.5 + u * 6))
      }
      ribbon(r, pts, (look.wisps > 5 ? 7 : 9) - Math.abs(spread) * 3, look.mist, { glass: true, outline: 'none' })
    }
    // Far foreleg, the translucent body and ribs, the near foreleg.
    limb(k, r, 11, 5 + bob, 14 + Math.sin(f) * 1.5, 14 + bob, true, look.ghost, false, 0.9)
    // The body thins away to nothing at the hips.
    const torso = [-24, 3 + bob, 1.5, -14, 2 + bob, 5.6, -4, 1.5 + bob, 8.2, 6, 1 + bob, 9, 14, -1 + bob, 8.2]
    spines(r, torso, 0, 3, 3.6, look.ghost, 0.8)
    r.tube(torso, look.ghost, { group: 1, pattern: look.fur, glass: true })
    for (let i = 0; i < 4; i++) r.line(-4 + i * 4, -3 + bob, -6 + i * 4, 6 + bob, k.p.step(look.ghost, 1).tones[4])
    const hx = 32,
      hy = -14 + bob + Math.sin(f + 0.6) * 1
    const neck = [14, -2 + bob, 7, 21, -9 + bob, 5.8, hx - 4, hy + 1, 5]
    spines(r, neck, 0, 2, 3.4, look.ghost, 0.9)
    r.tube(neck, look.ghost, { group: 1, pattern: look.fur, glass: true })
    dragonHead(k, r, hx, hy, frame, { scale: 1.05, tilt: 0.05, horns: 'crescent', hornM: k.accent, frill: null, eye: k.glowHi, form: 'skull', flesh: bone(k), ...look.head })
    look.mark(r, hx + 1, hy - 4, frame)
    limb(k, r, 9, 5 + bob, 13 + Math.sin(f + 1.5) * 1.5, 15 + bob, true, look.ghost, true, 0.9)
    saddle(k, r, 0, -9 + bob, 0, 10)
    batWing(r, [-6, -5 + bob, 4], pose, look.wing, false, 0)
    flames(r, frame, bob, look, true)
    look.front?.(r, frame, bob)
  },
}

// Ghost fire: small flames circling the mount, flickering.
function flames(r: Raster, frame: number, bob: number, look: Look, front: boolean) {
  for (let i = 0; i < look.flames; i++) {
    const a = (frame / 36) * TAU + (i * TAU) / look.flames
    const z = Math.sin(a)
    if (z >= 0 !== front) continue
    look.wisp(r, -8 + Math.cos(a) * 40, -10 + bob + Math.cos(a) * -4 + z * 8 + Math.sin(a * 3) * 2, 2.4 + z, frame, i)
  }
}

export function foxfire(k: Kit, r: Raster, x: number, y: number, size: number, frame: number, i: number, m: Material) {
  const f = (frame / 36) * TAU
  const len = size * (3.4 + 0.6 * Math.sin(f * 3 + i * 2))
  r.ellipse(x, y, size * 1.15, size, 0, m, { outline: 'none' })
  r.shape(leaf(x + size * 0.4, y, Math.PI + 0.2 + Math.sin(f * 2 + i) * 0.2, len, size * 1.7, 0.2, 5), m, { outline: 'none' }, -0.3, -0.8)
  r.dot(x - size * 0.3, y - size * 0.3, k.white, 1)
}

// A crescent moon: one disc minus an offset disc, drawn as a shape.
export function crescent(x: number, y: number, radius: number, tilt = 0) {
  const pts: number[] = []
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI
    pts.push(x + Math.cos(a + tilt) * radius, y + Math.sin(a + tilt) * radius)
  }
  for (let i = 10; i >= 0; i--) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI
    pts.push(x + Math.cos(a + tilt) * radius * 0.45 + Math.cos(tilt) * radius * 0.05, y + Math.sin(a + tilt) * radius * 0.92)
  }
  return pts
}

// Weathered bone for the skull.
function bone(k: Kit) {
  let m = k.custom.get('bone')
  if (!m) k.custom.set('bone', (m = k.p.hide('#3a3230', '#b8ad98', '#efe6d0', undefined, 0.12)))
  return m
}
// A material whose every tone is translucent, for spectral flesh.
function spectral(k: Kit, key: string, dark: string, base: string, light: string, a = 0.8) {
  return material(k, key, [deepen(dark, 0.4), alpha(dark, a), alpha(mix(dark, base, 0.5), a), alpha(base, a * 0.95), alpha(mix(base, light, 0.5), a * 0.95), alpha(light, a)])
}
function mistOf(k: Kit, key: string, c: string) {
  return material(k, key, [alpha(c, 0.12), alpha(c, 0.22), alpha(c, 0.32), alpha(c, 0.42), alpha(brighten(c, 0.3), 0.5), alpha('#ffffff', 0.55)])
}

function looks(k: Kit, style: number): Look {
  const { dark, base, light, glow } = k.paint
  const ghost = spectral(k, 'ghost', dark, base, light)
  const fire = ramp(k, 'fire', glow, brighten(glow, 0.4), '#ffffff')
  const tattered = (m: Material, tatter = 0.55): BatLook => ({ membrane: m, bone: ghost, claw: k.claw, arm: [12, 15], fingers: [36, 40, 35, 27], root: 16, tatter })
  const plain: Look = {
    wisps: 3,
    ghost,
    mist: mistOf(k, 'mist', mix(light, glow, 0.4)),
    wing: tattered(spectral(k, 'ghostWing', dark, mix(dark, base, 0.6), light, 0.7)),
    head: {},
    fur: (t, v) => (v > 0.4 ? k.p.step(ghost, 1) : null),
    flames: 3,
    mark(r, x, y) {
      r.shape(crescent(x, y, 2.4, -0.4), k.accent, { outline: 'none', shine: 0.6 })
    },
    wisp(r, x, y, size, frame, i) {
      foxfire(k, r, x, y, size, frame, i, fire)
    },
  }
  if (style === 1) {
    // 春日花嫁: a blossom spirit. A veil streams from a flower crown, the
    // wings are whole petal-pink membranes and petals drift round it.
    const veil = material(k, 'veil', [alpha('#ffffff', 0.35), alpha('#ffffff', 0.4), alpha('#fff4f8', 0.5), alpha('#ffffff', 0.58), alpha('#ffffff', 0.66), alpha('#ffffff', 0.75)])
    const blossom = ramp(k, 'blossom', mix(base, light, 0.2), brighten(light, 0.3), '#ffffff')
    const heart = material(k, 'heart', ['#7a1e3a', '#a8305a', '#d44c7a', '#ffd25a', '#ffe58a', '#fff6c8'])
    const flower = (r: Raster, x: number, y: number, size: number) => {
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5 + 0.3
        r.ellipse(x + Math.cos(a) * size, y + Math.sin(a) * size, size * 0.95, size * 0.8, a, blossom, { outline: 'outer', group: 96 })
      }
      r.ellipse(x, y, size * 0.5, size * 0.5, 0, heart, { outline: 'none' })
    }
    return {
      ...plain,
      wisps: 4,
      wing: { ...tattered(spectral(k, 'petalWing', mix(dark, base, 0.5), base, brighten(light, 0.2), 0.78), 0), bone: blossom },
      back(r, frame, bob) {
        const f = (frame / 36) * TAU
        const pts: number[] = []
        for (let j = 0; j <= 12; j++) pts.push(30 - j * 5.6, -22 + bob + j * 1.8 + Math.sin(f - j * 0.5) * (j * 0.35))
        ribbon(r, pts, 12, veil, { glass: true, outline: 'none' })
      },
      mark(r, x, y) {
        flower(r, x - 6, y - 3, 2.2)
        flower(r, x - 1, y - 4.5, 2.6)
        flower(r, x + 4, y - 2.5, 1.9)
      },
      front(r, frame, bob) {
        motes(r, frame, 8, (u, i) => [-4 - (i % 3) * 10 - u * 40, -22 + bob + (i % 4) * 6 + u * 20 + Math.sin(u * 8 + i) * 3], (x, y, u, i) =>
          petal(r, x, y, u * 7 + i, 4.2, blossom),
        )
      },
    }
  }
  if (style === 2) {
    // 九霄灵梦: a celestial wraith. Nine trails of starlight, a turning ring
    // of runes behind it and a third-eye jewel on its brow.
    const rune = washes(k, glow, 1.2)
    const jewel = ramp(k, 'jewel', deepen(glow, 0.4), glow, '#ffffff')
    return {
      ...plain,
      wisps: 9,
      mist: mistOf(k, 'starMist', mix(glow, light, 0.3)),
      head: { horns: 'crown', hornM: k.gold },
      back(r, frame, bob) {
        const f = (frame / 36) * TAU
        const cx = -10,
          cy = -16 + bob
        for (let i = 0; i < 90; i++) {
          const a = (i * TAU) / 90 + f / 6
          const x = cx + Math.cos(a) * 30,
            y = cy + Math.sin(a) * 30
          // A dashed ring of runes with a star at each of the nine heavens.
          if (i % 10 === 0) sparkle(r, x, y, 2, k.glow, k.white)
          else if (i % 10 < 7) r.dot(x, y, i % 2 ? k.glow : k.glowHi, 1)
          else r.wash(x, y, rune[1])
        }
        for (let i = 0; i < 48; i++) {
          const a = (i * TAU) / 48 - f / 4
          r.wash(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24, rune[0])
        }
      },
      mark(r, x, y) {
        r.ellipse(x + 1, y + 0.5, 2, 2.6, 0, jewel, { outline: 'outer', gloss: true })
        r.dot(x + 0.5, y - 0.5, k.white, 1)
      },
      flames: 4,
      front(r, frame, bob) {
        motes(r, frame, 6, (u, i) => [-30 - u * 30 + i * 4, -26 + bob + i * 7 + Math.sin(u * 6 + i) * 3], (x, y, u) => sparkle(r, x, y, u < 0.5 ? 2 : 1, k.glow, k.white))
      },
    }
  }
  if (style === 3) {
    // 极地雪灵: a frost wraith. Ice-white flesh, an ice crown, frosted wings
    // and snow whirling round it.
    const ice = ramp(k, 'tiara', deepen(glow, 0.5), mix(glow, light, 0.5), '#ffffff')
    const flake = (r: Raster, x: number, y: number, size: number) => {
      for (let q = 0; q < 3; q++) {
        const a = (q * Math.PI) / 3
        r.line(x - Math.cos(a) * size, y - Math.sin(a) * size, x + Math.cos(a) * size, y + Math.sin(a) * size, k.white)
      }
    }
    return {
      ...plain,
      wisps: 5,
      head: { horns: 'spire', hornM: ice, frill: ice },
      wing: tattered(spectral(k, 'frostWing', mix(dark, base, 0.5), base, '#ffffff', 0.72), 0.3),
      front(r, frame, bob) {
        motes(r, frame, 7, (u, i) => [-30 + i * 10 - u * 26, -26 + bob + u * 40], (x, y, u) => flake(r, x, y, u < 0.5 ? 2 : 1.5))
      },
    }
  }
  if (style === 4) {
    // 幽林魅影: a shadow of the deep wood. Dark flesh, wings in tatters,
    // six trails of smoke and green ghost fire.
    const shadow = spectral(k, 'shadow', deepen(dark, 0.3), dark, base, 0.86)
    const greenFire = ramp(k, 'greenFire', glow, brighten(glow, 0.4), '#ffffff')
    return {
      ...plain,
      wisps: 6,
      ghost: shadow,
      mist: mistOf(k, 'smoke', mix(dark, light, 0.5)),
      head: { horns: 'branch', hornM: k.back, eye: k.glow },
      wing: { ...tattered(spectral(k, 'shadowWing', deepen(dark, 0.4), dark, mix(base, light, 0.4), 0.75), 0.85), bone: shadow },
      flames: 4,
      wisp(r, x, y, size, frame, i) {
        foxfire(k, r, x, y, size * 1.2, frame, i, greenFire)
      },
    }
  }
  if (style === 5) {
    // 流金天梦: a golden spirit dragon. Nine gilded trails, a sun halo,
    // golden flames and a trail of light.
    const goldGhost = spectral(k, 'goldGhost', deepen(base, 0.2), mix(base, light, 0.4), '#ffffff', 0.85)
    const rays = washes(k, '#ffd86a', 1.2)
    return {
      ...plain,
      wisps: 9,
      ghost: goldGhost,
      mist: mistOf(k, 'goldMist', '#ffe28a'),
      head: { horns: 'crown', hornM: k.gold, frill: k.gold },
      wing: { ...tattered(spectral(k, 'goldWing', base, mix(base, light, 0.5), '#ffffff', 0.78), 0), bone: k.gold },
      back(r, frame, bob) {
        halo(k, r, 26, -26 + bob, 22, frame, 16, 1, rays)
      },
      mark(r, x, y) {
        r.shape(crescent(x, y, 3, -0.4), k.gold, { outline: 'none', shine: 0.8 })
      },
      wisp(r, x, y, size, frame, i) {
        foxfire(k, r, x, y, size, frame, i, k.gold)
      },
      flames: 5,
      front(r, frame, bob) {
        motes(r, frame, 6, (u, i) => [-30 - u * 34 + i * 3, -20 + bob + i * 6 + Math.sin(u * 7 + i) * 3], (x, y, u) => sparkle(r, x, y, u < 0.4 ? 2 : 1, k.gold.tones[4], k.white))
      },
    }
  }
  return plain
}
