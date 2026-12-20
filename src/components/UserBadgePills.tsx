import type { CSSProperties } from 'react'
import { EgohexLogo } from './EgohexLogo'
import { badgeAppearance, isFounderBadge, type UserBadge } from '@/types/userBadge'
import './UserBadgePills.css'

const gold = ['#edc47e','#fff8d9','#ffe6aa','#bb853d','#edbd72','#b5813e','#dba451','#ca9143','#f8d489']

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
      {badges.map(raw => {
        const badge = badgeAppearance(raw)
        const founder = isFounderBadge(badge.text)
        return <span
          key={badge.id}
          className={founder ? 'user-badge-pill user-badge-pill--founder' : 'user-badge-pill'}
          style={
            {
              '--badge-fg': badge.color,
              '--badge-bg': badge.background,
              '--badge-bd': badge.border || 'color-mix(in srgb, var(--badge-fg) 36%, transparent)',
              color: badge.color,
            } as CSSProperties
          }
          title={badge.text}
        >
          {founder && <span aria-hidden="true" className="user-badge-pill__emblem">
            <EgohexLogo size={14} palette={gold} title="" />
          </span>}
          <span>{badge.text}</span>
        </span>
      })}
    </span>
  )
}
