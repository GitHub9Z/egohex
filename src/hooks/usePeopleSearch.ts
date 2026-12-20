'use client'

import { createContext, useContext } from 'react'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import type { FindPeopleResponse, SearchTurn } from '@/types/person'
import type { ClientPost } from '@/types/post'

export type SearchScroll = { top: number; people: number; posts: number }

export type SearchSession = {
  id: string
  owner: string
  result: FindPeopleResponse
  posts: ClientPost[]
  messages: SearchTurn[]
  busy: boolean
  readScroll: () => SearchScroll | null
  saveScroll: (value: SearchScroll) => void
}

export const PeopleSearchContext = createContext<{
  sessions: SearchSession[]
  open: (result: FindPeopleResponse) => void
  refine: (session: SearchSession, query: string) => Promise<boolean>
} | null>(null)

export function usePeopleSearch() {
  const history = useContext(PeopleSearchContext)
  const id = useSearchParams().get('search')
  const owner = useAuth().user?.id
  if (!history) throw new Error('PeopleSearchProvider missing')
  const session = history.sessions.find(item => item.id === id && item.owner === owner)
  return { session, open: history.open, refine: (query: string) => session ? history.refine(session, query) : Promise.resolve(false) }
}
