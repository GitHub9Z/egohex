import type { CSSProperties } from 'react'
import type { UserBadge } from '@/types/userBadge'
import './UserBadgePills.css'

type Props = {
  badges?: UserBadge[] | null
  className?: string
  /** 博客卡片名字旁用更小一号 */
  compact?: boolean
}

export function UserBadgePills({ badges, className, compact }: Props) {
  if (!badges?.length) return null
  return (
    <span
      className={['user-badge-pills', compact ? 'user-badge-pills--compact' : '', className]
        .filter(Boolean)
        .join(' ')}
    >
      {badges.map((badge) => (
        <span
          key={badge.id}
          className="user-badge-pill"
          style={
            {
              '--badge-fg': badge.color,
              '--badge-bg': badge.background,
              '--badge-bd': badge.border || `${badge.color}66`,
              color: badge.color,
            } as CSSProperties
          }
          title={badge.text}
        >
          <span>{badge.text}</span>
        </span>
      ))}
    </span>
  )
}
