import type { CSSProperties } from 'react'
import './Skeleton.css'

type SkeletonProps = {
  className?: string
  style?: CSSProperties
  /** 圆形（头像） */
  round?: boolean
}

export function Skeleton({ className = '', style, round = false }: SkeletonProps) {
  return (
    <span
      className={`skeleton${round ? ' skeleton--round' : ''}${className ? ` ${className}` : ''}`.trim()}
      style={style}
      aria-hidden
    />
  )
}

export function SkeletonLines({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton-lines">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          className="skeleton-lines__line"
          style={{ width: i === lines - 1 ? '72%' : '100%' }}
        />
      ))}
    </div>
  )
}