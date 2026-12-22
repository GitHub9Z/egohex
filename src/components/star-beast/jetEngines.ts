import type { Jet } from './jets'

// Each nozzle has a rhythm in simulation ticks, a pitch contour in semitones,
// and a physical wake. The sound and the bursts share the same beat.
type Wake = 'ribbon' | 'halo' | 'fork' | 'spray' | 'pulse' | 'whirl' | 'plasma' | 'shards'
const waves = ['sine', 'triangle', 'square', 'sawtooth'] as const
function engine(
  wake: Wake,
  wave: 0 | 1 | 2 | 3,
  hz: number,
  beat: number,
  notes: number[],
  width: number,
  cycles: number,
) {
  return { wake, wave: waves[wave], hz, beat, notes, width, cycles }
}
export const ENGINES = {
  crane: engine('ribbon', 0, 220, 19, [0, 7, 12, 7], 9, 2),
  lotus: engine('halo', 0, 262, 22, [0, 4, 7, 14], 11, 3),
  samurai: engine('fork', 3, 82, 11, [12, 0, -5, 0], 9, 5),
  peach: engine('pulse', 1, 294, 14, [0, 12, 7], 7, 4),
  clock: engine('whirl', 2, 165, 15, [0, 12, 0, 7], 8, 6),
  orca: engine('spray', 0, 98, 24, [0, 7, 19, 12], 12, 2),
  scarab: engine('shards', 3, 110, 10, [0, 5, 7, 5], 10, 4),
  pirate: engine('plasma', 3, 65, 25, [12, -5, 0], 10, 2),
  comet: engine('shards', 1, 247, 13, [0, 4, 11], 5, 5),
  cactus: engine('fork', 2, 147, 16, [7, 0, 12, 0], 13, 3),
  opera: engine('ribbon', 1, 330, 18, [0, 2, 7, 9, 7], 14, 3),
  cocoa: engine('spray', 1, 131, 17, [0, -5, 4, 0], 8, 3),
  medusa: engine('whirl', 0, 196, 16, [0, 3, 10, 15], 14, 4),
  magma: engine('plasma', 3, 55, 12, [0, 7, -5], 8, 5),
  pixel: engine('pulse', 2, 262, 8, [0, 12, 7, 19], 9, 7),
  moth: engine('ribbon', 0, 392, 13, [0, 3, 7, 10], 7, 5),
  clown: engine('spray', 2, 196, 10, [0, 12, 4, 16, 7], 15, 5),
  king: engine('whirl', 1, 196, 21, [0, 7, 12, 16], 11, 2),
  reed: engine('shards', 0, 349, 16, [12, 7, 2, 0], 7, 3),
  snow: engine('spray', 0, 440, 15, [0, 7, -5], 10, 6),
  slime: engine('pulse', 1, 110, 20, [0, 3, -7], 13, 2),
  puff: engine('halo', 0, 294, 10, [0, 5, 12], 6, 5),
  toad: engine('spray', 1, 82, 19, [7, -5, 7, 0], 14, 2),
  knight: engine('fork', 1, 147, 20, [0, 7, 12, 19], 5, 2),
  chick: engine('pulse', 0, 494, 12, [0, 4, 0, 7], 5, 3),
  owl: engine('halo', 1, 165, 26, [0, -5, 0, 3], 9, 2),
  alien: engine('plasma', 0, 370, 15, [0, 6, 12, -6], 12, 6),
  cassette: engine('whirl', 2, 220, 9, [0, 7, 10, 5], 6, 5),
  mummy: engine('halo', 3, 73, 21, [0, 1, 7, 6], 13, 4),
  swan: engine('ribbon', 0, 349, 23, [0, 4, 12, 11], 12, 1),
  radish: engine('shards', 2, 175, 11, [12, 0, 5], 12, 3),
  raccoon: engine('fork', 0, 247, 14, [0, 10, 3, 12], 10, 6),
  lion: engine('spray', 3, 98, 9, [0, 7, 0, 12], 13, 7),
  abyss: engine('ribbon', 0, 73, 24, [0, 3, 7, 14, 12], 10, 6),
  rally: engine('shards', 3, 92, 8, [0, 3, 5, 7], 4, 7),
  witch: engine('whirl', 0, 311, 17, [0, 7, 15, 10], 13, 5),
  melon: engine('spray', 1, 233, 14, [12, 7, 0, 4], 11, 4),
  tomb: engine('shards', 1, 123, 21, [0, 1, 4, 7], 9, 2),
  vinyl: engine('pulse', 2, 131, 10, [0, 7, 10, 12, 7], 12, 6),
  chef: engine('ribbon', 1, 175, 12, [0, 5, 9, 12], 6, 4),
  polar: engine('plasma', 1, 110, 13, [0, 7, 4, 7], 6, 3),
  solar: engine('plasma', 3, 82, 9, [0, 12, 7, 0, 4], 13, 4),
  flare: engine('fork', 2, 220, 12, [0, 12, -5, 7], 14, 4),
  steam: engine('halo', 1, 87, 27, [0, 12, 5], 14, 2),
  tide: engine('fork', 3, 175, 8, [12, 5, 0, 7], 12, 7),
  prism: engine('whirl', 1, 294, 11, [0, 7, 11, 14], 9, 3),
  kiln: engine('spray', 3, 73, 13, [7, 0, 3, -5], 9, 5),
  rescue: engine('pulse', 0, 330, 18, [0, 7, 0, 12], 9, 2),
  sprout: engine('pulse', 2, 196, 13, [0, 4, 7, 12], 6, 5),
  frost: engine('shards', 0, 466, 14, [0, 12, 7, 3], 13, 6),
  rainbow: engine('ribbon', 1, 262, 9, [0, 2, 4, 7, 9, 12], 12, 4),
  orbit: engine('whirl', 0, 147, 16, [0, 12, 19, 7], 15, 2),
  eclipse: engine('halo', 1, 196, 18, [0, 7, 14, 19], 15, 5),
  oxygen: engine('halo', 0, 392, 12, [0, 4, 12, 16], 7, 4),
  sunwing: engine('fork', 3, 165, 15, [0, 7, 12, 16], 7, 2),
  bloom: engine('spray', 0, 330, 22, [0, 4, 9, 7], 12, 3),
  soda: engine('halo', 2, 247, 8, [0, 7, 12, 10], 5, 7),
  nova: engine('plasma', 1, 247, 14, [0, 12, 19, 24], 5, 6),
  crystal: engine('shards', 1, 392, 15, [0, 7, 16, 12], 14, 5),
  bee: engine('pulse', 3, 196, 7, [0, 3, 0, 7], 5, 8),
  leaf: engine('whirl', 1, 262, 18, [0, 2, 7, 5], 12, 6),
  sonic: engine('halo', 3, 110, 10, [0, 7, 12, 7], 11, 6),
  lunar: engine('ribbon', 0, 247, 21, [0, 7, 10, 14], 13, 2),
  ink: engine('plasma', 2, 92, 16, [7, 3, 0, -5], 11, 3),
} satisfies Record<Jet, ReturnType<typeof engine>>

export function wake(
  skin: Jet,
  tick: number,
  power: number,
  draw: (x: number, y: number, w: number, h: number, color: number) => void,
) {
  const { wake: kind, beat, width, cycles } = ENGINES[skin]
  const clock = tick / beat
  const length = (23 + power * 41) * (1 + 0.08 * Math.cos(2 * Math.PI * clock))
  for (let i = 0; i < 36; i++) {
    const u = i / 36
    const a = 2 * Math.PI * (u * cycles - clock)
    const x = length * u,
      y = x * (0.18 + power * 0.19)
    const w = width * (u + 0.08) * (0.55 + 0.45 * power)
    const color = i < 5 ? 3 : Math.sin(a) > 0.3 ? 2 : i < 26 ? 1 : 0
    const size = i < 16 ? 3 : 2
    switch (kind) {
      case 'ribbon':
        draw(x, y + w * Math.sin(a * 0.5), 3, size, color)
        draw(x, y - w * Math.sin(a * 0.5), 2, 2, 1)
        break
      case 'halo': {
        const r = Math.round(w)
        if (Math.cos(a) > 0.8) {
          draw(x, y - r, 2, 2 * r + 1, color)
          draw(x - 2, y - r, 5, 2, 2)
          draw(x - 2, y + r, 5, 2, 2)
        }
        break
      }
      case 'fork':
        for (const d of [-1, 1]) draw(x, y + d * w * (0.8 + 0.26 * Math.sin(a)), 3, size, color)
        break
      case 'spray':
        for (let j = 0; j < 2; j++) {
          const f = ((i * 17 + j * 5) % 31) / 31
          if (Math.sin(a + j) > -0.1) draw(x, y + (f * 2 - 1) * w * 1.7, size, size, color)
        }
        break
      case 'pulse':
        if (Math.sin(a) > 0.1) draw(x, y - w / 2, 3, 1 + Math.round(w), color)
        break
      case 'whirl':
        for (const d of [-1, 1])
          draw(x, y + d * w * Math.cos(a), size, 1 + Math.round(1.4 + d * Math.sin(a)), d > 0 ? color : 1)
        break
      case 'plasma': {
        const r = Math.max(0, Math.round((1 - u) * width * (0.48 + 0.22 * Math.sin(a))))
        draw(x, y - r, 3, 2 * r + 1, i < 13 ? 1 : 0)
        if (r > 1) draw(x, y - 1, 3, 3, color)
        break
      }
      case 'shards':
        if (Math.cos(a) > 0) draw(x, y + Math.sign(Math.sin(i * 3)) * w, 6, 2, color)
        if (i % 3 === 0) draw(x, y, 4, 1, 2)
        break
    }
  }
}
