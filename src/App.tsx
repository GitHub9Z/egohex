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
import { SPHERE_MOCK_PEOPLE } from './data/sphereMock'
import { SearchResultsPage } from './components/SearchResultsPage'
import { AgentInput } from './components/AgentInput'
import { RecommendDock } from './components/RecommendDock'
import { findPeopleClient } from './api/findPeople'
import { fetchHomePeople } from './api/home'
import { useH5Stack } from './hooks/useH5Stack'
import { useAuth } from './context/AuthContext'
import { usePeopleSearch } from './hooks/usePeopleSearch'
import { useLocale } from './context/LocaleContext'
import type { Person, SearchContext } from './types/person'
import type { HubTab } from './types/profileHub'
import './App.css'

const EMPTY_PEOPLE: Person[] = []

function App() {
  const router = useRouter()
  const { user, loading: authLoading, requestSignIn, authOpen } = useAuth()
  const h5 = useH5Stack()
  const { locale, m } = useLocale()
  const [home, setHome] = useState<{ owner?: string; people: Person[] }>()
  const owner = user?.id
  const homeRequest = useRef<AbortController | null>(null)
  const current = home?.owner === owner ? home : undefined
  const homePeople = current?.people ?? EMPTY_PEOPLE
  const { session: searchResults, open: openSearch, refine } = usePeopleSearch()
  const searchRevision = useRef(0)
  useEffect(() => () => { searchRevision.current++ }, [user?.id])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [recommendBatch, setRecommendBatch] = useState(0)
  const [profileHub, setProfileHub] = useState<{ open: boolean; tab: HubTab }>({
    open: false,
    tab: 'card',
  })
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
    if (authLoading) return
    homeRequest.current?.abort()
    const controller = new AbortController()
    homeRequest.current = controller
    void fetchHomePeople(controller.signal)
      .then(people => {
        if (!controller.signal.aborted) setHome({ owner, people })
      })
      .catch(() => {
        if (!controller.signal.aborted) setHome({ owner, people: [] })
      })
  }, [authLoading, owner])

  useEffect(() => {
    refreshHome()
    const onVisible = () => { if (owner && !document.hidden) refreshHome() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      homeRequest.current?.abort()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refreshHome, owner])

  const openSignIn = useCallback(() => {
    requestSignIn({
      deferWelcome: Boolean(readDmDeepLink()?.peer),
      onSuccess: (result) => {
        setStatusMessage(null)
        if (!result.isNewUser) return
        const pending = readDmDeepLink()
        if (pending?.peer) queueMessagesAfterSetup(pending.peer)
        if (h5) {
          queueProfileSetup()
          router.push('/me?setup=1')
          return
        }
        setProfileSetupRequired(true)
        setProfileHub({ open: true, tab: 'card' })
      },
    })
  }, [requestSignIn, h5, router])

  const applyHubDeepLink = useCallback(() => {
    if (authLoading) return
    if (!user && consumeAuthRequest()) {
      openSignIn()
      return
    }
    const pending = readDmDeepLink()
    if (!user) {
      if (pending) openSignIn()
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
  }, [authLoading, h5, router, user, openSignIn])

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
  }, [user])

  const networkPeople = useMemo(
    () => homePeople.filter((p) => p.visibility !== 'public'),
    [homePeople],
  )

  const recommendSeed = `${user?.id ?? 'guest'}-${recommendBatch}-${locale}`

  const dmEligibleIds = useMemo(
    () => new Set(networkPeople.filter((p) => p.degree === 1).map((p) => p.id)),
    [networkPeople],
  )

  const handleSearch = useCallback(
    async (query: string, _context: SearchContext) => {
      setIsSearching(true)
      const revision = ++searchRevision.current
      setStatusMessage(null)

      try {
        const result = await findPeopleClient(query)
        if (revision !== searchRevision.current) return false
        openSearch(result)
        setStatusMessage(null)
        return true
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : m.search.failed)
        return false
      } finally {
        setIsSearching(false)
      }
    },
    [m, openSearch],
  )

  const handleRecommendSelect = useCallback(
    (personId: string) => {
      router.push(`/u/${personId}`)
    },
    [router],
  )

  const showHomeSkeleton = authLoading || !current

  const showRecommend =
    !searchResults && !isSearching && (showHomeSkeleton || homePeople.length > 0)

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
            openSignIn()
            return
          }
          if (h5) {
            router.push(hubPath(tab))
            return
          }
          setProfileHub({ open: true, tab })
        }}
        onRequestSignIn={openSignIn}
      />
      )}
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
            key={searchResults.id}
            session={searchResults}
            onRefine={refine}
            onClose={() => router.back()}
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
              ariaLabel={m.sphere.ariaShowcase}
              autoRotate={!searchResults}
              dimmed={isSearching}
              hideSpotlight={Boolean(searchResults)}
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
                openSignIn()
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
