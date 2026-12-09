'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  clearDmDeepLink,
  consumeAuthRequest,
  consumeMessagesAfterSetup,
  hubPath,
  HUB_DEEPLINK_EVENT,
  queueMessagesAfterSetup,
  queueProfileSetup,
  readDmDeepLink,
} from '@/lib/dmDeepLink'
import { AnimatePresence } from 'framer-motion'
import { AppHeader } from './components/AppHeader'
import { EgohexLogo } from './components/EgohexLogo'
import { UserProfileHub } from './components/UserProfileHub'
import { SphereSkeleton } from './components/home/HomeSkeletons'
import { ImageSphere } from './components/ImageSphere'
import { SearchResultsPage } from './components/SearchResultsPage'
import { SPHERE_MOCK_PEOPLE } from './data/sphereMock'
import { AgentInput } from './components/AgentInput'
import { RecommendDock } from './components/RecommendDock'
import { PhoneAuthPanel } from './components/PhoneAuthPanel'
import { findPeopleClient } from './api/findPeople'
import { fetchHomePeople } from './api/home'
import { runMockFlowSteps } from './lib/searchFlow'
import { buildRecommendations } from './lib/recommendations'
import { useH5Stack } from './hooks/useH5Stack'
import { useAuth } from './context/AuthContext'
import { useLocale } from './context/LocaleContext'
import type { FindPeopleResponse, Person, SearchContext, SearchFlowPhase } from './types/person'
import type { HubTab } from './types/profileHub'
import './App.css'

function App() {
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  const h5 = useH5Stack()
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
  const [hubEditing, setHubEditing] = useState(false)
  const hadUserRef = useRef(false)

  const overlayOpen =
    authOpen ||
    (!h5 && profileHub.open) ||
    (!h5 && profileSetupRequired) ||
    Boolean(searchResults)

  const refreshHome = useCallback(() => {
    void fetchHomePeople()
      .then(setHomePeople)
      .catch(() => setHomePeople([]))
      .finally(() => setHomeBootstrapping(false))
  }, [])

  useEffect(() => {
    refreshHome()
  }, [refreshHome, user?.id])

  const applyHubDeepLink = useCallback(() => {
    if (authLoading) return
    if (!user && consumeAuthRequest()) {
      setAuthOpen(true)
      return
    }
    const pending = readDmDeepLink()
    if (!user) {
      if (pending) setAuthOpen(true)
      return
    }
    if (!pending) return
    if (h5) {
      clearDmDeepLink()
      router.push(
        hubPath(pending.hub, {
          peer: pending.peer ?? undefined,
          edit: pending.edit,
        }),
      )
      return
    }
    if (pending.peer) setDmPeerId(pending.peer)
    setHubEditing(Boolean(pending.edit))
    setProfileHub({ open: true, tab: pending.hub })
    clearDmDeepLink()
  }, [authLoading, h5, router, user])

  // ?hub= / ?auth=（含底部 Tab 跳回首页）
  useEffect(() => {
    applyHubDeepLink()
    const onDeepLink = () => applyHubDeepLink()
    window.addEventListener(HUB_DEEPLINK_EVENT, onDeepLink)
    return () => window.removeEventListener(HUB_DEEPLINK_EVENT, onDeepLink)
  }, [applyHubDeepLink])

  useEffect(() => {
    if (h5) {
      setProfileHub({ open: false, tab: 'card' })
    }
  }, [h5])

  useEffect(() => {
    if (user) {
      hadUserRef.current = true
      return
    }
    if (!hadUserRef.current) return
    setProfileHub({ open: false, tab: 'card' })
    setDmPeerId(null)
    setProfileSetupRequired(false)
    setAuthOpen(false)
    setSearchResults(null)
    setOpenPersonId(null)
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
      const base = map.get(item.person.id)
      if (!base) {
        map.set(item.person.id, item.person)
        continue
      }
      map.set(item.person.id, {
        ...item.person,
        degree: base.degree ?? item.person.degree,
        pathNames: base.pathNames?.length ? base.pathNames : item.person.pathNames,
        canDm: base.canDm ?? item.person.canDm,
      })
    }
    return map
  }, [homePeople, recommendItems])

  const dmEligibleIds = useMemo(
    () => new Set(networkPeople.filter((p) => p.degree === 1).map((p) => p.id)),
    [networkPeople],
  )

  const handleSearch = useCallback(
    async (query: string, context: SearchContext) => {
      setOpenPersonId(null)
      setIsSearching(true)
      setSearchResults(null)
      setStatusMessage(null)

      await runMockFlowSteps((phase) => {
        setFlowPhase(phase)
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

  const handleRecommendSelect = useCallback(
    (personId: string) => {
      router.push(`/u/${personId}`)
    },
    [router],
  )

  const showHomeSkeleton = homeBootstrapping && homePeople.length === 0

  const showRecommend =
    !searchResults && !isSearching && (showHomeSkeleton || recommendItems.length > 0)

  return (
    <div className={`app${searchResults ? ' app--search-overlay' : ''}`}>
      {h5 ? (
        <header className="app-h5-head">
          <EgohexLogo size={20} />
          <h2>EgoHex</h2>
        </header>
      ) : (
      <AppHeader
        overlayOpen={overlayOpen}
        onOpenProfileHub={(tab) => {
          if (tab !== 'settings' && !user) {
            setAuthOpen(true)
            return
          }
          if (h5) {
            router.push(hubPath(tab))
            return
          }
          setProfileHub({ open: true, tab })
        }}
        onRequestSignIn={() => setAuthOpen(true)}
      />
      )}
      <PhoneAuthPanel
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onRegistered={() => {
          const pending = readDmDeepLink()
          if (pending?.peer) queueMessagesAfterSetup(pending.peer)
          if (h5) {
            queueProfileSetup()
            router.push('/me?setup=1')
            return
          }
          setProfileSetupRequired(true)
          setProfileHub({ open: true, tab: 'card' })
        }}
      />
      {!h5 ? (
      <UserProfileHub
        open={profileHub.open || profileSetupRequired}
        initialTab={profileHub.tab}
        networkPeople={networkPeople}
        initialDmPeerId={dmPeerId}
        onDmPeerConsumed={() => setDmPeerId(null)}
        profileSetupRequired={profileSetupRequired}
        onProfileSetupComplete={() => {
          setProfileSetupRequired(false)
          const peer = consumeMessagesAfterSetup()
          if (peer) {
            setDmPeerId(peer)
            setProfileHub({ open: true, tab: 'messages' })
          }
        }}
        initialEditing={hubEditing}
        onClose={() => {
          setHubEditing(false)
          setProfileHub((s) => ({ ...s, open: false }))
        }}
        onNetworkChanged={refreshHome}
        onSelectPerson={handleRecommendSelect}
        onOpenDm={(peerId) => {
          if (h5) {
            window.location.assign(hubPath('messages', { peer: peerId }))
            return
          }
          setDmPeerId(peerId)
          setProfileHub({ open: true, tab: 'messages' })
        }}
      />
      ) : null}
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
              if (h5) {
                window.location.assign(hubPath('messages', { peer: peerId }))
                return
              }
              setDmPeerId(peerId)
              setProfileHub({ open: true, tab: 'messages' })
            }}
          />
        ) : null}
      </AnimatePresence>
      <div className="app-center" aria-hidden={Boolean(searchResults)}>
        <p className="egohex-slogan">{m.slogan}</p>
        <div className="app-sphere-slot">
          {showHomeSkeleton ? (
            <section
              className={`image-sphere-section${isSearching ? ' is-searching' : ''}`}
              aria-busy="true"
              aria-label={user ? m.sphere.ariaNetwork : m.sphere.ariaPublic}
            >
              <SphereSkeleton />
            </section>
          ) : (
            <ImageSphere
              people={SPHERE_MOCK_PEOPLE}
              decorative
              ariaLabel={m.sphere.ariaPublic}
              autoRotate={!searchResults}
              layoutSeed={layoutSeed}
              dimmed={isSearching}
              hideSpotlight={Boolean(searchResults)}
              openPersonId={openPersonId}
              onOpenPersonConsumed={() => setOpenPersonId(null)}
              onSelectPerson={(personId) => router.push(`/u/${personId}`)}
              personOverrides={personOverrides}
              dmEligibleIds={dmEligibleIds}
              onOpenDm={(peerId) => {
                if (h5) {
                  router.push(hubPath('messages', { peer: peerId }))
                  return
                }
                setDmPeerId(peerId)
                setProfileHub({ open: true, tab: 'messages' })
              }}
              onNetworkRefresh={refreshHome}
              onRequireAuth={() => {
                setStatusMessage(m.agentInput.signInToSearch)
                setAuthOpen(true)
              }}
            />
          )}
        </div>
        <div className="app-input-stack">
          <RecommendDock
            active={showRecommend}
            loading={showHomeSkeleton}
            people={homePeople}
            onSelectPerson={handleRecommendSelect}
            recommendSeed={recommendSeed}
            onShuffle={() => setRecommendBatch((n) => n + 1)}
          />
          <div className="app-bottom">
            <AgentInput
              onSubmit={handleSearch}
              onRequireAuth={() => {
                setStatusMessage(m.agentInput.signInToSearch)
                setAuthOpen(true)
              }}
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
