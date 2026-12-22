import type { CSSProperties } from 'react'
import { EgohexLogo } from './EgohexLogo'
import { badgeAppearance, isFounderBadge, type UserBadge } from '@/types/userBadge'
import './UserBadgePills.css'

// Shape and highlights stay legible at the compact 12 px size. Both tones
// derive from the saved palette, including custom colors from the editor.
function Insignia({ text }: { text: string }) {
  const light = 'currentColor'
  const shade = 'var(--badge-accent)'
  let shape
  switch (text) {
    case '官方':
      shape = (
        <>
          <path
            d="M8 0 11 2 14 2.5 14.5 5 16 8 14.5 11 14 13.5 11 14 8 16 5 14 2 13.5 1.5 11 0 8 1.5 5 2 2.5 5 2Z"
            fill={shade}
          />
          <path d="M1 8 2 2.5 5 2 8 0 11 2 14 2.5 8 8Z" fill={light} />
          <path
            d="m4.4 8 2.4 2.4 4.9-5"
            fill="none"
            stroke="var(--badge-bg)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      )
      break
    case 'VIP':
      shape = (
        <>
          <path d="M0 3 4.7 7 8 1 11.3 7 16 3 14 12H2Z" fill={light} />
          <path d="m0 3 8 9H2Zm16 0-2 9H8ZM8 1v11l3.3-5Z" fill={shade} />
          <path d="M2 13h12v1.5H2z" fill={light} />
        </>
      )
      break
    case '早期用户':
      shape = (
        <>
          <path d="M7 10Q6 2 15 1q0 9-8 9Z" fill={light} />
          <path d="M7 10 15 1q0 9-8 9ZM7 12Q1 12 0 5q7 0 7 7" fill={shade} />
          <path d="M8 15q-1-4 2-9M8 14 3 8" stroke={light} strokeWidth="1.5" fill="none" />
        </>
      )
      break
    case '顾问':
      shape = (
        <>
          <circle cx="8" cy="8" r="6.9" fill="none" stroke={shade} strokeWidth="1.4" />
          <path d="M3 13 6.5 6.5 13 3 9.5 9.5Z" fill={light} />
          <path d="m3 13 3.5-6.5 3 3Z" fill={shade} />
        </>
      )
      break
    default:
      shape = (
        <>
          <path d="M8 0 15 5 8 16 1 5Z" fill={shade} />
          <path d="m8 0 7 5H1Zm0 16L5 5h6Z" fill={light} />
        </>
      )
  }
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      {shape}
    </svg>
  )
}

const gold = [
  '#edc47e',
  '#fff8d9',
  '#ffe6aa',
  '#bb853d',
  '#edbd72',
  '#b5813e',
  '#dba451',
  '#ca9143',
  '#f8d489',
]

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
      {badges.map((raw) => {
        const badge = badgeAppearance(raw)
        const founder = isFounderBadge(badge.text)
        return (
          <span
            key={badge.id}
            className={founder ? 'user-badge-pill user-badge-pill--founder' : 'user-badge-pill'}
            style={
              {
                '--badge-fg': badge.color,
                '--badge-bg': badge.background,
                '--badge-bd': badge.border || 'color-mix(in srgb, var(--badge-fg) 36%, transparent)',
              } as CSSProperties
            }
            data-badge={badge.text.trim()}
            title={badge.text}
          >
            {founder && (
              <span aria-hidden="true" className="user-badge-pill__emblem">
                <EgohexLogo size={14} palette={gold} title="" />
              </span>
            )}
            {!founder && <Insignia text={badge.text.trim()} />}
            <span>{badge.text}</span>
          </span>
        )
      })}
    </span>
  )
}
