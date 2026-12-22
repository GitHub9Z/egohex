import type { Run } from '@/lib/jetRun'
import { SKILLS, activeSkill } from '@/lib/jetSkills'
import { treasure } from '@/lib/treasures'
import type { pilotArt } from './pilotArt'

const white = '#fffde1',
  amber = '#ffcf43',
  ink = '#211634'
export function runEffects(
  ctx: CanvasRenderingContext2D,
  { rect, glint, ring }: ReturnType<typeof pilotArt>,
) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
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
      if (s.hunt?.latest && t - s.hunt.found < 24)
        flare(x, y, t - s.hunt.found, treasure(s.hunt.latest).color, 16)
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
    flare(x, y, t - s.cast, c, 20)
    if (skill === 'drake') {
      for (let k = 0; k < 26; k++) {
        const py = y + 6 + Math.sin(t * 0.34 - k * 0.45) * k * 0.25
        const h = 2 + k * 0.37 + Math.sin(t + k) * 1.9
        rect(x + 22 + k * 5, py - h - 2, 7, 2 * h + 6, '#ff4b28b8')
        rect(x + 22 + k * 5, py - h, 6, 2 * h, amber)
        rect(x + 22 + k * 5, py - h * 0.4, 6, h * 0.8, white)
        if (k % 4 === 0) glint(x + 25 + k * 5, py + 14 * Math.sin(k + t * 0.17), amber)
      }
    } else if (skill === 'ray' || skill === 'gravity') {
      for (let k = 0; k < 36; k++) {
        const a = t * 0.09 + k * 0.66,
          r = skill === 'ray' ? 134 - ((k * 11 + t * 2) % 115) : 28 + (k % 3) * 12
        rect(
          x + r * Math.cos(a),
          y + r * Math.sin(a) * (skill === 'ray' ? 0.78 : 1.55),
          k % 2 ? 4 : 8,
          2,
          k % 3 ? c : white,
        )
      }
      if (skill === 'gravity')
        for (let k = 0; k < 12; k++) rect(x + Math.sin(k + t * 0.2) * 6, k * 20 + (t % 20), 2, 8, c)
    } else if (skill === 'mech') {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + t * 0.024,
          px = x + 46 * Math.cos(a),
          py = y + 46 * Math.sin(a)
        rect(px - 6, py - 4, 12, 9, ink)
        rect(px - 5, py - 3, 10, 6, c)
        rect(px - 4, py - 2, 7, 2, white)
      }
      ring(x, y, 43, c)
    } else if (skill === 'bike') {
      for (let j = -1; j <= 1; j += 2)
        for (let k = 0; k < 24; k++) {
          const py = y + j * (22 + Math.sin(k * 0.7 + t * 0.46) * 7)
          rect(x + 47 - k * 7, py, 8, 5, c)
          rect(x + 47 - k * 7, py + 1, 7, 2, white)
        }
    } else {
      for (let k = 0; k < 5; k++) {
        ctx.globalAlpha = 1 - k * 0.17
        const px = x - k * 18
        for (let j = 0; j < 18; j++) {
          const a = (j - 9) * 0.17
          rect(px + 32 * Math.cos(a), y + 35 * Math.sin(a), 4, 4, k % 2 ? c : '#f692ff')
        }
      }
      ctx.globalAlpha = 1
    }
  }
}
