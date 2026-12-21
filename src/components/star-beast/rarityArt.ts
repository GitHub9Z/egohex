import type { Rarity } from '@/lib/starBeast'

// Seven-row, forward-leaning arcade lettering shared by the shelf and 3D print.
const glyphs = {
  S: ['011111', '110000', '110000', '011110', '000011', '000011', '111110'],
  R: ['111110', '110011', '110011', '111110', '111100', '110110', '110011'],
  N: ['110011', '111011', '111011', '111111', '110111', '110111', '110011'],
}
const colors = {
  SSR: ['#492044', '#9f4014', '#ff8e11', '#ffdb26', '#fff3a7'],
  SR: ['#31184e', '#7127a3', '#b549ff', '#ec92ff', '#ffe2ff'],
  R: ['#1b2148', '#114d9c', '#25a1ff', '#68e8ff', '#cdfaff'],
  N: ['#21213e', '#4e4a73', '#9c98bc', '#c3c5db', '#fcfaff'],
}
export function rankArt(tier: Rarity) {
  const palette = colors[tier]
  const width = tier.length * 7 + 5
  const rows = Array.from({ length: 12 }, () => Array<number>(width).fill(-1))
  for (let i = 0; i < tier.length; i++) {
    const glyph = glyphs[tier[i] as keyof typeof glyphs]
    glyph.forEach((line, y) => {
      for (let j = 0; j < line.length; j++) {
        if (line[j] !== '1') continue
        const x = 2 + i * 7 + j + Math.floor((7 - y) / 3)
        for (let b = -1; b <= 3; b++)
          for (let a = -1; a <= 1; a++) {
            const shade = a === 0 && b === 0 ? (y === 0 ? 5 : y < 3 ? 4 : y < 5 ? 3 : 2) : a === 0 && b === 1 ? 1 : 0
            rows[y + 1 + b][x + a] = Math.max(rows[y + 1 + b][x + a], shade)
          }
      }
    })
  }
  const runs: { x: number; y: number; w: number; color: string }[] = []
  rows.forEach((row, y) => {
    for (let x = 0; x < width; ) {
      let end = x + 1
      while (end < width && row[end] === row[x]) end++
      if (row[x] >= 0) runs.push({ x, y, w: end - x, color: palette[row[x]] ?? '#fff' })
      x = end
    }
  })
  const paths = [...palette, '#fff'].map((color) => ({
    color,
    d: runs
      .filter((r) => r.color === color)
      .map((r) => 'M' + r.x + ' ' + r.y + 'h' + r.w + 'v1h-' + r.w + 'Z')
      .join(''),
  }))
  return { width, runs, paths }
}
export const RANKS = { SSR: rankArt('SSR'), SR: rankArt('SR'), R: rankArt('R'), N: rankArt('N') }
