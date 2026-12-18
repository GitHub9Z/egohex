import { useMemo, useState } from 'react'
import { useLocale } from '@/context/LocaleContext'
import {
  buildRecommendations,
  filterRecommendations,
  getRecommendFilters,
} from '@/lib/recommendations'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { Person } from '@/types/person'
import type { RecommendFilter } from '@/types/recommend'
import { AvatarImage } from './AvatarImage'
import './RecommendPanel.css'

type RecommendPanelProps = {
  layout?: 'dock' | 'strip'
  disabled?: boolean
  people: Person[]
  recommendSeed: string
  onShuffle: () => void
  onSelectPerson: (personId: string) => void
}

export function RecommendPanel({
  layout = 'strip',
  disabled = false,
  people,
  recommendSeed,
  onShuffle,
  onSelectPerson,
}: RecommendPanelProps) {
  const { locale, m } = useLocale()
  const [filter, setFilter] = useState<RecommendFilter>('pick')

  const filters = useMemo(() => getRecommendFilters(locale), [locale])

  const allItems = useMemo(
    () => buildRecommendations(people, recommendSeed, locale),
    [people, recommendSeed, locale],
  )

  const visible = useMemo(() => filterRecommendations(allItems, filter), [allItems, filter])

  if (allItems.length === 0) return null

  return (
    <section
      className={`recommend-panel recommend-panel--${layout}${disabled ? ' is-disabled' : ''}`}
      aria-label={m.recommend.aria}
    >
      <div className="recommend-panel__toolbar">
        <div className="recommend-panel__tabs" role="tablist">
          {filters.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={filter === t.id}
              className={`recommend-panel__tab${filter === t.id ? ' is-active' : ''}`}
              onClick={() => setFilter(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button type="button" className="recommend-panel__shuffle" onClick={onShuffle}>
          {m.recommend.shuffle}
        </button>
      </div>

      <ul className="recommend-panel__list">
        {visible.map((item) => (
          <li key={`${recommendSeed}-${item.person.id}-${item.filter}`}>
            <button
              type="button"
              className="recommend-panel__card"
              title={layout === 'strip' ? item.reason : undefined}
              onClick={() => onSelectPerson(item.person.id)}
            >
              <AvatarImage
                src={item.person.image}
                alt={item.person.name}
                className="recommend-panel__avatar"
              />
              <span className="recommend-panel__body">
                <span className="recommend-panel__name">{item.person.name}</span>
                <span className="recommend-panel__role">{bioFirstLine(item.person.bio)}</span>
                <span className="recommend-panel__reason">{item.reason}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
