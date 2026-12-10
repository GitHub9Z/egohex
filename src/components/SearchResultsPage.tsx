import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { useNetworkPurchase } from '@/hooks/useNetworkPurchase'
import { canOfferNetworkPurchase } from '@/lib/networkPurchaseUi'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { FindPeopleResponse, Person } from '@/types/person'
import { EmptyState } from '@/components/EmptyState'
import { BackButton } from '@/components/BackButton'
import { H5StackBack } from '@/components/H5StackBack'
import { AvatarImage } from './AvatarImage'
import { PersonSpotlightCard } from './PersonSpotlightCard'
import './SearchResultsPage.css'

type SearchResultsPageProps = {
  result: FindPeopleResponse
  onClose: () => void
  onRequireAuth?: () => void
  onNetworkRefresh?: () => void
  dmEligibleIds?: ReadonlySet<string>
  onOpenDm?: (peerId: string) => void
}

export function SearchResultsPage({
  result,
  onClose,
  onRequireAuth,
  onNetworkRefresh,
  dmEligibleIds,
  onOpenDm,
}: SearchResultsPageProps) {
  const { m } = useLocale()
  const { user } = useAuth()
  const [selected, setSelected] = useState<Person | null>(null)
  const [portalReady, setPortalReady] = useState(false)
  const [onlyNetwork, setOnlyNetwork] = useState(false)
  const purchase = useNetworkPurchase(selected, user?.id, onNetworkRefresh)
  const router = useRouter()
  const h5Stack = useH5Stack()

  useEffect(() => {
    setPortalReady(true)
  }, [])

  useBodyScrollLock(true)

  const handleEscape = useCallback(() => {
    if (selected) setSelected(null)
    else onClose()
  }, [selected, onClose])

  useEscapeKey(true, handleEscape)

  const matches = useMemo(() => {
    const byId = new Map(result.people.map((p) => [p.id, p]))
    return result.matchedIds
      .map((id) => byId.get(id))
      .filter((p): p is Person => Boolean(p))
  }, [result])

  const visibleMatches = onlyNetwork ? matches.filter((p) => p.degree != null) : matches

  const spotlightLayer = (
    <AnimatePresence>
      {selected ? (
        <motion.div
          className="spotlight-backdrop spotlight-backdrop--search-detail"
          data-h5-stack={h5Stack ? '' : undefined}
          initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
          animate={h5Stack ? { x: 0 } : { opacity: 1 }}
          exit={
            h5Stack
              ? { x: '100%', transition: h5StackExitTransition }
              : { opacity: 0 }
          }
          transition={h5Stack ? h5StackEnterTransition : undefined}
          onClick={h5Stack ? undefined : () => setSelected(null)}
        >
          <PersonSpotlightCard
            person={selected}
            stackMode={h5Stack}
            onClose={() => setSelected(null)}
            canRequestDm={Boolean(user && selected.id !== user.id && (selected.source ?? 'local') === 'local')}
            dmAvailable={Boolean(
              (selected.canDm || dmEligibleIds?.has(selected.id) || purchase.completed) &&
                onOpenDm,
            )}
            onOpenDm={
              onOpenDm
                ? () => {
                    onOpenDm(selected.id)
                    setSelected(null)
                  }
                : undefined
            }
            purchase={
              canOfferNetworkPurchase(selected, user?.id)
                ? {
                    offer: true,
                    needLogin: !user,
                    quote: purchase.quote,
                    loading: purchase.loading,
                    paying: purchase.paying,
                    error: purchase.error,
                    completed: purchase.completed,
                    pathNames: purchase.pathNames,
                    onPay: () => void purchase.pay(),
                    onNeedLogin: onRequireAuth,
                  }
                : undefined
            }
          />
        </motion.div>
      ) : null}
    </AnimatePresence>
  )

  const searchLayer = (
    <>
      <motion.div
      className={`search-results${selected ? ' search-results--spotlight-open' : ''}`}
      data-h5-stack={h5Stack ? '' : undefined}
      initial={h5Stack ? { x: '100%' } : { opacity: 0, y: 12 }}
      animate={h5Stack ? { x: 0 } : { opacity: 1, y: 0 }}
      exit={
        h5Stack
          ? { x: '100%', transition: h5StackExitTransition }
          : { opacity: 0, y: 8 }
      }
      transition={
        h5Stack ? h5StackEnterTransition : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }
      }
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-results-title"
    >
      <header className={`search-results__head${h5Stack ? ' search-results__head--h5' : ''}`}>
        {h5Stack ? (
          <H5StackBack onClick={onClose} label={m.nav.back} />
        ) : (
          <BackButton onClick={onClose} label={m.nav.back} className="search-results__back" />
        )}
        <h1 id="search-results-title" className="search-results__title">
          {m.searchResults.title}
        </h1>
      </header>

      <div className="search-results__meta">
        {result.intent ? <p className="search-results__intent">{result.intent}</p> : null}
        {result.summary ? <p className="search-results__summary">{result.summary}</p> : null}
        {result.query ? (
          <p className="search-results__query">
            {m.searchResults.queryLabel}：{result.query}
          </p>
        ) : null}
      </div>

      <div className="search-results__filters" role="group" aria-label={m.searchResults.title}>
        <button
          type="button"
          className={`s-chip${onlyNetwork ? '' : ' is-active'}`}
          onClick={() => setOnlyNetwork(false)}
        >
          {m.searchResults.all}
        </button>
        <button
          type="button"
          className={`s-chip${onlyNetwork ? ' is-active' : ''}`}
          onClick={() => setOnlyNetwork(true)}
        >
          {m.searchResults.networkOnly}
        </button>
      </div>

      <div className="search-results__scroll">
        {visibleMatches.length === 0 ? (
          <EmptyState description={m.searchResults.empty} />
        ) : (
          <ul className="search-results__list" aria-label={m.searchResults.matches(matches.length)}>
            {visibleMatches.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  className="search-results__card"
                  onClick={() => router.push(`/u/${person.id}`)}
                >
                  <AvatarImage
                    src={person.image}
                    alt={person.name}
                    className="search-results__avatar"
                  />
                  <span className="search-results__body">
                    <span className="search-results__row">
                      <span className="search-results__name">{person.name}</span>
                      {person.matchScore != null ? (
                        <span className="search-results__score">
                          {m.searchResults.score} {Math.round(person.matchScore)}
                        </span>
                      ) : null}
                    </span>
                    <span className="search-results__bio">{bioFirstLine(person.bio)}</span>
                    {person.degree != null ? (
                      <span className="search-results__reason">
                        {m.searchResults.degree(person.degree)}
                        {person.matchReason ? ` · ${person.matchReason}` : ''}
                      </span>
                    ) : person.matchReason ? (
                      <span className="search-results__reason">{person.matchReason}</span>
                    ) : null}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      </motion.div>
      {spotlightLayer}
    </>
  )

  if (!portalReady) return null

  return createPortal(searchLayer, document.body)
}