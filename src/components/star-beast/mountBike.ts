// 迅雷龙: a bipedal sprinter. Digitigrade legs with sickle claws, a long
// counterbalancing tail, small tucked arms and a crest of swept quills.
import { Raster, knee, ease, wrap, TAU, chain, leaf, type Material, type Pattern } from './mountKit'
import {
  type Kit,
  type Mode,
  type Rig,
  saddle,
  countershade,
  both,
  dorsal,
  quills,
  bolt,
  flame,
  motes,
  halo,
  washes,
  ramp,
  material,
  sparkle,
  petal,
  vine,
  spots,
  mix,
  brighten,
  deepen,
  alpha,
} from './mountRigs'
import { wing, flap, batWing, type WingLook, type BatLook, type WingPose } from './mountWing'
import { dragonHead, spines, type HeadSpec } from './mountDragon'

type Body = { bob: number; pitch: number; ph: number; run: boolean }
function body(frame: number, mode: Mode): Body {
  const ph = frame / 36
  if (mode === 'run')
    // Lowest just after each foot strike, highest in the flight phase.
    return { ph, run: true, bob: 1.7 * Math.cos(TAU * 2 * (ph - 0.17)), pitch: 0.03 * Math.sin(TAU * 2 * (ph - 0.1)) }
  return { ph, run: false, bob: 0.7 * Math.sin(TAU * ph), pitch: -0.04 + 0.02 * Math.sin(TAU * ph + 1.2) }
}

export type Look = {
  body: Pattern
  tail: Pattern
  neck: Pattern
  skull: Pattern
  leg?: Pattern
  crest(r: Raster, x: number, y: number, frame: number): void
  vane(r: Raster, x: number, y: number, angle: number, frame: number): void
  // Optional layers: behind everything, on the torso, on the head, in front.
  back?(r: Raster, T: (p: number[]) => number[], frame: number, mode: Mode): void
  flank?(r: Raster, T: (p: number[]) => number[], frame: number): void
  brow?(r: Raster, x: number, y: number, frame: number): void
  shin?(r: Raster, ax: number, ay: number, kx: number, ky: number): void
  front?(r: Raster, T: (p: number[]) => number[], frame: number, mode: Mode): void
  spikes?(r: Raster, tail: number[], frame: number): void
  spine?: Material
  // Decorates the finished tail, for vines and wraps.
  wrap?(r: Raster, tail: number[], frame: number): void
  head?: HeadSpec
  // Small wings: folded on the run, flared for the leap.
  wings?: BatLook | null
}

export const bike: Rig = {
  lift: (frame, mode) => body(frame, mode).bob,
  draw(k, r, frame, mode, style) {
    const { bob, pitch, ph, run } = body(frame, mode)
    const X = (x: number, y: number) => x - y * pitch,
      Y = (x: number, y: number) => y + x * pitch + bob
    const T = (pts: number[]) => {
      const out = pts.slice()
      for (let i = 0; i < pts.length; i += 3) {
        out[i] = X(pts[i], pts[i + 1])
        out[i + 1] = Y(pts[i], pts[i + 1])
      }
      return out
    }
    const f = ph * TAU
    const look = looks(k, style)
    const hipX = -10,
      hipY = 5
    function leg(phase: number, near: boolean) {
      const m = near ? k.skin : k.far
      const c = wrap(phase)
      const hx = X(hipX + (near ? 1 : -2), hipY),
        hy = Y(hipX, hipY)
      let fx: number, fy: number, tilt: number
      if (run) {
        // Stance sweeps the planted foot back. Swing lifts, folds and reaches.
        const stance = 0.4
        if (c < stance) {
          const s = c / stance
          fx = hipX + 14 - s * 30
          fy = 22
          tilt = -1.15 - s * 0.85
        } else {
          const s = (c - stance) / (1 - stance)
          fx = hipX - 16 + ease(s) * 30
          fy = 22 - Math.sin(Math.PI * Math.pow(s, 0.75)) * 9 - (s < 0.4 ? s * 6 : 0)
          tilt = -2 + ease(s) * 0.85 - Math.sin(Math.PI * s) * 0.4
        }
      } else {
        // Pulled up for the jump, toes trailing, gently paddling.
        const sway = Math.sin(f + (near ? 0 : 2.1))
        fx = hipX + (near ? 3 : -3) + sway * 2
        fy = 15 + Math.cos(f + (near ? 0 : 2.1)) * 1.1
        tilt = -2.3 + sway * 0.12
      }
      const ax = fx + Math.cos(tilt) * 7,
        ay = fy + Math.sin(tilt) * 7
      const [kx, ky] = knee(hx, hy, ax, ay, 11, 10, 1)
      const opt = { group: near ? 2 : 3, light: near ? -0.1 : -0.08, pattern: look.leg }
      // Drumstick thigh, slim shin, long foot bone.
      r.tube([hx, hy, near ? 9 : 8, (hx * 2 + kx) / 3, (hy * 2 + ky) / 3, near ? 7.4 : 6.6, kx, ky, 4.2], m, opt)
      r.tube([kx, ky, 4.3, ax, ay, 3], m, opt)
      r.tube([ax, ay, 2.8, fx, fy - 1.6, 2.3], m, opt)
      if (near) look.shin?.(r, ax, ay, kx, ky)
      // Three forward toes and the raised sickle claw.
      const curl = run && c < 0.4 ? 0 : 0.6
      r.tube([fx - 1, fy - 1.5, 2.1, fx + 5, fy - 0.9 + curl, 1.4], m, { light: opt.light })
      r.tube([fx + 4.5, fy - 0.9 + curl, 1.1, fx + 7.2, fy + curl * 1.3, 0.5], k.claw, { outline: 'none' })
      r.tube([fx, fy - 2.6, 1.4, fx + 1.8, fy - 6, 0.5], k.claw, { outline: 'outer' })
    }
    look.back?.(r, T, frame, mode)
    // A runner: no wings, unless a skin grants them.
    const small = look.wings ?? null
    const wpose: WingPose = run
      ? { lift: 0.75 + Math.sin(f * 2) * 0.06, hand: 0.55, fold: 0.85, sweep: 0.5 }
      : { ...flap(ph, 0.75), fold: Math.max(0.25, flap(ph, 0.75).fold) }
    const [wx, wy] = T([-6, -8, 0])
    if (small) batWing(r, [wx + 2, wy - 1, -3], wpose, small, true, -0.22)
    leg(ph + 0.5, false)
    const swing = run ? Math.sin(f * 2 + 0.8) : Math.sin(f) * 0.4
    arm(k, r, X(16, 7), Y(16, 7), swing, k.far, -0.06)
    // Tail: a wave travels to the tip, against the stride.
    const angles: number[] = [],
      lengths: number[] = []
    const radii = [9.8, 8.6, 7.3, 6.1, 5, 4, 3.1, 2.3, 1.7]
    for (let i = 0; i < 8; i++) {
      const u = i / 7
      const wave = run ? Math.sin(f * 2 - u * 2) * 0.06 * (0.4 + u) : Math.sin(f - u * 2.4) * 0.08 * (0.3 + u)
      angles.push(Math.PI - 0.2 + u * 0.55 + wave - pitch * 0.5)
      lengths.push(7.4 - u * 2.4)
    }
    const tail = chain(X(-19, 0), Y(-19, 0), angles, lengths, radii)
    look.spikes?.(r, tail, frame)
    r.tube(tail, k.skin, { group: 1, pattern: look.tail })
    look.wrap?.(r, tail, frame)
    look.vane(r, tail[tail.length - 3], tail[tail.length - 2], angles[7], frame)
    const torso = T([-21, 0, 9.8, -10, 1, 11.2, 2, 1.5, 11.6, 12, 2.5, 11])
    spines(r, torso, 0, 2, 4.4, look.spine ?? k.horn, 0.8)
    r.tube(torso, k.skin, { group: 1, pattern: look.body })
    look.flank?.(r, T, frame)
    // Neck and head, the head held steady against the bob.
    const steady = -bob * 0.6
    const nod = run ? Math.sin(f * 2 - 1) * 0.5 : Math.sin(f + 0.6) * 0.6
    const hx = X(31, -22),
      hy = Y(31, -22) + steady + nod
    const neck = [X(11, -1), Y(11, -1), 9.6, X(19, -10), Y(19, -10) + steady * 0.5, 8, hx - 6, hy + 4, 7]
    spines(r, neck, 0, 2, 4, look.spine ?? k.horn, 0.9)
    r.tube(neck, k.skin, { group: 1, pattern: look.neck })
    head(k, r, hx, hy, frame, look)
    saddle(k, r, 0, -10 + bob, 0, 13)
    if (small) batWing(r, [wx, wy, 3], wpose, small, false, 0)
    arm(k, r, X(17, 8), Y(17, 8), -swing, k.skin, 0)
    leg(ph, true)
    look.front?.(r, T, frame, mode)
  },
}

function arm(k: Kit, r: Raster, sx: number, sy: number, swing: number, m: Material, light: number) {
  const ex = sx + 2.5 + swing * 1.4,
    ey = sy + 6
  const hx = ex + 5,
    hy = ey - 1.4 + swing * 0.8
  r.tube([sx, sy, 3.4, ex, ey, 2.5], m, { light, group: 4 })
  r.tube([ex, ey, 2.3, hx, hy, 1.7], m, { light, group: 4 })
  r.tube([hx, hy, 1, hx + 1.6, hy + 2.6, 0.5], k.claw, { outline: 'none' })
  r.tube([hx - 1, hy, 0.9, hx, hy + 2.8, 0.5], k.claw, { outline: 'none' })
}

function head(k: Kit, r: Raster, x: number, y: number, frame: number, look: Look) {
  look.crest(r, x, y, frame)
  dragonHead(k, r, x - 4, y + 1, frame, { scale: 1.1, tilt: 0.05, form: 'raptor', horns: 'none', frill: null, snout: 1.12, skull: look.skull, ...look.head })
  look.brow?.(r, x, y, frame)
}

// A lightning streak running along the flank, on the edge of the dark back.
function streak(m: Material, width: number, at: number, zigs = 2.2, end = 0.92): Pattern {
  return (t, v) => {
    const tri = Math.abs(wrap(t * zigs + 0.25) - 0.5) * 2
    return Math.abs(v - at - (tri - 0.5) * 0.3) < width && t > 0.04 && t < end ? m : null
  }
}
// Hot flame materials from a skin's own colours.
function fire(k: Kit, key: string, dark: string, mid: string, hot: string) {
  return [ramp(k, key, dark, mid, hot), material(k, key + 'Core', [mid, hot, '#fff3c4', '#fffbe8', '#ffffff', '#ffffff'])] as const
}
function looks(k: Kit, style: number): Look {
  const shade = countershade(k, -0.12, 0.45)
  const { base, light, glow } = k.paint
  const plain: Look = {
    body: both(streak(k.accent, 0.09, -0.12), shade),
    tail: both(streak(k.accent, 0.1, -0.1, 3.2, 0.75), shade),
    neck: countershade(k, -0.3, 0.3),
    skull: countershade(k, -0.45, 0.6),
    crest(r, x, y, frame) {
      const f = (frame / 36) * TAU
      // Two short quills behind one bold lightning horn.
      quills(r, x - 2, y + 2, frame, [k.back, k.accent], 2, 14)
      r.shape(bolt(x - 3, y - 6, Math.PI + 0.62 + Math.sin(f * 2) * 0.04, 24, 12), k.accent, {}, -0.3, -0.8)
    },
    vane(r, x, y, angle) {
      r.shape(bolt(x + 1, y, angle, 18, 11), k.accent, {}, -0.3, -0.8)
    },
    spikes(r, tail) {
      dorsal(r, tail, k.accent, 1, 6, 4.5)
    },
  }
  if (style === 1) {
    // 赤焰奔雷: a burning mane and tail, flame stripes, embers.
    const [hot, core] = fire(k, 'raceFire', deepen(glow, 0.35), glow, '#fff1a8')
    const tongue = (t: number, v: number) => v < 0.1 && wrap(t * 4 + (v + 1) * 0.42) < 0.3
    return {
      ...plain,
      body: both((t, v) => (tongue(t, v) ? k.back : null), shade),
      tail: both((t, v) => (tongue(t * 1.6, v) ? k.back : null), shade),
      crest(r, x, y, frame) {
        for (let i = 3; i >= 0; i--)
          flame(k, r, x - 3 - i * 2.4, y - 5 + i * 2.6, Math.PI + 0.6 - i * 0.24, 22 - i * 3, 8 - i, frame, i, hot, core)
      },
      vane(r, x, y, angle, frame) {
        flame(k, r, x + 1, y, angle - 0.1, 24, 11, frame, 7, hot, core)
        flame(k, r, x + 2, y + 1, angle + 0.45, 14, 7, frame, 3, hot, core)
      },
      spikes(r, tail, frame) {
        for (let i = 1; i < 6; i += 2) {
          const x = tail[i * 3],
            y = tail[i * 3 + 1] - tail[i * 3 + 2] * 0.6
          flame(k, r, x, y, -2.0, 9 - i, 5 - i * 0.4, frame, i * 3, hot, core)
        }
      },
      front(r, T, frame) {
        // Embers rising off the back and drifting behind.
        motes(r, frame, 7, (u, i) => {
          const [x, y] = T([-6 + (i % 3) * 8, -9, 0])
          return [x - u * 34, y - u * 18 - Math.sin(u * 9 + i) * 2]
        }, (x, y, u) => r.dot(x, y, u < 0.5 ? k.glowHi : k.glow, u < 0.3 ? 2 : 1), 2)
      },
    }
  }
  if (style === 2) {
    // 黑金疾影: black armour chased in gold, a gold helm and blade crest.
    const gold = k.gold
    const filigree: Pattern = (t, v) => (Math.abs(v + 0.16) < 0.07 || (v < -0.2 && wrap(t * 6) < 0.06) ? gold : null)
    return {
      ...plain,
      body: both(filigree, countershade(k, -0.2, 0.45)),
      tail: both((t, v) => (Math.abs(v + 0.1) < 0.08 && t < 0.85 ? gold : null), countershade(k, -0.2, 0.45)),
      neck: both((t, v) => (Math.abs(v + 0.05) < 0.08 ? gold : null), countershade(k, -0.3, 0.3)),
      leg: (t) => (t > 0.55 && t < 0.75 ? gold : null),
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        for (let i = 2; i >= 0; i--)
          r.shape(leaf(x - 3 - i * 1.5, y - 5 + i * 3, Math.PI + 0.5 - i * 0.22 + Math.sin(f * 2 - i) * 0.03, 22 - i * 4, 5.5, -0.12, 5), gold, { gloss: true }, -0.4, -0.8)
      },
      brow(r, x, y) {
        // Helm plate over the skull and a horn on the snout.
        r.tube([x - 7, y - 4, 3.6, x + 2, y - 6.4, 3.4, x + 10, y - 3.4, 2.2], gold, { group: 71, gloss: true })
        r.shape(leaf(x + 12, y - 2, -1.15, 9, 4, -0.2, 4), gold, { gloss: true }, -0.4, -0.8)
        r.dot(x + 4, y - 2, k.p.tone('#fff6c0'), 1)
      },
      flank(r, T) {
        const [x, y] = T([13, -3, 0])
        r.ellipse(x, y, 8, 6.4, -0.5, gold, { group: 72, gloss: true })
        r.ellipse(x - 1, y - 0.6, 5.4, 4, -0.5, k.back, { group: 72, outline: 'none' })
        const [bx, by] = T([-14, -6, 0])
        r.ellipse(bx, by, 7, 4.4, 0.1, gold, { group: 72, gloss: true })
      },
      shin(r, ax, ay, kx, ky) {
        r.tube([kx, ky, 3.4, (kx + ax) / 2, (ky + ay) / 2, 3], gold, { group: 73, gloss: true })
      },
      vane(r, x, y, angle) {
        // A gold crescent blade.
        r.shape(leaf(x, y, angle - 0.5, 18, 7, 0.55, 6), gold, { gloss: true }, -0.4, -0.8)
        r.shape(leaf(x, y, angle + 0.35, 12, 5, -0.5, 5), gold, { gloss: true }, -0.4, -0.8)
      },
      spikes(r, tail) {
        dorsal(r, tail, gold, 1, 6, 4)
      },
      back(r, T, frame) {
        // Afterimages streaming behind: translucent shadows of the sprint.
        const ghost = k.haze[1]
        for (let i = 0; i < 6; i++) {
          const [x, y] = T([-24 - i * 3, -10 + i * 4.6, 0])
          const len = 34 - i * 2 + Math.sin((frame / 36) * TAU * 2 + i) * 4
          for (let d = 0; d < len; d += 1) r.wash(x - d, y, ghost)
        }
      },
    }
  }
  if (style === 3) {
    // 冰海龙骑: sea frills, an ice-spined back and a forked fish tail.
    const ice = ramp(k, 'ice', deepen(light, 0.35), mix(light, glow, 0.5), '#ffffff')
    const fin = material(k, 'seaFin', [deepen(base, 0.5), alpha(base, 0.75), alpha(mix(base, light, 0.5), 0.7), alpha(light, 0.62), alpha(glow, 0.6), alpha('#ffffff', 0.7)])
    const wave: Pattern = (t, v) => (v < 0.3 && wrap(t * 7 + Math.sin(v * 5) * 0.12) < 0.1 ? k.p.step(k.skin, 1) : null)
    return {
      ...plain,
      body: both(wave, countershade(k, -0.25, 0.42)),
      tail: both(wave, countershade(k, -0.25, 0.42)),
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        // Gill frills: spined membranes fanning back from the jaw.
        for (const [dy, len, a] of [
          [-4, 18, 0.55],
          [1, 15, 0.25],
          [5, 11, -0.05],
        ]) {
          const ang = Math.PI + a + Math.sin(f * 2 + dy) * 0.06
          r.shape(leaf(x - 4, y + dy, ang, len, 8, -0.1, 6), fin, { glass: true, outline: 'outer' }, -0.3, -0.8)
          r.line(x - 4, y + dy, x - 4 + Math.cos(ang) * len * 0.9, y + dy + Math.sin(ang) * len * 0.9, k.ink)
        }
      },
      vane(r, x, y, angle, frame) {
        const f = (frame / 36) * TAU
        const flick = Math.sin(f * 2) * 0.15
        r.shape(leaf(x, y, angle - 0.45 + flick, 17, 9, 0.15, 6), fin, { glass: true }, -0.3, -0.8)
        r.shape(leaf(x, y, angle + 0.45 + flick, 17, 9, -0.15, 6), fin, { glass: true }, -0.3, -0.8)
      },
      spikes(r, tail) {
        for (let i = 0; i < 6; i++) {
          const x = tail[i * 3],
            y = tail[i * 3 + 1] - tail[i * 3 + 2] * 0.7
          r.shape(leaf(x, y + 1, -2.0 - i * 0.05, 9 - i, 4, 0, 3), ice, {}, -0.6, -0.7)
        }
      },
      front(r, T, frame) {
        motes(r, frame, 6, (u, i) => {
          const [x, y] = T([-8 - i * 6, 4 - i * 2, 0])
          return [x - u * 20, y - u * 22 + Math.sin(u * 8 + i) * 2]
        }, (x, y, u) => {
          const c = u < 0.6 ? k.light : k.glow
          r.dot(x - 1, y, c, 1)
          r.dot(x + 1, y, c, 1)
          r.dot(x, y - 1, c, 1)
          r.dot(x, y + 1, c, 1)
        })
      },
    }
  }
  if (style === 4) {
    // 荆棘猎手: camouflage, a briar of thorns, leaf crest and a vine wrap.
    const thorn = material(k, 'thorn', ['#1a1210', '#3a2418', '#5a3a22', '#7c5530', '#a3773e', '#c99a52'])
    const leafM = ramp(k, 'leafy', deepen(base, 0.3), mix(base, light, 0.35), light)
    const flower = ramp(k, 'flower', deepen(glow, 0.3), glow, '#fffbd0')
    // Hunter's stripes: bold dark bands and a scatter of yellow speckles.
    const stripes = (count: number): Pattern => (t, v) =>
      v < 0.3 && wrap(t * count + Math.abs(v + 0.2) * 0.45) < 0.28 ? k.back : null
    const speckle = spots(k.accent, 11, 0.18, -0.1, 5)
    return {
      ...plain,
      body: both(stripes(5), speckle, countershade(k, -0.5, 0.45)),
      tail: both(stripes(8), countershade(k, -0.5, 0.45)),
      neck: both(stripes(3), countershade(k, -0.4, 0.3)),
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        for (let i = 0; i < 3; i++) petal(r, x - 6 - i * 2, y - 6 + i * 3, Math.PI + 0.7 - i * 0.3 + Math.sin(f * 2 + i) * 0.05, 15 - i * 2, leafM, 'full')
        // A flower behind the ear.
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 + 0.3
          r.ellipse(x - 6 + Math.cos(a) * 3.2, y - 9 + Math.sin(a) * 3.2, 2.6, 2.6, 0, flower, { outline: 'outer' })
        }
        r.ellipse(x - 6, y - 9, 1.8, 1.8, 0, material(k, 'pistil', ['#5a1e08', '#8a3210', '#c4561c', '#e8822c', '#ffb050', '#ffd890']), { outline: 'none' })
      },
      vane(r, x, y, angle) {
        petal(r, x + 7, y, angle - 0.3, 17, leafM, 'full')
        petal(r, x + 5, y, angle + 0.35, 13, leafM, 'full')
      },
      spikes(r, tail) {
        dorsal(r, tail, thorn, 0, 7, 6)
      },
      wrap(r, tail) {
        vine(r, tail, 3, k.p.tone('#4a2e14'), leafM)
      },
      brow(r, x, y) {
        // Thorn horns over the brow.
        r.shape(leaf(x - 1, y - 6, -2.4, 9, 3.6, -0.3, 4), thorn, {}, -0.4, -0.8)
        r.shape(leaf(x + 4, y - 5, -2.0, 7, 3, -0.3, 4), thorn, {}, -0.4, -0.8)
      },
    }
  }
  if (style === 5) {
    // 曙光战神: white-gold plate, a radiant crown, a sun disc and small
    // feathered wings that beat in flight and fold on the run.
    const gold = k.gold
    const plume = ramp(k, 'dawnPlume', mix(light, base, 0.5), brighten(light, 0.4), '#ffffff')
    const wingLook: WingLook = { top: plume, under: plume, covert: gold, tip: gold, primaries: 7, secondaries: 5, arm: [6, 9, 7], plume: [21, 14, 6], width: 1.2 }
    const pose = (frame: number, mode: Mode) =>
      mode === 'run' ? { lift: 0.9 + Math.sin((frame / 36) * TAU * 2) * 0.08, hand: 0.75, fold: 0.45, sweep: 0.5 } : flap(frame / 36, 0.9)
    const rays = washes(k, '#ffd25a', 1.1)
    return {
      ...plain,
      body: both((t, v) => (v < -0.35 && wrap(t * 5) > 0.15 ? gold : null), shade),
      tail: both((t, v) => (v < -0.4 && t < 0.6 && wrap(t * 7) > 0.2 ? gold : null), shade),
      crest(r, x, y, frame) {
        const f = (frame / 36) * TAU
        for (let i = 4; i >= 0; i--) r.shape(leaf(x - 2, y - 6, -1.3 - i * 0.38 + Math.sin(f * 2 + i) * 0.03, 15 - Math.abs(i - 1) * 2.5, 4, 0, 4), gold, { gloss: true }, -0.4, -0.8)
      },
      vane(r, x, y, angle, frame) {
        const f = (frame / 36) * TAU
        for (let i = -2; i <= 2; i++) petal(r, x + 7, y + i, angle + i * 0.28 + Math.sin(f * 2 + i) * 0.05, 15 - Math.abs(i) * 2, i % 2 ? gold : plume, 'full')
      },
      shin(r, ax, ay, kx, ky) {
        r.tube([kx, ky, 3.4, (kx + ax) / 2, (ky + ay) / 2, 3], gold, { group: 73, gloss: true })
      },
      flank(r, T) {
        const [x, y] = T([-2, 4, 0])
        // A sun emblem on the barrel.
        r.ellipse(x - 12, y - 2, 4, 4, 0, gold, { gloss: true })
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8
          r.dot(x - 12 + Math.cos(a) * 6, y - 2 + Math.sin(a) * 6, k.gold.tones[4], 1)
        }
      },
      back(r, T, frame, mode) {
        const [hx, hy] = T([31, -22, 0])
        halo(k, r, hx - 6, hy - 4, 22, frame, 14, 1, rays)
        const [sx, sy] = T([13, -6, 0])
        wing(r, [sx + 2, sy, -3], pose(frame, mode), wingLook, true, -0.2)
      },
      front(r, T, frame, mode) {
        const [sx, sy] = T([13, -6, 0])
        wing(r, [sx, sy, 3], pose(frame, mode), wingLook, false, 0.05)
        motes(r, frame, 5, (u, i) => {
          const [x, y] = T([-20 - i * 5, -16 + i * 5, 0])
          return [x - u * 26, y + Math.sin(u * 6 + i) * 3]
        }, (x, y, u) => sparkle(r, x, y, u < 0.4 ? 2 : 1, k.glow, k.white))
      },
    }
  }
  return plain
}
