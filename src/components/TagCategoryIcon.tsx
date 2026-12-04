import { Briefcase, Heart, Sparkles } from 'lucide-react'
import type { TagCategory } from '@/data/presetTags'

const ICONS: Record<TagCategory, typeof Briefcase> = {
  career: Briefcase,
  skill: Sparkles,
  hobby: Heart,
}

type TagCategoryIconProps = {
  category: TagCategory
  className?: string
  /** 供读屏；有则作为 img 替代文本 */
  label?: string
  size?: number
}

export function TagCategoryIcon({ category, className = '', label, size = 11 }: TagCategoryIconProps) {
  const Icon = ICONS[category]
  if (label) {
    return (
      <span className={className} role="img" aria-label={label}>
        <Icon size={size} strokeWidth={2} aria-hidden />
      </span>
    )
  }
  return <Icon className={className} size={size} strokeWidth={2} aria-hidden />
}