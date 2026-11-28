'use client'

import { useCallback, useMemo, useState } from 'react'
import { AppHeader } from './components/AppHeader'
import { UserProfileHub } from './components/UserProfileHub'
import { ImageSphere } from './components/ImageSphere'
import { AgentInput } from './components/AgentInput'
import { RecommendDock } from './components/RecommendDock'
import { findPeopleClient } from './api/findPeople'
import { runMockFlowSteps } from './lib/searchFlow'
import { buildRecommendations } from './lib/recommendations'
import { useAuth } from './context/AuthContext'
import { useLocale } from './context/LocaleContext'
import { MOCK_PEOPLE } from './data/people'
import type { Person, SearchContext, SearchFlowPhase } from './types/person'
import type { HubTab } from './types/profileHub'
import './App.css'

function App() {
  const { user } = useAuth()
  const { locale, m } = useLocale()
  const [people, setPeople] = useState<Person[]>(MOCK_PEOPLE)
  const [layoutSeed, setLayoutSeed] = useState(1)
  const [highlightIds, setHighlightIds] = useState<ReadonlySet<string>>(new Set())
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [intentLine, setIntentLine] = useState<string | null>(null)
  const [, setFlowPhase] = useState<SearchFlowPhase>('idle')
  const [isSearching, setIsSearching] = useState(false)
  const [openPersonId, setOpenPersonId] = useState<string | null>(null)
  const [recommendBatch, setRecommendBatch] = useState(0)
  const [profileHub, setProfileHub] = useState<{ open: boolean; tab: HubTab }>({
    open: false,
    tab: 'card',
  })

  const recommendSeed = `${user?.id ?? 'guest'}-${recommendBatch}-${locale}`

  const recommendItems = useMemo(
    () => buildRecommendations(recommendSeed, locale),
    [recommendSeed, locale],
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
      setIntentLine(null)
      setStatusMessage(null)

      await runMockFlowSteps((phase, label) => {
        setFlowPhase(phase)
        if (label) setStatusMessage(label)
      }, m.search.flow)

      try {
        const result = await findPeopleClient(query, context)
        setPeople(result.people.length > 0 ? result.people : MOCK_PEOPLE)
        setHighlightIds(new Set(result.matchedIds))
        setLayoutSeed((s) => s + 1)
        setIntentLine(result.intent ?? null)
        setStatusMessage(result.summary ?? result.message ?? m.search.done)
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

  const showRecommend = !intentLine && !isSearching

  return (
    <div className="app">
      <AppHeader
        onOpenProfileHub={(tab) => {
          if (tab !== 'settings' && !user) return
          setProfileHub({ open: true, tab })
        }}
      />
      <UserProfileHub
        open={profileHub.open && (profileHub.tab === 'settings' || Boolean(user))}
        initialTab={profileHub.tab}
        onClose={() => setProfileHub((s) => ({ ...s, open: false }))}
        onSelectPerson={handleRecommendSelect}
      />
      <div className="app-center">
        <p className="egohex-slogan">{m.slogan}</p>
        {intentLine && !isSearching ? (
          <p className="egohex-intent" role="status">
            {intentLine}
          </p>
        ) : null}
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
            onSelectPerson={handleRecommendSelect}
            recommendSeed={recommendSeed}
            onShuffle={() => setRecommendBatch((n) => n + 1)}
          />
          <div className="app-bottom">
            <AgentInput
              onSubmit={handleSearch}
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