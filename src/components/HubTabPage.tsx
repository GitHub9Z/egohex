'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { fetchHomePeople } from '@/api/home'
import { PhoneAuthPanel } from '@/components/PhoneAuthPanel'
import { HubTabRouteSkeleton } from '@/components/skeletons/PageSkeletons'
import { UserProfileHub } from '@/components/UserProfileHub'
import { useAuth } from '@/context/AuthContext'
import type { Person } from '@/types/person'
import type { HubTab } from '@/types/profileHub'
import {
  consumeMessagesAfterSetup,
  consumeProfileSetup,
  hubPath,
  peekProfileSetup,
} from '@/lib/dmDeepLink'

type HubTabPageProps = {
  tab: HubTab
  /** 直接进入编辑态（编辑资料独立页） */
  edit?: boolean
}

function HubTabPageInner({ tab, edit = false }: HubTabPageProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const [homePeople, setHomePeople] = useState<Person[]>([])
  const [peopleLoading, setPeopleLoading] = useState(true)
  const [authOpen, setAuthOpen] = useState(false)
  const [profileSetupRequired, setProfileSetupRequired] = useState(false)

  const queryTab = searchParams.get('tab') as HubTab | null
  const resolvedTab = tab === 'card' && queryTab === 'settings' ? 'settings' : tab
  const peer = resolvedTab === 'messages' ? searchParams.get('peer')?.trim() || null : null
  const initialEditing = edit || searchParams.get('edit') === '1'

  const refreshHome = useCallback(() => {
    setPeopleLoading(true)
    void fetchHomePeople()
      .then(setHomePeople)
      .catch(() => setHomePeople([]))
      .finally(() => setPeopleLoading(false))
  }, [])

  useEffect(() => {
    refreshHome()
  }, [refreshHome, user?.id])

  useEffect(() => {
    if (searchParams.get('setup') === '1' || peekProfileSetup()) {
      setProfileSetupRequired(true)
    }
  }, [searchParams])

  useEffect(() => {
    if (authLoading) return
    if (user || resolvedTab === 'settings') return
    setAuthOpen(true)
  }, [authLoading, user, resolvedTab])

  const networkPeople = useMemo(
    () => homePeople.filter((p) => p.visibility !== 'public'),
    [homePeople],
  )

  if (authLoading) return <HubTabRouteSkeleton tab={resolvedTab} />

  if (!user && resolvedTab !== 'settings') {
    return (
      <PhoneAuthPanel
        open={authOpen}
        onClose={() => {
          setAuthOpen(false)
          if (!user) router.push('/app')
        }}
        onRegistered={() => {
          setAuthOpen(false)
          refreshHome()
        }}
      />
    )
  }

  return (
    <UserProfileHub
      variant="page"
      open
      initialTab={profileSetupRequired ? 'card' : resolvedTab}
      networkPeople={networkPeople}
      networkBootstrapping={peopleLoading}
      initialDmPeerId={peer}
      initialEditing={initialEditing}
      profileSetupRequired={profileSetupRequired}
      onProfileSetupComplete={() => {
        setProfileSetupRequired(false)
        consumeProfileSetup()
        const afterPeer = consumeMessagesAfterSetup()
        if (afterPeer) {
          router.push(hubPath('messages', { peer: afterPeer }))
          return
        }
        router.replace('/me')
      }}
      onClose={() => router.push('/feed')}
      onNetworkChanged={refreshHome}
      onSelectPerson={(personId) => router.push(`/u/${personId}`)}
      onOpenDm={(peerId) => router.push(hubPath('messages', { peer: peerId }))}
    />
  )
}

export function HubTabPage(props: HubTabPageProps) {
  return (
    <Suspense fallback={<HubTabRouteSkeleton tab={props.tab} />}>
      <HubTabPageInner {...props} />
    </Suspense>
  )
}