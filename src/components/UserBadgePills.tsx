import type { UserBadge } from '@/types/userBadge'

type Props = {
  badges?: UserBadge[] | null
  className?: string
}

export function UserBadgePills({ badges, className }: Props) {
  if (!badges?.length) return null
  return (
    <span className={['user-badge-pills', className].filter(Boolean).join(' ')}>
      {badges.map((badge) => (
        <span
          key={badge.id}
          className="user-badge-pill"
          style={{
            color: badge.color,
            background: badge.background,
            borderColor: badge.border || `${badge.color}55`,
          }}
        >
          {badge.text}
        </span>
      ))}
    </span>
  )
}
