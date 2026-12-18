'use client'

import Link from 'next/link'
import { Star } from 'lucide-react'
import type { PostLinkedEvent } from '@/types/events'
import { EVENT_TYPE_LABEL, eventDateParts } from '@/components/career/industryEventFormat'

/** 列表最多两条，详情展示全部 */
const LIST_LIMIT = 2

export function PostEventChips({
  events,
  full = false,
}: {
  events: PostLinkedEvent[]
  full?: boolean
}) {
  if (!events.length) return null
  const visible = full ? events : events.slice(0, LIST_LIMIT)
  const rest = full ? 0 : Math.max(0, events.length - visible.length)

  return (
    <div className="post-event-chips" aria-label="关联行业事件">
      {visible.map((event) => {
        const date = eventDateParts(event)
        return (
          <Link
            key={event.id}
            href={`/industry/events/${encodeURIComponent(event.id)}`}
            className="post-event-chip"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="post-event-chip__date" aria-hidden>
              <strong>{date.main}</strong>
              <small>{date.sub}</small>
            </span>
            <span className="post-event-chip__body">
              <span className="post-event-chip__meta">
                <b>{EVENT_TYPE_LABEL[event.eventType] ?? '事件'}</b>
                {event.role === 'first' ? (
                  <span className="post-event-chip__star">
                    <Star size={10} strokeWidth={2.2} aria-hidden />
                    Star
                  </span>
                ) : null}
              </span>
              <strong className="post-event-chip__title">{event.title}</strong>
            </span>
          </Link>
        )
      })}
      {rest > 0 ? (
        <span className="post-event-chip__more">另有 {rest} 个事件</span>
      ) : null}
    </div>
  )
}
