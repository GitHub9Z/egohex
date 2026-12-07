'use client'

import { useLocale } from '@/context/LocaleContext'
import { hasAnyExtras } from '@/lib/profileExtras'
import type { ProfileExtras } from '@/types/profileExtras'

export function ProfileExtrasView({ extras }: { extras: ProfileExtras }) {
  const { m } = useLocale()
  const x = m.social.extras
  if (!hasAnyExtras(extras)) return null

  const rows: { label: string; content: React.ReactNode }[] = []
  if (extras.offer) rows.push({ label: x.offer, content: extras.offer })
  if (extras.focus) rows.push({ label: x.focus, content: extras.focus })
  if (extras.seeking) rows.push({ label: x.seeking, content: extras.seeking })
  if (extras.experiences.length) {
    rows.push({
      label: x.experience,
      content: (
        <ul className="extras-view__list">
          {extras.experiences.map((e, i) => (
            <li key={i}>
              {[e.title, e.company].filter(Boolean).join(' · ')}
              {e.years ? <span className="extras-view__sub"> {e.years}</span> : null}
            </li>
          ))}
        </ul>
      ),
    })
  }
  if (extras.education.length) {
    rows.push({
      label: x.education,
      content: (
        <ul className="extras-view__list">
          {extras.education.map((e, i) => (
            <li key={i}>
              {[e.school, e.major].filter(Boolean).join(' · ')}
              {e.years ? <span className="extras-view__sub"> {e.years}</span> : null}
            </li>
          ))}
        </ul>
      ),
    })
  }
  if (extras.links.length) {
    rows.push({
      label: x.links,
      content: (
        <div className="extras-view__links">
          {extras.links.map((l, i) =>
            l.type === 'wechat' ? (
              <span key={i} className="extras-view__link">
                {x.linkTypes.wechat}：{l.value}
              </span>
            ) : (
              <a key={i} className="extras-view__link" href={l.value} target="_blank" rel="noopener noreferrer nofollow">
                {x.linkTypes[l.type]}
              </a>
            ),
          )}
        </div>
      ),
    })
  }
  if (extras.languages.length) rows.push({ label: x.languages, content: extras.languages.join(' · ') })

  return (
    <div className="extras-view">
      {rows.map((r) => (
        <div key={r.label} className="extras-view__row">
          <span className="extras-view__label">{r.label}</span>
          <div>{r.content}</div>
        </div>
      ))}
    </div>
  )
}
