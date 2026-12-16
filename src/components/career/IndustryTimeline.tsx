'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import type { IndustryEvent, IndustryEventDetail } from '@/types/events'
import { AvatarImage } from '@/components/AvatarImage'
import './IndustryTimeline.css'

const TYPE_LABEL: Record<string, string> = {
  policy: '政策', technology: '技术', product: '产品', capital: '资本',
  organization: '组织', regulation: '监管', market: '市场', other: '事件',
}

function eventDateParts(event: IndustryEvent): { main: string; sub: string } {
  const [year, month, day] = event.eventDate.slice(0, 10).split('-')
  if (event.timePrecision === 'day') return { main: `${month}.${day}`, sub: year ?? '' }
  if (event.timePrecision === 'month') return { main: `${year}.${month}`, sub: '' }
  if (event.timePrecision === 'quarter') return { main: `${year}.${month}`, sub: 'Q' }
  if (event.timePrecision === 'year') return { main: year ?? '', sub: '' }
  return { main: `${month}.${day}`, sub: `${year} · 推断` }
}

export function IndustryTimeline({ industryId }: { industryId: string }) {
  const [events, setEvents] = useState<IndustryEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<IndustryEventDetail | null>(null)

  useEffect(() => {
    if (!industryId) return
    let active = true
    setLoading(true)
    setSelected(null)
    void api<{ events: IndustryEvent[] }>(`/api/industry/events?industryId=${encodeURIComponent(industryId)}`)
      .then((data) => { if (active) setEvents(data.events ?? []) })
      .catch(() => { if (active) setEvents([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [industryId])

  const openEvent = async (id: string) => {
    if (selected?.id === id) { setSelected(null); return }
    try {
      const data = await api<{ event: IndustryEventDetail }>(`/api/industry/events/${id}`)
      setSelected(data.event)
    } catch { /* keep list */ }
  }

  return (
    <section className="industry-timeline">
      <div className="industry-timeline__head">
        <span>行业事件时间轴</span>
        <Link href="/witnesses" className="industry-timeline__mine">我的见证{events.length ? ` · ${events.length}` : ''}</Link>
      </div>
      {loading ? <p className="industry-timeline__empty">加载事件…</p> : events.length === 0 ? (
        <p className="industry-timeline__empty">发布包含行业事件的博客，会自动沉淀到时间轴并生成行业见证。</p>
      ) : (
        <div className="industry-timeline__list">
          {events.map((event) => (
            <article key={event.id} className="industry-event">
              <button type="button" className="industry-event__main" onClick={() => void openEvent(event.id)}>
                <span className="industry-event__date">
                  <strong>{(() => { const p = eventDateParts(event); return p.main })()}</strong>
                  <small>{eventDateParts(event).sub}</small>
                </span>
                <span className="industry-event__dot" aria-hidden />
                <span className="industry-event__body">
                  <span className="industry-event__meta">
                    <b>{TYPE_LABEL[event.eventType] ?? '事件'}</b>
                    <span>行业见证 · {event.evidenceCount} 份证据</span>
                  </span>
                  <strong>{event.title}</strong>
                  <span className="industry-event__summary">{event.summary}</span>
                  {event.firstWitness ? (
                    <span className="industry-event__witness">
                      <AvatarImage src={event.firstWitness.image} alt="" className="industry-event__avatar" />
                      首发见证：{event.firstWitness.name}
                    </span>
                  ) : null}
                </span>
              </button>
              {selected?.id === event.id ? (
                <div className="industry-event__detail">
                  {selected.evidence.map((ev, i) => (
                    <div key={`${ev.postId}-${i}`} className="industry-event__evidence">
                      <b>{ev.role === 'first' ? '首发来源' : '补充来源'} · {ev.authorName}</b>
                      <p>{ev.quote}</p>
                    </div>
                  ))}
                  <span className="industry-event__influence">见证影响力 {selected.witnessInfluence}</span>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
