import { motion } from 'framer-motion'
import type { Person } from '../types/person'
import { buildPersonDisplay } from '../lib/personDisplay'
import { withPersonValue } from '../lib/personValue'
import { formatTotalValue } from '../types/value'
import { RelationPathGraph } from './RelationPathGraph'
import './PersonSpotlightCard.css'

type IntroState = 'idle' | 'pending' | 'approved'

type PersonSpotlightCardProps = {
  person: Person
  introState: IntroState
  onRequestIntro: () => void
  onClose: () => void
}

export function PersonSpotlightCard({
  person,
  introState,
  onRequestIntro,
  onClose,
}: PersonSpotlightCardProps) {
  const enriched = withPersonValue(person)
  const display = buildPersonDisplay(enriched)
  const value = enriched.value
  const score = enriched.matchScore ?? 0
  const isHighlighted = score >= 58

  return (
    <motion.article
      className="person-card"
      initial={{ opacity: 0, scale: 0.96, y: 14 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98, y: 8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      onClick={(e) => e.stopPropagation()}
    >
      <header className="person-card__hero">
        <div className="person-card__avatar-wrap">
          <img src={enriched.image} alt="" className="person-card__avatar" draggable={false} />
        </div>
        <div className="person-card__identity">
          <h2 className="person-card__name">{enriched.name}</h2>
          <p className="person-card__role">{enriched.role}</p>
          <p className="person-card__meta">
            <span>{display.location}</span>
            <span className="person-card__meta-dot" aria-hidden />
            <span>{display.provenance}</span>
          </p>
        </div>
      </header>

      {isHighlighted && enriched.matchScore != null ? (
        <section className="person-card__match" aria-label={`匹配度 ${enriched.matchScore}%`}>
          <div className="person-card__match-row">
            <span className="person-card__match-label">匹配</span>
            <span className="person-card__match-value">{enriched.matchScore}%</span>
          </div>
          <div className="person-card__meter">
            <motion.span
              className="person-card__meter-fill"
              initial={{ width: 0 }}
              animate={{ width: `${enriched.matchScore}%` }}
              transition={{ duration: 0.55, ease: 'easeOut' }}
            />
          </div>
          {enriched.matchReason ? (
            <p className="person-card__match-note">{enriched.matchReason}</p>
          ) : null}
        </section>
      ) : null}

      {value ? (
        <section className="person-card__value" aria-label="人脉与标签价值">
          <div className="person-card__value-total">
            <span className="person-card__value-label">总价值</span>
            <span className="person-card__value-number">{formatTotalValue(value.totalValue)}</span>
          </div>
          <div className="person-card__value-grid">
            <span>
              人脉 <strong>{value.networkQuality}</strong>
            </span>
            <span>
              标签 <strong>{value.tagLevelName}</strong>
            </span>
          </div>
        </section>
      ) : null}

      <section className="person-card__body">
        <p className="person-card__bio">{enriched.bio}</p>
        <ul className="person-card__tags" aria-label="标签">
          {display.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
        <p className="person-card__scene">{display.scene}</p>
      </section>

      {enriched.degree != null && enriched.pathNames && enriched.pathNames.length > 0 ? (
        <section className="person-card__graph" aria-label="关系图谱">
          <RelationPathGraph
            pathNames={enriched.pathNames}
            degree={enriched.degree}
            revealed={introState === 'approved'}
            targetImage={enriched.image}
          />
        </section>
      ) : enriched.degree != null ? (
        <p className="person-card__degree-only">{enriched.degree} 层关系</p>
      ) : null}

      {enriched.url ? (
        <a className="person-card__source" href={enriched.url} target="_blank" rel="noopener noreferrer">
          查看公开资料
        </a>
      ) : null}

      <footer className="person-card__footer">
        <button
          type="button"
          className="person-card__cta"
          disabled={introState !== 'idle'}
          onClick={onRequestIntro}
        >
          {introState === 'idle'
            ? '请求引荐'
            : introState === 'pending'
              ? '等待对方同意…'
              : '对方已同意'}
        </button>
        <button type="button" className="person-card__dismiss" onClick={onClose}>
          关闭
        </button>
      </footer>
    </motion.article>
  )
}