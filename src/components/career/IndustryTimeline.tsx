'use client'

import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { StarMark } from '@/components/StarMark'
import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import { industryIdPath, industryNode } from '@/data/industryTaxonomy'
import type { IndustryEvent } from '@/types/events'
import {
  EVENT_TYPE_LABEL,
  eventDateParts,
  formatImpactMonths,
  formatImpactPct,
  impactArrow,
  impactDirection,
  viewerImpactMonths,
} from './industryEventFormat'
import './IndustryTimeline.css'

const COLLAPSED_COUNT = 3

/** currentMonths 是计入全部事件后的行业寿命，用来倒推每个事件发生前的寿命 */
export function IndustryTimeline({ industryId, currentMonths, refreshKey = 0 }: { industryId: string; currentMonths: number; refreshKey?: number }) {
  const [events, setEvents] = useState<IndustryEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!industryId) return
    let latest = 0
    const refresh = async () => {
      const request = ++latest
      try {
        const data = await api<{ events: IndustryEvent[] }>(`/api/industry/events?industryId=${encodeURIComponent(industryId)}`)
        if (request !== latest) return
        setEvents(data.events ?? [])
        setFailed(false)
      } catch {
        if (request === latest) setFailed(true)
      } finally {
        if (request === latest) setLoading(false)
      }
    }
    void refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh() }
    const timer = window.setInterval(onVisible, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      latest++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [industryId, retry, refreshKey])

  const visible = expanded ? events : events.slice(0, COLLAPSED_COUNT)
  /** 关联行业只展示，不参与寿命倒推。父行业命中多个子节点时也只按主行业上卷一次。 */
  const effectiveById = new Map<string, number>()
  for (const event of events) {
    if ((event.industryIds ?? [event.industryId]).includes(event.industryId) && industryIdPath(event.industryId).includes(industryId)) {
      effectiveById.set(event.id, viewerImpactMonths(industryId, event))
    }
  }
  const monthsBefore = new Map<string, number>()
  let after = currentMonths
  for (const event of events) {
    after -= effectiveById.get(event.id) ?? 0
    monthsBefore.set(event.id, after)
  }

  return (
    <section className="industry-timeline" aria-labelledby="industry-timeline-title">
      <div className="industry-timeline__head">
        <h2 id="industry-timeline-title">
          行业事件{!failed && !loading && events.length ? <em>{events.length}</em> : null}
        </h2>
        <Link href="/me/pet?tab=tasks" className="industry-timeline__mine">我的 <StarMark /></Link>
      </div>
      {loading ? (
        <p className="industry-timeline__empty">
          <Loader2 size={14} className="industry-timeline__spin" aria-hidden />加载中…
        </p>
      ) : failed ? (
        <button type="button" className="industry-timeline__more" onClick={() => setRetry(n => n + 1)}>
          事件加载失败，点击重试
        </button>
      ) : events.length === 0 ? (
        <p className="industry-timeline__empty">
          <span>还没有事件。发布描述行业新动态的博客，系统会自动提炼成事件，第一个发布的人获得 <StarMark />。</span>
        </p>
      ) : (
        <>
          <ol className="industry-timeline__list">
            {visible.map((event) => {
              const date = eventDateParts(event)
              const related = !effectiveById.has(event.id)
              const primary = industryNode(event.industryId)?.name ?? event.industryName
              const impact = effectiveById.get(event.id) ?? 0
              const dir = impactDirection(impact)
              const pct = formatImpactPct(impact, monthsBefore.get(event.id) ?? currentMonths)
              return (
                <li key={event.id} className="industry-event">
                  <Link href={`/industry/events/${encodeURIComponent(event.id)}`} className="industry-event__main">
                    <span className="industry-event__date">
                      <strong>{date.main}</strong>
                      <small>{date.sub}</small>
                    </span>
                    <span className="industry-event__dot" aria-hidden />
                    <span className="industry-event__body">
                      <strong>{event.title}</strong>
                      <span className="industry-event__meta">
                        <b>{EVENT_TYPE_LABEL[event.eventType] ?? '事件'}</b>
                        <span className="industry-event__meta-rest">
                          {event.industryId !== industryId && primary
                            ? `${related ? '主行业 ' : ''}${primary} · `
                            : ''}
                          {`${event.evidenceCount} 篇`}
                        </span>
                      </span>
                    </span>
                    <span
                      className="industry-event__impact"
                      data-trend={dir}
                      title={related ? '关联事件，仅计入主行业及其上级的寿命变化' : `对本行业寿命${impact > 0 ? '增加' : impact < 0 ? '减少' : '不变'} ${formatImpactMonths(impact)}`}
                    >
                      {related ? '相关' : impact ? `${impactArrow(impact)}${pct}` : '—'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
          {events.length > COLLAPSED_COUNT ? (
            <button type="button" className="industry-timeline__more" onClick={() => setExpanded((v) => !v)}>
              {expanded ? '收起' : `展开最近 ${events.length} 条`}
            </button>
          ) : null}
        </>
      )}
    </section>
  )
}
