'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { AppHeader } from './components/AppHeader'
import { UserProfileHub } from './components/UserProfileHub'
import { ImageSphere } from './components/ImageSphere'
import { SearchResultsPage } from './components/SearchResultsPage'
import { AgentInput } from './components/AgentInput'
import { RecommendDock } from './components/RecommendDock'
import { PhoneAuthPanel } from './components/PhoneAuthPanel'
import { findPeopleClient } from './api/findPeople'
import { fetchNetworkPeople } from './api/network'
import { runMockFlowSteps } from './lib/searchFlow'
import { buildRecommendations } from './lib/recommendations'
import { useAuth } from './context/AuthContext'
import { useLocale } from './context/LocaleContext'
import type { FindPeopleResponse, Person, SearchContext, SearchFlowPhase } from './types/person'
import type { HubTab } from './types/profileHub'
import './App.css'

function App() {
  const { user } = useAuth()
  const { locale, m } = useLocale()
  const [people, setPeople] = useState<Person[]>([])
  const layoutSeed = 1
  const [highlightIds, setHighlightIds] = useState<ReadonlySet<string>>(new Set())
  const [searchResults, setSearchResults] = useState<FindPeopleResponse | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [, setFlowPhase] = useState<SearchFlowPhase>('idle')
  const [isSearching, setIsSearching] = useState(false)
  const [openPersonId, setOpenPersonId] = useState<string | null>(null)
  const [recommendBatch, setRecommendBatch] = useState(0)
  const [profileHub, setProfileHub] = useState<{ open: boolean; tab: HubTab }>({
    open: false,
    tab: 'card',
  })
  const [authOpen, setAuthOpen] = useState(false)

  useEffect(() => {
    if (!user) {
      setPeople([])
      return
    }
    let active = true
    void fetchNetworkPeople()
      .then((list) => {
        if (active) setPeople(list)
      })
      .catch(() => {
        if (active) setPeople([])
      })
    return () => {
      active = false
    }
  }, [user?.id])

  const recommendSeed = `${user?.id ?? 'guest'}-${recommendBatch}-${locale}`

  const recommendItems = useMemo(
    () => buildRecommendations(people, recommendSeed, locale),
    [people, recommendSeed, locale],
  )

  const personOverrides = useMemo(() => {
    const map = new Map<string, Person>()
    for (const item of recommendItems) {
      map.set(item.person.id, item.person)
    }
    return map
  }, [recommendItems])

  const handleSearch = useCallback(
    async (query: string, context: SearchContext) => {
      setIsSearching(true)
      setSearchResults(null)
      setStatusMessage(null)

      await runMockFlowSteps((phase, label) => {
        setFlowPhase(phase)
        if (label) setStatusMessage(label)
      }, m.search.flow)

      try {
        const result = await findPeopleClient(query, context)
        setSearchResults(result)
        setStatusMessage(null)
        setFlowPhase('done')
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : m.search.failed)
        setFlowPhase('idle')
      } finally {
        setIsSearching(false)
      }
    },
    [m],
  )

  const handleRecommendSelect = useCallback((personId: string) => {
    setOpenPersonId(personId)
    setHighlightIds((prev) => {
      const next = new Set(prev)
      next.add(personId)
      return next
    })
  }, [])

  const showRecommend = !searchResults && !isSearching && recommendItems.length > 0

  return (
    <div className="app">
      <AppHeader
        onOpenProfileHub={(tab) => {
          if (!user) return
          setProfileHub({ open: true, tab })
        }}
        onRequestSignIn={() => setAuthOpen(true)}
      />
      <PhoneAuthPanel open={authOpen} onClose={() => setAuthOpen(false)} />
      <UserProfileHub
        open={profileHub.open && Boolean(user)}
        initialTab={profileHub.tab}
        networkPeople={people}
        onClose={() => setProfileHub((s) => ({ ...s, open: false }))}
        onSelectPerson={handleRecommendSelect}
      />
      <AnimatePresence>
        {searchResults ? (
          <SearchResultsPage
            key="search-results"
            result={searchResults}
            onClose={() => setSearchResults(null)}
          />
        ) : null}
      </AnimatePresence>
      <div className="app-center" aria-hidden={Boolean(searchResults)}>
        <p className="egohex-slogan">{m.slogan}</p>
        <div className="app-sphere-slot">
          <ImageSphere
            people={people}
            autoRotate={!isSearching}
            layoutSeed={layoutSeed}
            highlightIds={highlightIds}
            dimmed={isSearching}
            openPersonId={openPersonId}
            onOpenPersonConsumed={() => setOpenPersonId(null)}
            personOverrides={personOverrides}
          />
        </div>
        <div className="app-input-stack">
          <RecommendDock
            active={showRecommend}
            people={people}
            onSelectPerson={handleRecommendSelect}
            recommendSeed={recommendSeed}
            onShuffle={() => setRecommendBatch((n) => n + 1)}
          />
          <div className="app-bottom">
            <AgentInput
              onSubmit={handleSearch}
              onRequireAuth={() => setAuthOpen(true)}
              statusMessage={statusMessage}
              busy={isSearching}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
