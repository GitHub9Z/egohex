// 云羽龙: a slender feathered dragon with a long neck, broad feathered wings
// and streaming tail plumes. Taps drive the wingbeat, holding glides.
import { Raster, TAU, leaf, chain, wrap, type Material, type Pattern } from './mountKit'
import {
  type Kit,
  type Mode,
  type Rig,
  saddle,
  countershade,
  ramp,
  scaled,
  material,
  motes,
  sparkle,
  petal,
  ribbon,
  halo,
  washes,
  flame,
  mix,
  brighten,
  deepen,
  alpha,
} from './mountRigs'
import { wing, flap, batWing, type WingLook, type WingPose, type BatLook } from './mountWing'
import { dragonHead, spines, spade, type HeadSpec } from './mountDragon'

type Body = { bob: number; pitch: number; ph: number; pose: WingPose; glide: boolean }
function body(frame: number, mode: Mode): Body {
  const ph = frame / 36
  if (mode === 'act') {
    // Gliding: wings held out and slightly raised, primaries flexing.
    const w = Math.sin(TAU * ph)
    return {
      ph,
      glide: true,
      bob: 0.6 * w,
      pitch: -0.02,
      pose: { lift: -0.08 + 0.05 * w, hand: 0.02 + 0.07 * Math.sin(TAU * ph - 0.8), fold: 0, sweep: 0.42, fan: 1.15, droop: 0.12 },
    }
  }
  const pose = flap(ph)
  // The downstroke lifts the body, the upstroke lets it sink.
  return { ph, glide: false, bob: 1.8 * Math.cos(TAU * (ph - 0.32)), pitch: -0.03 + 0.03 * Math.sin(TAU * ph), pose }
}

export type Look = {
  body: Pattern
  wing: WingLook
  // Membrane wings replace the feathers when present.
  bat?: BatLook
  plume(r: Raster, x: number, y: number, frame: number, glide: boolean, far: boolean): void
  crest(r: Raster, x: number, y: number, frame: number): void
  back?(r: Raster, frame: number, P: (x: number, y: number) => [number, number]): void
  front?(r: Raster, frame: number, P: (x: number, y: number) => [number, number]): void
  // Drawn over the head, for flowers and diadems.
  brow?(r: Raster, x: number, y: number, frame: number): void
  head?: HeadSpec
}

export const ray: Rig = {
  lift: (frame, mode) => body(frame, mode).bob,
  draw(k, r, frame, mode, style) {
    const { bob, pitch, ph, pose, glide } = body(frame, mode)
    const f = ph * TAU
    const P = (x: number, y: number): [number, number] => [x - y * pitch, y + x * pitch + bob]
    const T = (pts: number[]) => {
      const out = pts.slice()
      for (let i = 0; i < pts.length; i += 3) [out[i], out[i + 1]] = P(pts[i], pts[i + 1])
      return out
    }
    const look = looks(k, style)
    look.back?.(r, frame, P)
    const [shx, shy] = P(-3, -6)
    // Far wing behind everything, darker and a little higher.
    if (look.bat) batWing(r, [shx + 2, shy + 1, -4], pose, look.bat, true, -0.24)
    else wing(r, [shx + 2, shy + 2.5, -4], pose, look.wing, true, -0.24)
    // Tail: a short feathered root with long plumes waving behind it.
    const tailAngles: number[] = []
    for (let i = 0; i < 5; i++) tailAngles.push(Math.PI - 0.12 + i * 0.08 + Math.sin(f - i * 0.8) * 0.07)
    const [tx, ty] = P(-15, 1)
    const tail = chain(tx, ty, tailAngles, [6.4, 6, 5.6, 5.2, 4.8], [7, 5.8, 4.8, 3.9, 3.1, 2.4])
    spines(r, tail, 0, 5, 3.4, k.back, 0.8)
    const tipX = tail[tail.length - 3],
      tipY = tail[tail.length - 2]
    look.plume(r, tipX, tipY, frame, glide, true)
    r.tube(tail, k.skin, { group: 1, pattern: look.body })
    look.plume(r, tipX, tipY, frame, glide, false)
    // Talons tucked under the belly.
    for (const [x, near] of [
      [-6, false],
      [-3, true],
    ] as [number, boolean][]) {
      const [lx, ly] = P(x, 7)
      const m = near ? k.horn : k.claw
      r.tube([lx, ly, 4.2, lx - 4, ly + 6, 2.6, lx - 9, ly + 7, 1.8], near ? k.skin : k.far, { group: 3 })
      for (let q = 0; q < 3; q++) r.tube([lx - 9, ly + 7, 0.9, lx - 8 + q * 1.2, ly + 10, 0.4], m, { outline: 'none' })
    }
    // Torso, then the long neck rising in an S to the head.
    r.tube(T([-16, 0, 7.4, -6, 0.5, 8.6, 5, 0.5, 8.8, 12, 0, 7.8]), k.skin, { group: 1, pattern: look.body })
    const sway = glide ? Math.sin(f) * 0.6 : Math.sin(f - 1.2) * 1.4
    const [n0x, n0y] = P(12, -3)
    const hx = n0x + 18,
      hy = n0y - 24 + sway - bob * 0.5
    const neck = [n0x, n0y, 7, n0x + 6, n0y - 9 + sway * 0.3, 5.8, n0x + 9, n0y - 17 + sway * 0.6, 5.2, hx - 4, hy + 2, 5]
    spines(r, neck, 0, 3, 3.2, k.back, 0.9)
    r.tube(neck, k.skin, { group: 1, pattern: look.body })
    head(k, r, hx, hy, frame, look)
    saddle(k, r, 0, -9 + bob, 0, 10)
    if (look.bat) batWing(r, [shx, shy, 5], pose, look.bat, false, 0)
    else wing(r, [shx, shy, 5], pose, look.wing, false, 0)
    look.front?.(r, frame, P)
  },
}

function head(k: Kit, r: Raster, x: number, y: number, frame: number, look: Look) {
  look.crest(r, x - 2, y - 1, frame)
  dragonHead(k, r, x - 3, y + 1, frame, { scale: 1.05, tilt: 0.08, horns: 'swept', skull: countershade(k, -0.5, 0.5), frill: null, ...look.head })
  look.brow?.(r, x, y, frame)
}

// A plume: a long tapered feather with a bright vane tip.
function plume(r: Raster, x: number, y: number, angle: number, length: number, width: number, bend: number, m: Material, tip?: Material) {
  r.shape(leaf(x, y, angle, length, width, bend, 7), m, {}, -0.3, -0.8)
  if (tip) {
    const c = Math.cos(angle + bend * 1.2),
      s = Math.sin(angle + bend * 1.2)
    r.shape(leaf(x + c * length * 0.62, y + s * length * 0.62 + bend * length * 0.3, angle + bend * 1.4, length * 0.42, width * 0.9, bend * 0.6, 5), tip, {}, -0.3, -0.8)
  }
}

// An eye-spot: concentric rings at the end of a display feather.
function ocellus(r: Raster, x: number, y: number, size: number, rings: Material[]) {
  for (let i = 0; i < rings.length; i++) {
    const s = size * (1 - i * 0.28)
    r.ellipse(x, y, s, s * 1.2, 0, rings[i], { outline: i ? 'none' : 'outer', group: 95 })
  }
}

function looks(k: Kit, style: number): Look {
  const { dark, base, light, glow } = k.paint
  const top = k.skin
  const under = k.belly
  const tip = ramp(k, 'tip', dark, glow, '#fffbe8')
  const covert = k.back
  const wingLook: WingLook = { top, under, covert, tip, primaries: 10, secondaries: 8, arm: [10, 16, 11], plume: [32, 25, 10], width: 1.35 }
  const membrane = ramp(k, 'wyvernFin', deepen(dark, 0.35), mix(dark, base, 0.5), mix(base, glow, 0.3))
  // Body feathers: rounded overlapping cells, lighter crowns, a pale breast.
  const plumage = scaled(k, k.skin, 18, 4, k.belly, 0.4, k.back)
  const plain: Look = {
    body: plumage,
    wing: wingLook,
    plume(r, x, y, frame, glide, far) {
      if (far) return
      // A wyvern's tail: a spade with two trailing fins.
      const f = (frame / 36) * TAU
      const a = Math.PI + 0.12 + Math.sin(f - 2) * 0.08
      r.shape(leaf(x, y, a - 0.4, 11, 5, 0.2, 4), membrane, {}, -0.3, -0.8)
      r.shape(leaf(x, y, a + 0.4, 11, 5, -0.2, 4), membrane, {}, -0.3, -0.8)
      spade(r, x - 2, y, a, 9, k.back)
      void glide
    },
    crest(r, x, y, frame) {
      // A feathered crest down the back of the head: the cloud plumes of its name.
      const f = (frame / 36) * TAU
      for (let i = 0; i < 3; i++) {
        const w = Math.sin(f * 2 - i * 0.8) * 0.06
        plume(r, x - 5, y - 2 + i * 2.4, Math.PI + 0.35 - i * 0.22 + w, 15 - i * 3, 3.6, -0.1 + w, i === 1 ? top : covert, i === 0 ? tip : undefined)
      }
    },
  }
  if (style === 1) {
    // 樱花云羽: blossom-pink pinions tipped in cream, a sakura in the crest,
    // petals drifting off the wings.
    const blossom = ramp(k, 'blossom', mix(base, light, 0.3), brighten(light, 0.2), '#ffffff')
    const pistil = material(k, 'pistil', ['#7a1e3a', '#a8305a', '#d44c7a', '#ffd25a', '#ffe58a', '#fff6c8'])
    const flower = (r: Raster, x: number, y: number, size: number, spin: number) => {
      for (let i = 0; i < 5; i++) {
        const a = spin + (i * TAU) / 5
        r.ellipse(x + Math.cos(a) * size, y + Math.sin(a) * size, size * 0.95, size * 0.8, a, blossom, { outline: 'outer', group: 96 })
      }
      r.ellipse(x, y, size * 0.5, size * 0.5, 0, pistil, { outline: 'none' })
    }
    return {
      ...plain,
      wing: { ...wingLook, tip: blossom, covert: k.back },
      body: (t, v) => (v > 0.4 ? k.belly : v < -0.5 && wrap(t * 9) < 0.4 ? blossom : null),
      brow(r, x, y) {
        flower(r, x - 5, y - 6, 2.4, 0.3)
      },
      plume(r, x, y, frame, glide, far) {
        plain.plume(r, x, y, frame, glide, far)
        if (!far) flower(r, x - 30, y + 2 + Math.sin((frame / 36) * TAU - 2) * 3, 2.2, frame * 0.1)
      },
      front(r, frame, P) {
        motes(r, frame, 9, (u, i) => {
          const [x, y] = P(-4 - (i % 3) * 10, -18 + (i % 4) * 7)
          return [x - u * 46, y + u * 18 + Math.sin(u * 8 + i) * 4]
        }, (x, y, u, i) => petal(r, x, y, u * 7 + i * 1.3, 4.6, blossom))
      },
    }
  }
  if (style === 2) {
    // 星云幻羽: feathers of night sky with translucent glowing tips,
    // trailing starlight and a nebula haze.
    const night = ramp(k, 'nightFeather', deepen(dark, 0.45), dark, base)
    const glass = material(k, 'starGlass', [deepen(glow, 0.4), alpha(glow, 0.55), alpha(glow, 0.7), alpha(brighten(glow, 0.3), 0.75), alpha('#ffffff', 0.8), '#ffffff'])
    const nebula = washes(k, light, 0.7)
    return {
      ...plain,
      wing: { ...wingLook, top: night, covert: k.skin, tip: glass },
      body: (t, v, x, y) => {
        if (v > 0.45) return k.belly
        return Math.sin(x * 0.9 + y * 1.7) > 0.96 ? k.p.step(k.accent, 1) : v < -0.3 ? night : null
      },
      back(r, frame, P) {
        const f = (frame / 36) * TAU
        for (let i = 0; i < 70; i++) {
          const a = i * 2.39996,
            d = Math.sqrt(i) * 3.4
          const [x, y] = P(-6 + Math.cos(a + f * 0.1) * d * 1.5, -4 + Math.sin(a + f * 0.1) * d * 0.7)
          r.wash(x, y, nebula[i % 3])
        }
      },
      plume(r, x, y, frame, glide, far) {
        const f = (frame / 36) * TAU
        for (let i = 0; i < (far ? 1 : 2); i++) {
          const pts: number[] = []
          for (let j = 0; j <= 10; j++) pts.push(x - j * 5, y + Math.sin(f - j * 0.55 + i * 2) * (j * 0.5) + (i ? 4 : -2) + j * 0.4)
          ribbon(r, pts, far ? 4 : 5, glass, { glass: true, outline: 'none' })
          for (let j = 2; j <= 10; j += 3) sparkle(r, pts[j * 2], pts[j * 2 + 1], j > 6 ? 2 : 1, k.glow, k.white)
        }
      },
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        for (let i = 0; i < 3; i++) {
          const a = Math.PI + 0.7 - i * 0.35 + Math.sin(f * 2 - i) * 0.08
          const ex = x - 2 + Math.cos(a) * (16 - i * 3),
            ey = y - 5 + Math.sin(a) * (16 - i * 3)
          r.tube([x - 2, y - 5, 1, ex, ey, 0.6], k.skin, { outline: 'outer' })
          sparkle(r, ex, ey, 2, k.glow, k.white)
        }
      },
      front(r, frame, P) {
        motes(r, frame, 6, (u, i) => {
          const [x, y] = P(-10 - i * 4, -14 + i * 5)
          return [x - u * 40, y + Math.sin(u * 5 + i) * 4]
        }, (x, y, u) => sparkle(r, x, y, u < 0.4 ? 2 : 1, k.glow, k.white))
      },
    }
  }
  if (style === 3) {
    // 薄荷流光: two very long streamers of light, iridescent wings and a fin crest.
    const mint = ramp(k, 'mint', deepen(light, 0.4), light, '#ffffff')
    const streamer = material(k, 'streamer', [deepen(light, 0.3), alpha(light, 0.6), alpha(mix(light, glow, 0.4), 0.65), alpha(glow, 0.65), alpha('#ffffff', 0.7), '#ffffff'])
    return {
      ...plain,
      wing: { ...wingLook, tip: mint, covert: k.back, primaries: 10 },
      body: (t, v) => (v > 0.4 ? k.belly : Math.abs(v + 0.25) < 0.1 ? mint : null),
      plume(r, x, y, frame, glide, far) {
        const f = (frame / 36) * TAU
        if (far) {
          plain.plume(r, x, y, frame, glide, far)
          return
        }
        for (let i = 0; i < 2; i++) {
          const pts: number[] = []
          for (let j = 0; j <= 14; j++) pts.push(x - j * 5.6, y + Math.sin(f - j * 0.42 + i * 2.4) * (2 + j * 0.55) + (i ? 3 : -3))
          ribbon(r, pts, 6, streamer, { glass: true })
        }
        plume(r, x + 1, y, Math.PI + 0.05, 24, 5, 0.05, k.back, mint)
      },
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        r.shape(leaf(x - 2, y - 5, Math.PI + 0.75 + Math.sin(f * 2) * 0.05, 17, 9, -0.2, 6), streamer, { glass: true }, -0.3, -0.8)
        plain.crest(r, x, y, frame)
      },
    }
  }
  if (style === 4) {
    // 花园彩羽: a peacock. A fan of display feathers with eye-spots rises
    // behind it, a coronet of plumes on its head, jewel-coloured wings.
    const shaft = ramp(k, 'shaft', deepen(light, 0.5), mix(light, base, 0.4), light)
    const rings = [
      ramp(k, 'eye0', deepen(light, 0.3), light, '#e8fff4'),
      ramp(k, 'eye1', deepen(glow, 0.3), glow, '#fffbe0'),
      ramp(k, 'eye2', deepen(base, 0.3), base, brighten(base, 0.4)),
      material(k, 'eye3', ['#120a2a', '#1c1040', '#281a5c', '#3a2a80', '#5040a8', '#7a6ad0']),
    ]
    return {
      ...plain,
      wing: { ...wingLook, top: k.skin, covert: rings[0], tip: rings[1] },
      body: (t, v) => (v > 0.4 ? k.belly : v < -0.35 ? rings[0] : null),
      plume(r, x, y, frame, glide, far) {
        if (far) return
        const f = (frame / 36) * TAU
        const open = glide ? 1.1 : 0.95
        for (let i = 8; i >= 0; i--) {
          const u = i / 8
          const a = Math.PI + 0.25 + (u - 0.15) * 1.35 * open + Math.sin(f - i * 0.4) * 0.04
          const len = 36 - Math.abs(u - 0.35) * 14
          const ex = x + Math.cos(a) * len,
            ey = y + Math.sin(a) * len
          r.shape(leaf(x, y, a, len + 3, 9, 0, 6), i % 2 ? k.back : shaft, {}, -0.3, -0.8)
          ocellus(r, ex, ey, 3.2, rings)
        }
      },
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        for (let i = 0; i < 4; i++) {
          const a = -1.25 - i * 0.28 + Math.sin(f * 2 + i) * 0.04
          const ex = x - 1 + Math.cos(a) * 11,
            ey = y - 5 + Math.sin(a) * 11
          r.line(x - 1, y - 5, ex, ey, k.ink)
          r.ellipse(ex, ey, 1.6, 2, a, rings[1], { outline: 'outer' })
        }
      },
    }
  }
  if (style === 5) {
    // 皓日神羽: a phoenix. Pinions licked by flame, a sun disc behind its
    // head, a long curling phoenix tail and drifting embers.
    const [hot, core] = [ramp(k, 'phoenix', deepen('#ff7a1a', 0.3), '#ff9a2a', '#fff0a0'), material(k, 'phoenixCore', ['#ffd25a', '#ffe28a', '#fff2b8', '#fffbe2', '#ffffff', '#ffffff'])]
    const plumeM = ramp(k, 'phoenixPlume', mix(dark, base, 0.4), base, light)
    const rays = washes(k, '#ffd86a', 1.1)
    return {
      ...plain,
      wing: { ...wingLook, top: plumeM, covert: k.gold, tip: hot, primaries: 10 },
      body: (t, v) => (v > 0.4 ? k.belly : v < -0.4 ? k.gold : null),
      back(r, frame, P) {
        const [x, y] = P(30, -30)
        halo(k, r, x, y, 20, frame, 12, 1, rays)
      },
      plume(r, x, y, frame, glide, far) {
        const f = (frame / 36) * TAU
        const list = far ? [[-0.25, 34, 0]] : [[0.02, 48, 1], [0.2, 40, 2], [-0.18, 38, 3]]
        for (const [a, len, i] of list) {
          const pts: number[] = []
          let ang = Math.PI + a
          let px = x,
            py = y
          for (let j = 0; j <= 9; j++) {
            pts.push(px, py)
            ang += Math.sin(f - j * 0.5 + i) * 0.05 + (i === 2 ? 0.05 : i === 3 ? -0.05 : 0.02)
            px += Math.cos(ang) * (len / 9)
            py += Math.sin(ang) * (len / 9)
          }
          ribbon(r, pts, far ? 5 : 7, far ? k.far : plumeM, {})
          flame(k, r, px - Math.cos(ang) * 5, py - Math.sin(ang) * 5, ang, 13, 7, frame, i * 3, hot, core)
        }
      },
      crest(r, x, y, frame) {
        for (let i = 2; i >= 0; i--) flame(k, r, x - 3 - i, y - 6 + i * 2, Math.PI + 0.75 - i * 0.3, 15 - i * 3, 6, frame, i, hot, core)
      },
      front(r, frame, P) {
        motes(r, frame, 7, (u, i) => {
          const [x, y] = P(-8 - i * 5, -10 + i * 4)
          return [x - u * 34, y - u * 12 + Math.sin(u * 8 + i) * 3]
        }, (x, y, u) => r.dot(x, y, u < 0.5 ? k.p.tone('#fff0a0') : k.p.tone('#ff9a2a'), u < 0.3 ? 2 : 1), 2)
      },
    }
  }
  return plain
}
