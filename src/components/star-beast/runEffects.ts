import type { Run } from '@/lib/jetRun'
import { SKILLS, activeSkill } from '@/lib/jetSkills'
import type { pilotArt } from './pilotArt'
const white = '#fffde1',
  amber = '#ffcf43',
  ink = '#211634'

// Deterministic noise for flicker that never touches the simulation.
function hash(n: number) {
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39)
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296
}

export function runEffects(
  ctx: CanvasRenderingContext2D,
  { rect, glint, ring }: ReturnType<typeof pilotArt>,
) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  // Opacity of the current skill layer: it flickers just before it ends.
  let level = 1
  // Fixed budgets. No per-frame emitter objects, gradients or full-screen filters.
  function flare(x: number, y: number, age: number, tint: string, n: number) {
    if (age < 0 || age >= 24) return
    ctx.globalAlpha = 1 - age / 24
    for (let j = 0; j < n; j++) {
      const a = (2 * Math.PI * j) / n,
        r = (10 + Math.sqrt(age) * 7) * (1 + (j % 3) * 0.21)
      const u = Math.cos(a),
        v = Math.sin(a)
      rect(x + r * u, y + r * v, 2, 3, white)
      rect(x + r * u * 0.85, y + r * v * 0.85, 4, 3, tint)
      if (j % 4 === 0) glint(x + r * u * 1.15, y + r * v * 1.15, white, 3)
    }
    ctx.globalAlpha = 1
  }
  // A line as a chain of square pixels, `step` apart.
  function seg(x0: number, y0: number, x1: number, y1: number, size: number, color: string, step = 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step))
    const h = size / 2
    for (let i = 0; i <= n; i++) rect(x0 + ((x1 - x0) * i) / n - h, y0 + ((y1 - y0) * i) / n - h, size, size, color)
  }
  // Jagged lightning between two points, re-struck every few ticks.
  const pts: number[] = []
  function bolt(x0: number, y0: number, x1: number, y1: number, seed: number, spread: number, color: string, core = white) {
    pts.length = 0
    pts.push(x0, y0, x1, y1)
    for (let level = 0; level < 3; level++) {
      for (let i = pts.length - 4; i >= 0; i -= 2) {
        const ax = pts[i],
          ay = pts[i + 1],
          bx = pts[i + 2],
          by = pts[i + 3]
        const dx = bx - ax,
          dy = by - ay,
          len = Math.hypot(dx, dy) || 1
        const off = (hash(seed * 977 + level * 131 + i) - 0.5) * len * spread
        pts.splice(i + 2, 0, (ax + bx) / 2 - (dy / len) * off, (ay + by) / 2 + (dx / len) * off)
      }
    }
    for (let i = 0; i + 3 < pts.length; i += 2) seg(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], 3, color, 3)
    for (let i = 0; i + 3 < pts.length; i += 2) seg(pts[i], pts[i + 1], pts[i + 2], pts[i + 3], 1, core, 2)
  }
  // Translucent bands round the screen edges in the skill colour.
  function vignette(width: number, color: string, alpha: number) {
    if (alpha <= 0) return
    ctx.globalAlpha = alpha * level
    rect(0, 0, width, 10, color)
    rect(0, 219, width, 10, color)
    ctx.globalAlpha = alpha * 0.55 * level
    rect(0, 10, width, 8, color)
    rect(0, 211, width, 8, color)
    ctx.globalAlpha = level
  }
  // The six ultimates. `life` runs 0 to 1 over the skill, `t` is the clock.
  function thunder(x: number, y: number, t: number, c: string, fade: number) {
    const strike = Math.floor(t / 3)
    // Crackling aura: arcs between points on an ellipse round the mount.
    for (let i = 0; i < 4; i++) {
      const a = hash(strike * 7 + i) * Math.PI * 2,
        b = a + 0.9 + hash(strike * 13 + i) * 1.6
      bolt(x + Math.cos(a) * 44, y + Math.sin(a) * 24, x + Math.cos(b) * 44, y + Math.sin(b) * 24, strike * 5 + i, 0.5, c)
    }
    // A lightning spear ahead of the nose, breaking the way open.
    bolt(x + 46, y + 2, x + 150 + 20 * hash(strike), y + (hash(strike + 9) - 0.5) * 26, strike, 0.32, c)
    if (fade > 0.5) bolt(x + 60, y - 4, x + 120, y - 30 + 20 * hash(strike + 3), strike + 77, 0.4, c)
    // Speed streaks.
    for (let j = 0; j < 14; j++) {
      const u = (t * 11 + j * 37) % 140
      rect(x - 40 - u, y - 26 + ((j * 23) % 52), 26 + (j % 3) * 10, j % 4 ? 1 : 2, j % 2 ? c : white)
    }
  }
  function vortex(x: number, y: number, t: number, c: string) {
    // Three spiral arms of wind turning inward, items riding them in.
    const cx = x + 24
    for (let arm = 0; arm < 3; arm++) {
      for (let j = 0; j < 16; j++) {
        const u = ((j / 16 + t * 0.012) % 1) ** 0.8
        const r = 20 + (1 - u) * 120
        const a = arm * 2.094 + u * 5.2 - t * 0.07
        const px = cx + Math.cos(a) * r,
          py = y + Math.sin(a) * r * 0.62
        const len = 4 + u * 10
        rect(px, py + 1, len, 2, '#1f7a6a')
        rect(px, py, len, 2, j % 3 ? c : white)
      }
    }
    // Two wind rings round the eye.
    for (const [r, spin] of [
      [30, 0.09],
      [46, -0.06],
    ])
      for (let j = 0; j < 22; j++) {
        if (j % 4 === 3) continue
        const a = (j * Math.PI) / 11 + t * spin
        rect(cx + Math.cos(a) * r, y + Math.sin(a) * r * 0.62, 3, 2, j % 2 ? c : white)
      }
    // Leaves swirling in.
    for (let j = 0; j < 10; j++) {
      const u = (j / 10 + t * 0.017) % 1
      const r = 24 + (1 - u) * 100,
        a = j * 1.7 - t * 0.09 + u * 4
      const px = cx + Math.cos(a) * r,
        py = y + Math.sin(a) * r * 0.62
      rect(px - 1, py - 1, 5, 4, ink)
      rect(px, py, 3, 2, j % 2 ? '#b6ff8a' : '#ffe58a')
    }
  }
  function inferno(x: number, y: number, t: number, fade: number) {
    // A roaring jet: four layers of flame, widening and flickering, embers off the top.
    const reach = 26 * (0.7 + 0.3 * fade)
    for (let k = 0; k < reach; k++) {
      const u = k / reach
      const px = x + 40 + k * 6
      const py = y + 4 + Math.sin(t * 0.34 - k * 0.45) * k * 0.22
      const h = 3 + Math.sqrt(u) * 13 + Math.sin(t * 0.9 + k * 1.7) * 2
      rect(px, py - h - 2, 7, 2 * h + 4, '#c8241ab0')
      rect(px, py - h * 0.8, 7, h * 1.6, '#ff6a1e')
      rect(px, py - h * 0.5, 7, h, amber)
      if (u < 0.75) rect(px, py - h * 0.22, 7, h * 0.44, white)
    }
    for (let j = 0; j < 16; j++) {
      const u = (t * 0.03 + j / 16) % 1
      const px = x + 50 + u * 160,
        py = y - 6 - u * 34 + Math.sin(j * 2.1 + t * 0.2) * 8
      rect(px, py, u < 0.5 ? 3 : 2, u < 0.5 ? 3 : 2, j % 3 ? amber : '#ff6a1e')
    }
    glint(x + 44, y + 3, white, 5 + Math.round(Math.sin(t * 0.7)))
  }
  function fortress(x: number, y: number, t: number, c: string) {
    // A turning hexagonal barrier: a translucent dome, bright facet edges,
    // a facet flashing in turn and boulders in orbit.
    const R = 50
    ctx.globalAlpha = 0.18 * level
    for (let j = -R * 0.86; j <= R * 0.86; j += 4) {
      const half = R - Math.abs(j) / 1.73
      rect(x - half, y + j, half * 2, 4, c)
    }
    ctx.globalAlpha = level
    for (const [r, spin, tone, w] of [
      [R, 0.012, c, 3],
      [R - 8, -0.018, white, 2],
    ] as [number, number, string, number][]) {
      for (let i = 0; i < 6; i++) {
        const a = t * spin + (i * Math.PI) / 3,
          b = a + Math.PI / 3
        seg(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.86, x + Math.cos(b) * r, y + Math.sin(b) * r * 0.86, w, tone, 3)
      }
    }
    const lit = Math.floor(t / 6) % 6
    const a = t * 0.012 + (lit * Math.PI) / 3
    ctx.globalAlpha = 0.5 * level
    for (let j = 0; j < 4; j++) {
      const u = (j + 1) / 5
      seg(x + Math.cos(a) * R * u, y + Math.sin(a) * R * 0.86 * u, x + Math.cos(a + 1.05) * R * u, y + Math.sin(a + 1.05) * R * 0.86 * u, 3, white, 4)
    }
    ctx.globalAlpha = level
    for (let k = 0; k < 6; k++) {
      const b = (k * Math.PI) / 3 + t * 0.03,
        px = x + 64 * Math.cos(b),
        py = y + 36 * Math.sin(b)
      rect(px - 6, py - 5, 13, 11, ink)
      rect(px - 5, py - 4, 11, 8, '#8a6a58')
      rect(px - 4, py - 4, 8, 3, '#c9a88c')
      rect(px + 2, py, 3, 3, c)
    }
  }
  function singularity(x: number, y: number, t: number, c: string) {
    // A black hole ahead of the pilot: a glowing halo, a tilted accretion
    // disc passing behind and in front of the dark core, matter spiralling in.
    const cx = x + 70,
      cy = y - 4
    ctx.globalAlpha = 0.22 * level
    for (let j = -20; j <= 20; j += 3) {
      const half = Math.sqrt(400 - j * j)
      rect(cx - half, cy + j, half * 2, 3, c)
    }
    ctx.globalAlpha = level
    const disc = (front: boolean) => {
      for (let j = 0; j < 54; j++) {
        const a = (j * Math.PI) / 27 + t * 0.12
        if (Math.sin(a) >= 0 !== front) continue
        for (const [r, tone] of [
          [27, '#ff8ad8'],
          [31, j % 2 ? c : white],
          [35, c],
        ] as [number, string][])
          rect(cx + Math.cos(a) * r - 1, cy + Math.sin(a) * r * 0.32, 3, 2, tone)
      }
    }
    disc(false)
    for (let j = -11; j <= 11; j++) {
      const half = Math.round(Math.sqrt(121 - j * j))
      rect(cx - half - 1, cy + j, half * 2 + 2, 1, c)
      rect(cx - half + 1, cy + j, half * 2 - 2, 1, '#07040f')
    }
    disc(true)
    for (let j = 0; j < 18; j++) {
      const u = (j / 18 + t * 0.02) % 1
      const r = 30 + (1 - u) * 120,
        a = j * 2.4 + u * 6 + t * 0.04
      rect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, u > 0.7 ? 2 : 3, 2, j % 2 ? c : white)
    }
  }
  function moonwalk(x: number, y: number, t: number, c: string) {
    // Crescent moons trail behind the pilot, a dashed portal turns round it.
    for (let k = 0; k < 4; k++) {
      const px = x - 34 - k * 26,
        py = y + Math.sin(t * 0.1 - k) * 6
      ctx.globalAlpha = (0.95 - k * 0.2) * level
      for (let j = 0; j < 16; j++) {
        const a = -1.6 + (j / 15) * 3.2
        const r = 15 - k
        rect(px + Math.cos(a) * r - 1, py + Math.sin(a) * r * 1.15 - 1, 3, 3, j % 4 ? c : white)
        if (j > 2 && j < 13) rect(px + Math.cos(a) * (r - 4), py + Math.sin(a) * (r - 4) * 1.15, 2, 2, '#f692ff')
      }
    }
    ctx.globalAlpha = level
    for (let j = 0; j < 30; j++) {
      if (j % 5 === 4) continue
      const a = (j * Math.PI) / 15 + t * 0.06
      rect(x + Math.cos(a) * 44 - 1, y + Math.sin(a) * 38 - 1, 3, 3, j % 2 ? c : white)
    }
    for (let j = 0; j < 8; j++) {
      const u = (t * 0.025 + j / 8) % 1
      glint(x - 20 - u * 130, y - 34 + ((j * 19) % 68), j % 2 ? c : white, u < 0.4 ? 3 : 2)
    }
  }
  return function special(s: Run, x: number, y: number, t: number, width: number) {
    const skill = activeSkill(s)
    if (!reduced) {
      const age = t - s.dealt
      if (s.handRank >= 2 && age >= 0 && age < 36) {
        const gold = s.handRank >= 4
        const tint = gold ? '#ffcc39' : '#f097ff'
        flare(x, y, age, tint, gold ? 24 : 16)
        for (let k = 0; k < 10; k++) {
          const dx = (k * 89 + age * 13) % (width + 80)
          for (const d of [-1, 1]) {
            const py = 113 + d * (102 - (k % 4) * 5)
            rect(width - dx, py, 60, 3, tint)
            rect(width - dx, py, 26, 2, white)
          }
        }
        for (let j = -1; j <= 1; j++) {
          const px = x + 42 + j * 13 + age * 0.9,
            py = y - 24 - 18 * Math.sin(age / 12) + 4 * Math.abs(j)
          rect(px - 1, py - 1, 12, 17, ink)
          rect(px, py, 10, 15, j === 0 ? white : tint)
          glint(px + 4, py + 7, j === 0 ? '#ff5367' : ink, 3)
        }
      }
      if (s.powered > 0) flare(x, y, t - s.powered, '#41fffc', 12)
      if (s.pickup !== s.dealt) flare(x, y, t - s.pickup, '#ff9dc1', 10)
      if (t - s.discarded < 18) {
        const u = t - s.discarded
        rect(x - u * 3, y + u * u * 0.18, 8, 11, '#ff6878')
        glint(x - u * 3 + 4, y + u * u * 0.18 + 5, white, 2)
      }
    }
    if (!skill) return
    const c = SKILLS[skill].color
    if (reduced) {
      ring(x, y, 41, c)
      return
    }
    const cast = t - s.cast
    const left = s.skillUntil - t
    // Ease in over the first frames, warn with a flicker before it ends.
    const fade = Math.min(1, cast / 10, left / 20)
    level = left < 45 && Math.floor(left / 4) % 2 ? 0.45 : 1
    ctx.globalAlpha = level
    flare(x, y, cast, c, 24)
    ctx.globalAlpha = level
    if (cast < 24) {
      ring(x, y, 20 + cast * 4, c)
      ring(x, y, 12 + cast * 3, white)
    }
    vignette(width, c, (cast < 16 ? 0.3 * (1 - cast / 16) : 0) + 0.08 * fade)
    if (skill === 'drake') inferno(x, y, t, fade)
    else if (skill === 'ray') vortex(x, y, t, c)
    else if (skill === 'gravity') singularity(x, y, t, c)
    else if (skill === 'mech') fortress(x, y, t, c)
    else if (skill === 'bike') thunder(x, y, t, c, fade)
    else moonwalk(x, y, t, c)
    level = 1
    ctx.globalAlpha = 1
  }
}
