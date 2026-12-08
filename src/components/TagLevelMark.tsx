import { EgohexLogo } from '@/components/EgohexLogo'
import type { TagItemLevel } from '@/types/tagMeta'

/** 等级用 logo 颜色区分：越深越高，最高一级用金色 */
export const TAG_LEVEL_COLORS: Record<TagItemLevel, string> = {
  1: '#9BC9B4',
  2: '#5FA68E',
  3: '#2C765C',
  4: '#C09A3E',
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
  return <EgohexLogo size={size} mono={TAG_LEVEL_COLORS[level]} title={title} />
}
