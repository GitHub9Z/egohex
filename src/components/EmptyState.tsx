'use client'

import type { ReactNode } from 'react'
import { EgohexLogo } from '@/components/EgohexLogo'
import './EmptyState.css'

export type EmptyStateProps = {
  /** 主文案；若只有一行可只传 description */
  title?: string
  description?: ReactNode
  children?: ReactNode
  className?: string
  /** 嵌入列表/Inbox 等较窄区域 */
  compact?: boolean
  /** 白卡片容器（与原 s-empty s-card 一致） */
  inCard?: boolean
}

export function EmptyState({
  title,
  description,
  children,
  className = '',
  compact = false,
  inCard = false,
}: EmptyStateProps) {
  return (
    <div
      className={`eh-empty${inCard ? ' eh-empty--card' : ''}${compact ? ' eh-empty--compact' : ''}${
        className ? ` ${className}` : ''
      }`.trim()}
      role="status"
    >
      <span className="eh-empty__logo-wrap" aria-hidden>
        <EgohexLogo size={compact ? 40 : 52} />
      </span>
      {title && description ? (
        <>
          <p className="eh-empty__title">{title}</p>
          <p className="eh-empty__desc">{description}</p>
        </>
      ) : title || description ? (
        <p className="eh-empty__desc eh-empty__desc--solo">{description ?? title}</p>
      ) : null}
      {children ? <div className="eh-empty__actions">{children}</div> : null}
    </div>
  )
}
