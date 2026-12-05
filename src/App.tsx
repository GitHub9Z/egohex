'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { AppHeader } from './components/AppHeader'
import { UserProfileHub } from './components/UserProfileHub'
import { SphereSkeleton } from './components/home/HomeSkeletons'
import { ImageSphere } from './components/ImageSphere'
import { SearchResultsPage } from './components/SearchResultsPage'
import { AgentInput } from './components/AgentInput'
import { RecommendDock } from './components/RecommendDock'
import { PhoneAuthPanel } from './components/PhoneAuthPanel'
import { findPeopleClient } from './api/findPeople'
import { fetchHomePeople } from './api/home'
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
  const [homePeople, setHomePeople] = useState<Person[]>([])
  const [homeBootstrapping, setHomeBootstrapping] = useState(true)
  const layoutSeed = 1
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
  const [profileSetupRequired, setProfileSetupRequired] = useState(false)
  const [dmPeerId, setDmPeerId] = useState<string | null>(null)

  const refreshHome = useCallback(() => {
    void fetchHomePeople()
      .then(setHomePeople)
      .catch(() => setHomePeople([]))
      .finally(() => setHomeBootstrapping(false))
  }, [])

  useEffect(() => {
    refreshHome()
  }, [refreshHome, user?.id])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('hub') !== 'messages') return
    const peer = params.get('peer')
    if (peer) setDmPeerId(peer)
    if (user) setProfileHub({ open: true, tab: 'messages' })
    window.history.replaceState({}, '', window.location.pathname)
  }, [user])

  const networkPeople = useMemo(
    () => homePeople.filter((p) => p.visibility !== 'public'),
    [homePeople],
  )

  const recommendSeed = `${user?.id ?? 'guest'}-${recommendBatch}-${locale}`

  const recommendItems = useMemo(
    () => buildRecommendations(homePeople, recommendSeed, locale),
    [homePeople, recommendSeed, locale],
  )

  const personOverrides = useMemo(() => {
    const map = new Map<string, Person>()
    for (const p of homePeople) {
      map.set(p.id, {
        ...p,
        source: p.source ?? 'local',
        canDm: p.canDm ?? p.degree === 1,
      })
    }
    for (const item of recommendItems) {
      map.set(item.person.id, item.person)
    }
    return map
  }, [homePeople, recommendItems])

  const dmEligibleIds = useMemo(
    () => new Set(networkPeople.filter((p) => p.degree === 1).map((p) => p.id)),
    [networkPeople],
  )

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
  }, [])

  const showRecommend =
    !searchResults && !isSearching && (homeBootstrapping || recommendItems.length > 0)

  return (
    <div className="app">
      <AppHeader
        onOpenProfileHub={(tab) => {
          if (!user) return
          setProfileHub({ open: true, tab })
        }}
        onRequestSignIn={() => setAuthOpen(true)}
      />
      <PhoneAuthPanel
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onRegistered={() => {
          setProfileSetupRequired(true)
          setProfileHub({ open: true, tab: 'card' })
        }}
      />
      <UserProfileHub
        open={(profileHub.open && Boolean(user)) || profileSetupRequired}
        initialTab={profileHub.tab}
        networkPeople={networkPeople}
        initialDmPeerId={dmPeerId}
        onDmPeerConsumed={() => setDmPeerId(null)}
        profileSetupRequired={profileSetupRequired}
        onProfileSetupComplete={() => setProfileSetupRequired(false)}
        onClose={() => setProfileHub((s) => ({ ...s, open: false }))}
        onSelectPerson={handleRecommendSelect}
        onOpenDm={(peerId) => {
          setDmPeerId(peerId)
          setProfileHub({ open: true, tab: 'messages' })
        }}
      />
      <AnimatePresence>
        {searchResults ? (
          <SearchResultsPage
            key="search-results"
            result={searchResults}
            onClose={() => setSearchResults(null)}
            onRequireAuth={() => setAuthOpen(true)}
            onNetworkRefresh={refreshHome}
            dmEligibleIds={dmEligibleIds}
            onOpenDm={(peerId) => {
              setDmPeerId(peerId)
              setProfileHub({ open: true, tab: 'messages' })
            }}
          />
        ) : null}
      </AnimatePresence>
      <div className="app-center" aria-hidden={Boolean(searchResults)}>
        <p className="egohex-slogan">{m.slogan}</p>
        <div className="app-sphere-slot">
          {homeBootstrapping ? (
            <section
              className={`image-sphere-section${isSearching ? ' is-searching' : ''}`}
              aria-busy="true"
              aria-label={user ? m.sphere.ariaNetwork : m.sphere.ariaPublic}
            >
              <SphereSkeleton />
            </section>
          ) : (
            <ImageSphere
              people={homePeople}
              ariaLabel={user ? m.sphere.ariaNetwork : m.sphere.ariaPublic}
              autoRotate={!isSearching}
              layoutSeed={layoutSeed}
              dimmed={isSearching}
              openPersonId={openPersonId}
              onOpenPersonConsumed={() => setOpenPersonId(null)}
              personOverrides={personOverrides}
              dmEligibleIds={dmEligibleIds}
              onOpenDm={(peerId) => {
                setDmPeerId(peerId)
                setProfileHub({ open: true, tab: 'messages' })
              }}
              onNetworkRefresh={refreshHome}
              onRequireAuth={() => setAuthOpen(true)}
            />
          )}
        </div>
        <div className="app-input-stack">
          <RecommendDock
            active={showRecommend}
            loading={homeBootstrapping}
            people={homePeople}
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
