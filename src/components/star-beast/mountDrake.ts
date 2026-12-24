// 烛火龙: the classic Western fire dragon. Four clawed legs, great bat wings,
// a long neck to a horned head and a spaded tail. Holding the action dives:
// the wings sweep back and the jaws open on a stream of fire.
import { Raster, TAU, leaf, wrap, chain, desaturate, type Material, type Pattern } from './mountKit'
import {
  type Kit,
  type Mode,
  type Rig,
  saddle,
  ramp,
  scaled,
  material,
  brighten,
  deepen,
  mix,
  alpha,
  washes,
  motes,
  sparkle,
  petal,
  ribbon,
  halo,
  vine,
} from './mountRigs'
import { batWing, flap, wing, type BatLook, type WingLook, type WingPose } from './mountWing'
import { dragonHead, spines, limb, spade, type HeadSpec } from './mountDragon'

function body(frame: number, mode: Mode) {
  const ph = frame / 36
  if (mode === 'act') {
    // Diving: wings half folded and swept back, body stretched forward.
    const w = Math.sin(TAU * ph * 2)
    return { ph, bob: 0.6 * w, pitch: 0.06, pose: { lift: 0.55 + 0.05 * w, hand: 0.3, fold: 0.5, sweep: 0.95, fan: 0.9 } as WingPose }
  }
  const pose = flap(ph, 0.82)
  return { ph, bob: 1.6 * Math.cos(TAU * (ph - 0.32)), pitch: -0.03 + 0.025 * Math.sin(TAU * ph), pose }
}

export type Look = {
  hide: Pattern
  // Limb materials when the hide replaces the kit's skin.
  limbs?: [Material, Material]
  head: HeadSpec
  wing: BatLook
  feathers?: WingLook
  spine: Material
  fire: [Material, Material]
  tip(r: Raster, x: number, y: number, angle: number, frame: number): void
  back?(r: Raster, P: (x: number, y: number) => [number, number], frame: number, mode: Mode): void
  chest?(r: Raster, P: (x: number, y: number) => [number, number], frame: number): void
  front?(r: Raster, P: (x: number, y: number) => [number, number], frame: number, mode: Mode): void
  tail?(r: Raster, pts: number[], frame: number): void
}

export const drake: Rig = {
  lift: (frame, mode) => body(frame, mode).bob,
  draw(k, r, frame, mode, style) {
    const { ph, bob, pitch, pose } = body(frame, mode)
    const act = mode === 'act'
    const f = ph * TAU
    const look = looks(k, style)
    const P = (x: number, y: number): [number, number] => [x - y * pitch, y + x * pitch + bob]
    const T = (pts: number[]) => {
      const out = pts.slice()
      for (let i = 0; i < pts.length; i += 3) [out[i], out[i + 1]] = P(pts[i], pts[i + 1])
      return out
    }
    // Wings root behind the saddle: the rider sits on the withers ahead of them.
    const [sx, sy] = P(-7, -6)
    const wingAt = (far: boolean) => {
      const shoulder: [number, number, number] = far ? [sx + 2, sy - 1, -4] : [sx, sy, 4]
      if (look.feathers) wing(r, shoulder, pose, look.feathers, far, far ? -0.22 : 0)
      else batWing(r, shoulder, pose, look.wing, far, far ? -0.22 : 0)
    }
    look.back?.(r, P, frame, mode)
    wingAt(true)
    // Far legs.
    const tuck = act ? 1 : 0
    const legs = (near: boolean) => {
      const m = look.limbs ? look.limbs[near ? 0 : 1] : near ? k.skin : k.far
      const sway = Math.sin(f + (near ? 0 : 1.6))
      const [hx, hy] = P(-18 + (near ? 0 : 3), 5)
      limb(k, r, hx, hy, hx - 11 - tuck * 5 + sway * 1.2, hy + 15 - tuck * 3, false, m, near, 1.15, look.limbs ? look.hide : undefined)
      const [fx, fy] = P(12 + (near ? 0 : 3), 6)
      limb(k, r, fx, fy, fx + 7 - tuck * 6 + sway, fy + 13 - tuck * 4, true, m, near, 1.1, look.limbs ? look.hide : undefined)
    }
    legs(false)
    // Tail: a wave travels back to the spade.
    const angles: number[] = [],
      lengths: number[] = [],
      radii: number[] = []
    for (let i = 0; i < 11; i++) {
      const u = i / 10
      angles.push(Math.PI - 0.12 + u * 0.32 + Math.sin(f - u * 2.6) * 0.1 * (0.3 + u) - pitch * 0.5)
      lengths.push(7.6 - u * 2.4)
    }
    for (let i = 0; i <= 11; i++) radii.push(8.2 * Math.pow(1 - i / 12, 0.9) + 1.1)
    const tail = chain(...P(-24, 1), angles, lengths, radii)
    spines(r, tail, 0, 9, 4.6, look.spine, 0.8)
    r.tube(tail, k.skin, { group: 1, pattern: look.hide })
    look.tail?.(r, tail, frame)
    look.tip(r, tail[tail.length - 3], tail[tail.length - 2], angles[10], frame)
    // Torso, then the neck rising to the head.
    const torso = T([-26, 0, 8.4, -13, 1.5, 10, 0, 2, 10.8, 11, 0, 11.2])
    spines(r, torso, 0, 3, 5.2, look.spine, 0.8)
    r.tube(torso, k.skin, { group: 1, pattern: look.hide })
    look.chest?.(r, P, frame)
    const nod = act ? 0 : Math.sin(f + 0.8) * 1.2
    const [n0x, n0y] = P(14, -3)
    const hx = n0x + 20 + (act ? 6 : 0),
      hy = n0y - 25 + nod - bob * 0.4 + (act ? 10 : 0)
    // A long S-curved neck: forward out of the chest, up, then forward.
    const neck = [n0x, n0y, 8.4, n0x + 9, n0y - 7 + nod * 0.3, 6.6, n0x + 11, n0y - 16 + nod * 0.6, 5.4, n0x + 14, n0y - 22 + nod * 0.8, 4.6, hx - 4, hy + 1, 4.2]
    spines(r, neck, 0, 4, 3.8, look.spine, 0.9)
    r.tube(neck, k.skin, { group: 1, pattern: look.hide })
    const head = dragonHead(k, r, hx, hy, frame, { ...look.head, jaw: act ? 0.5 + 0.08 * Math.sin(f * 4) : 0.04, tilt: (look.head.tilt ?? 0.06) + (act ? 0.12 : 0) })
    if (act) breath(k, r, head.mouth[0] + 1, head.mouth[1] - 0.5, frame, look.fire)
    legs(true)
    saddle(k, r, 0, -9.5 + bob, pitch * 2, 13)
    wingAt(false)
    look.front?.(r, P, frame, mode)
  },
}

// Fire from the open jaw: flickering tongues round a white-hot core.
function breath(k: Kit, r: Raster, x: number, y: number, frame: number, [hot, core]: [Material, Material]) {
  const f = (frame / 36) * TAU
  for (let j = 0; j < 3; j++) {
    const len = 16 + 5 * Math.sin(f * 3 + j * 2.1)
    const a = 0.22 + (j - 1) * 0.22 + 0.06 * Math.sin(f * 4 + j)
    r.shape(leaf(x, y, a, len, 7 - j, 0.08 * Math.sin(f * 2 + j), 6), hot, { outline: 'none', glass: true }, -0.3, -0.8)
  }
  r.shape(leaf(x - 1, y, 0.2, 12 + 2 * Math.sin(f * 5), 4.4, 0, 5), core, { outline: 'none' }, -0.3, -0.8)
  for (let j = 0; j < 5; j++) {
    const u = wrap(frame / 12 + j / 5)
    r.dot(x + 6 + u * 14, y - 2 + Math.sin(j * 2.3 + u * 6) * 4 + u * 2, k.glowHi, u < 0.5 ? 2 : 1)
  }
}

// Scaled hide: a darker back, scale crescents on the flanks, a scuted belly.
export function hide(k: Kit, back: Material, scale: Material, belly: Material, seam: Material, count = 22): Pattern {
  return (t, v) => {
    if (v > 0.42) return wrap(t * count * 0.55) < 0.2 ? seam : belly
    const row = Math.floor((v + 1) * 2.4)
    const c = wrap(t * count + (row & 1) * 0.5)
    const rv = wrap((v + 1) * 2.4)
    if ((c - 0.5) * (c - 0.5) + (rv - 0.8) * (rv - 0.8) * 0.45 < 0.028) return scale
    return v < -0.45 ? back : null
  }
}
function fire(k: Kit, key: string, dark: string, mid: string, hot: string): [Material, Material] {
  return [ramp(k, key, dark, mid, hot), material(k, key + 'Core', [mid, hot, '#fffbe8', '#ffffff', '#ffffff', '#ffffff'])]
}

function looks(k: Kit, style: number): Look {
  const { dark, base, light, glow } = k.paint
  const seam = k.p.step(k.belly, -1)
  // Membranes are dark at the root and glow through towards the trailing edge.
  const membrane = ramp(k, 'membrane', deepen(dark, 0.5), deepen(mix(dark, base, 0.35), 0.25), desaturate(mix(base, glow, 0.3), 0.2))
  const bone = ramp(k, 'wingBone', deepen(dark, 0.3), dark, mix(dark, base, 0.6))
  // A charcoal hide cracked with magma: the veins glow in the ride's fire colours.
  const char = k.p.hide('#120a0e', '#3a2224', '#6a4038', undefined, 0.24)
  const magma = ramp(k, 'magma', deepen(base, 0.2), base, light)
  const veins: Pattern = (t, v, x, y) => {
    if (v > 0.45) return wrap(t * 12) < 0.2 ? k.p.step(char, -1) : char
    const n = Math.sin(x * 0.53 + y * 0.91) + Math.sin(x * 0.27 - y * 1.31 + 1.7) + Math.sin(x * 1.1 + 0.4)
    return Math.abs(n) < 0.16 ? magma : char
  }
  const charFar = k.p.hide('#0a0508', '#24141a', '#4a2c2a', undefined, 0.2)
  const plain: Look = {
    hide: style === 0 ? veins : scaled(k, k.skin, 26, 5, k.belly, 0.45, k.back),
    limbs: style === 0 ? [char, charFar] : undefined,
    head: { horns: 'swept', scale: 1, frill: undefined, ...(style === 0 ? { flesh: char, skull: veins } : {}) },
    wing: { membrane, bone, claw: k.claw, arm: [12, 15], fingers: [37, 40, 36, 28], root: 26 },
    spine: k.horn,
    fire: fire(k, 'drakeFire', '#c8321a', '#ff8a2a', '#fff0a0'),
    tip(r, x, y, angle) {
      spade(r, x, y, angle, 9, k.back)
    },
  }
  if (style === 1) {
    // 青玉游龙: an emerald dragon. Jade scales, gold horns and wing bones,
    // a glowing jewel on the breast.
    const jade = ramp(k, 'jade', deepen(base, 0.35), base, brighten(light, 0.2), k.p.colors[k.glow])
    const gem = ramp(k, 'gem', deepen(glow, 0.4), glow, '#ffffff')
    return {
      ...plain,
      hide: hide(k, k.p.step(jade, -1), jade, k.belly, seam, 26),
      head: { ...plain.head, horns: 'spire', hornM: k.gold, frill: k.gold },
      wing: { ...plain.wing, bone: k.gold, membrane: ramp(k, 'jadeWing', deepen(base, 0.5), deepen(base, 0.2), mix(base, light, 0.3)) },
      spine: k.gold,
      chest(r, P) {
        const [x, y] = P(12, 7)
        r.ellipse(x, y, 3.2, 3.8, 0, gem, { outline: 'outer', gloss: true })
        r.dot(x - 1, y - 1.4, k.white, 1)
      },
      tip(r, x, y, angle) {
        spade(r, x, y, angle, 10, k.gold)
      },
    }
  }
  if (style === 2) {
    // 霜蓝极光: an ice dragon. Crystal spines, frost-glass wings with aurora
    // curtains streaming off them, and freezing breath.
    const ice = ramp(k, 'ice', deepen(base, 0.3), mix(base, light, 0.6), '#ffffff', k.p.colors[k.glow])
    const frostWing = material(k, 'frostWing', [deepen(base, 0.4), alpha(base, 0.7), alpha(mix(base, light, 0.5), 0.62), alpha(light, 0.55), alpha('#ffffff', 0.6), alpha('#ffffff', 0.75)])
    const curtain = [
      material(k, 'aurora0', [alpha('#3affc4', 0.15), alpha('#3affc4', 0.3), alpha('#3affc4', 0.45), alpha('#7affdc', 0.5), alpha('#c8fff0', 0.55), alpha('#ffffff', 0.6)]),
      material(k, 'aurora1', [alpha('#b07aff', 0.15), alpha('#b07aff', 0.3), alpha('#b07aff', 0.42), alpha('#d0a8ff', 0.5), alpha('#f0e0ff', 0.55), alpha('#ffffff', 0.6)]),
    ]
    return {
      ...plain,
      hide: hide(k, k.back, ice, k.belly, seam, 26),
      head: { ...plain.head, horns: 'spire', hornM: ice, frill: ice, noseHorn: true },
      wing: { ...plain.wing, membrane: frostWing, bone: ice },
      spine: ice,
      fire: fire(k, 'frostBreath', '#3a8ad8', '#9ef2ff', '#ffffff'),
      back(r, P, frame) {
        const f = (frame / 36) * TAU
        for (let c = 0; c < 2; c++) {
          const pts: number[] = []
          for (let j = 0; j <= 14; j++) {
            const [x, y] = P(4 - j * 7, -24 - c * 7 + Math.sin(f * 2 - j * 0.6 + c * 2) * 3 + j * 1.2)
            pts.push(x, y)
          }
          ribbon(r, pts, 10 - c * 2, curtain[c], { glass: true, outline: 'none' })
        }
      },
      front(r, P, frame) {
        motes(r, frame, 7, (u, i) => {
          const [x, y] = P(-10 - i * 10, -14)
          return [x - u * 16, y + u * 30]
        }, (x, y, u) => sparkle(r, x, y, u < 0.5 ? 1 : 0, k.light, k.white))
      },
      tip(r, x, y, angle) {
        for (let j = -1; j <= 1; j++) r.shape(leaf(x, y, angle + j * 0.5, 10 - Math.abs(j) * 3, 3.4, 0, 3), ice, { gloss: true }, -0.6, -0.8)
      },
    }
  }
  if (style === 3) {
    // 鲸落冰龙: a sea dragon. Webbed fin-wings with rays, head fins, a fluke
    // tail and glowing spots down its flanks.
    const fin = material(k, 'seaFin', [deepen(base, 0.5), alpha(base, 0.82), alpha(mix(base, light, 0.5), 0.75), alpha(light, 0.7), alpha(glow, 0.7), alpha('#ffffff', 0.75)])
    const scaleP = hide(k, k.back, k.p.step(k.skin, -1), k.belly, seam)
    const glowSpots: Pattern = (t, v) => (Math.abs(v + 0.15) < 0.12 && wrap(t * 14) < 0.12 ? k.accent : null)
    return {
      ...plain,
      hide: (t, v, x, y) => glowSpots(t, v, x, y) ?? scaleP(t, v, x, y),
      head: {
        ...plain.head,
        horns: 'none',
        frill: null,
        extra(r, P, s) {
          for (let i = 0; i < 3; i++) {
            const [bx, by] = P(-5 + i * 2, -3 - i * 0.5)
            r.shape(leaf(bx, by, Math.PI + 0.9 - i * 0.35, (13 - i * 2) * s, 6 * s, -0.15, 5), fin, { glass: true }, -0.3, -0.8)
          }
        },
      },
      wing: { ...plain.wing, membrane: fin, fingers: [34, 38, 37, 33, 26] },
      spine: fin,
      fire: fire(k, 'tideBreath', '#1a5ab8', '#4ae0ff', '#e8ffff'),
      tip(r, x, y, angle, frame) {
        const beat = Math.sin((frame / 36) * TAU * 2) * 0.25
        r.shape(leaf(x, y, angle - 0.9 + beat, 16, 9, 0.2, 6), fin, { glass: true }, -0.3, -0.8)
        r.shape(leaf(x, y, angle + 0.9 + beat, 16, 9, -0.2, 6), fin, { glass: true }, -0.3, -0.8)
      },
      front(r, P, frame) {
        motes(r, frame, 6, (u, i) => {
          const [x, y] = P(-12 - i * 12, 8)
          return [x - u * 6, y - u * 34]
        }, (x, y) => {
          r.dot(x - 1, y, k.light, 1)
          r.dot(x + 1, y, k.light, 1)
          r.dot(x, y - 1, k.light, 1)
          r.dot(x, y + 1, k.light, 1)
        })
      },
    }
  }
  if (style === 4) {
    // 森罗木龙: a forest dragon. Bark for scales, branching antler horns in
    // leaf, leaf-edged wings and a vine round the tail.
    const bark = material(k, 'bark', ['#1a120c', '#3a2616', '#5a3c22', '#7a5430', '#9c7044', '#c49860'])
    const leafM = ramp(k, 'leafy', deepen(base, 0.35), base, light)
    const barkP: Pattern = (t, v) => {
      if (v > 0.42) return k.belly
      const g = wrap(t * 40 + Math.sin(v * 6) * 0.4)
      return g < 0.18 ? bark : v < -0.5 ? k.p.step(k.skin, -1) : null
    }
    return {
      ...plain,
      hide: barkP,
      head: {
        ...plain.head,
        horns: 'branch',
        hornM: bark,
        frill: leafM,
        extra(r, P, s) {
          const [ax, ay] = P(-15, -14.5)
          petal(r, ax, ay, -2.4, 6 * s, leafM, 'full')
          const [bx, by] = P(-18.5, -11.5)
          petal(r, bx, by, -2.9, 5 * s, leafM, 'full')
        },
      },
      wing: { ...plain.wing, bone: bark, membrane: ramp(k, 'leafWing', deepen(base, 0.5), deepen(base, 0.15), mix(base, light, 0.4)) },
      spine: leafM,
      tip(r, x, y, angle) {
        for (let j = -1; j <= 1; j++) petal(r, x + Math.cos(angle) * 4, y + Math.sin(angle) * 4, angle + j * 0.45, 11 - Math.abs(j) * 2, leafM, 'full')
      },
      tail(r, pts) {
        vine(r, pts, 3, k.p.tone('#3a2a12'), leafM)
      },
    }
  }
  if (style === 5) {
    // 鎏金应龙: a gilded dragon. Gold scales and crown horns, radiant
    // feathered wings like the winged Yinglong, a sun disc and golden fire.
    const plume = ramp(k, 'yingPlume', mix(base, light, 0.3), light, '#ffffff')
    const feathers: WingLook = { top: plume, under: plume, covert: k.gold, tip: k.accent, primaries: 9, secondaries: 7, arm: [9, 13, 9], plume: [27, 19, 8], width: 1.3 }
    const rays = washes(k, '#ffd86a', 1.1)
    return {
      ...plain,
      hide: hide(k, k.gold, k.p.step(k.gold, -1), k.belly, seam, 26),
      head: { ...plain.head, horns: 'crown', hornM: k.gold, frill: k.gold },
      feathers,
      spine: k.gold,
      fire: fire(k, 'goldFire', '#e8901a', '#ffd25a', '#ffffff'),
      back(r, P, frame) {
        const [x, y] = P(36, -28)
        halo(k, r, x, y, 22, frame, 14, 1, rays)
      },
      tip(r, x, y, angle) {
        spade(r, x, y, angle, 11, k.gold)
      },
      front(r, P, frame) {
        motes(r, frame, 6, (u, i) => {
          const [x, y] = P(-14 - i * 8, -16 + i * 4)
          return [x - u * 28, y + Math.sin(u * 6 + i) * 3]
        }, (x, y, u) => sparkle(r, x, y, u < 0.4 ? 2 : 1, k.gold.tones[4], k.white))
      },
    }
  }
  return plain
}
