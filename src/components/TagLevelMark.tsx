import { EgohexLogo } from '@/components/EgohexLogo'
import type { TagItemLevel } from '@/types/tagMeta'

/** 等级颜色取跆拳道腰带：白 → 黄 → 绿 → 黑 */
export const TAG_LEVEL_COLORS: Record<TagItemLevel, string> = {
  1: '#CFC8B6',
  2: '#D2AE3F',
  3: '#4E7A63',
  4: '#1D1D1D',
}

function hexToHsl(hex: string): [number, number, number] {
  const n = hex.replace('#', '')
  const r = parseInt(n.slice(0, 2), 16) / 255
  const g = parseInt(n.slice(2, 4), 16) / 255
  const b = parseInt(n.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l * 100]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
  else if (max === g) h = ((b - r) / d + 2) * 60
  else h = ((r - g) / d + 4) * 60
  return [h, s * 100, l * 100]
}

/** 用腰带色生成 9 个明暗面，保留 logo 的立体结构 */
function tintPalette(base: string): string[] {
  const [h, s, l] = hexToHsl(base)
  const offsets = [-20, 12, -6, -26, 8, -32, -16, -24, -10]
  return offsets.map((offset) => {
    const lightness = Math.min(94, Math.max(8, l + offset))
    const sat = base === '#CFC8B6' ? Math.min(22, s) : s
    return `hsl(${Math.round(h)} ${Math.round(sat)}% ${Math.round(lightness)}%)`
  })
}

export function tagLevelPalette(level: TagItemLevel): string[] {
  return tintPalette(TAG_LEVEL_COLORS[level])
}

export function TagLevelMark({
  level,
  size = 12,
  title,
}: {
  level: TagItemLevel
  size?: number
  title?: string
}) {
  return <EgohexLogo size={size} palette={tagLevelPalette(level)} title={title} />
}
