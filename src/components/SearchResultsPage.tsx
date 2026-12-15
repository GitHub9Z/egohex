'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { AnimatePresence, motion } from 'framer-motion'
import type { SearchContext } from '@/types/person'
import { findPeopleClient } from '@/api/findPeople'
import { inSearchScope } from '@/lib/searchScope'
import { searchPostsClient } from '@/api/searchPosts'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { ClientPost } from '@/types/post'
import type { FindPeopleResponse, Person, SearchTurn } from '@/types/person'
import { AgentInput } from '@/components/AgentInput'
import { BackButton } from '@/components/BackButton'
import { H5StackBack } from '@/components/H5StackBack'
import { AvatarImage } from './AvatarImage'
import { PersonSpotlightCard } from './PersonSpotlightCard'
import './SearchResultsPage.css'

type SearchResultsPageProps = {
  result: FindPeopleResponse
  onClose: () => void
  dmEligibleIds?: ReadonlySet<string>
  onOpenDm?: (peerId: string) => void
}

type ChatMessage = { role: 'user' | 'assistant'; text: string }

function answerText(users: number, posts: number): string {
  if (users > 0 && posts > 0) return `为您找到了以下 ${users} 位用户，相关博客 ${posts} 篇。`
  if (users > 0) return `为您找到了以下 ${users} 位用户。`
  if (posts > 0) return `未找到相关用户，但为您找到相关博客 ${posts} 篇。`
  return '未找到相关用户或博客。'
}

export function SearchResultsPage({ result, onClose, dmEligibleIds, onOpenDm }: SearchResultsPageProps) {
  const { m } = useLocale()
  const { user } = useAuth()
  const [selected, setSelected] = useState<Person | null>(null)
  const [portalReady, setPortalReady] = useState(false)
  const [onlyNetwork, setOnlyNetwork] = useState(false)
  const revision = useRef(0)
  const [liveResult, setLiveResult] = useState(result)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState(false)
  const [postHits, setPostHits] = useState<ClientPost[]>([])
  const router = useRouter()
  const h5Stack = useH5Stack()

  useEffect(() => { setPortalReady(true) }, [])
  useBodyScrollLock(true)

  useEffect(() => {
    const current = ++revision.current
    setPostHits([])
    setLiveResult(result)
    const userCount = result.matchedIds.length
    setMessages([
      ...(result.query ? [{ role: 'user' as const, text: result.query }] : []),
      { role: 'assistant' as const, text: answerText(userCount, 0) },
    ])
    if (result.query) {
      void searchPostsClient(result.query)
        .then((posts) => {
          if (revision.current !== current) return
          setPostHits(posts)
          setMessages((prev) => [...prev.filter((m) => m.role === 'user'), { role: 'assistant', text: answerText(userCount, posts.length) }])
        })
        .catch(() => {})
    }
  }, [result])

  const handleEscape = useCallback(() => {
    if (selected) setSelected(null)
    else onClose()
  }, [selected, onClose])
  useEscapeKey(true, handleEscape)

  const matches = useMemo(() => {
    const byId = new Map(liveResult.people.map((p) => [p.id, p]))
    return liveResult.matchedIds.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p))
  }, [liveResult])
  const visibleMatches = onlyNetwork ? matches.filter((p) => inSearchScope(p, 1)) : matches

  const refine = async (queryArg: string, context: SearchContext) => {
    const query = (queryArg ?? '').trim()
    if (!query || busy) return false
    const current = ++revision.current
    setBusy(true)
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: query }]
    setMessages(nextMessages)
    const history: SearchTurn[] = messages.map((m) => ({ role: m.role, text: m.text }))
    try {
      const [next, posts] = await Promise.all([
        findPeopleClient(query, context, history),
        searchPostsClient(query).catch(() => []),
      ])
      if (current !== revision.current) return false
      setLiveResult(next)
      setPostHits(posts)
      setMessages([...nextMessages, { role: 'assistant', text: answerText(next.matchedIds.length, posts.length) }])
      return true
    } catch (e) {
      if (current !== revision.current) return false
      setMessages([...nextMessages, { role: 'assistant', text: e instanceof Error ? e.message : '检索失败' }])
      return false
    } finally {
      if (current === revision.current) setBusy(false)
    }
  }

  const spotlightLayer = (
    <AnimatePresence>
      {selected ? (
        <motion.div
          className="spotlight-backdrop spotlight-backdrop--search-detail"
          data-h5-stack={h5Stack ? '' : undefined}
          initial={h5Stack ? { x: '100%' } : { opacity: 0 }}
          animate={h5Stack ? { x: 0 } : { opacity: 1 }}
          exit={h5Stack ? { x: '100%', transition: h5StackExitTransition } : { opacity: 0 }}
          transition={h5Stack ? h5StackEnterTransition : undefined}
          onClick={h5Stack ? undefined : () => setSelected(null)}
        >
          <PersonSpotlightCard
            person={selected}
            stackMode={h5Stack}
            onClose={() => setSelected(null)}
            canRequestDm={Boolean(user && selected.id !== user.id && (selected.source ?? 'local') === 'local')}
            dmAvailable={Boolean((selected.canDm || dmEligibleIds?.has(selected.id)) && onOpenDm)}
            onOpenDm={
              onOpenDm
                ? () => {
                    onOpenDm(selected.id)
                    setSelected(null)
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
        exit={h5Stack ? { x: '100%', transition: h5StackExitTransition } : { opacity: 0, y: 8 }}
        transition={h5Stack ? h5StackEnterTransition : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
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
          <h1 id="search-results-title" className="search-results__title">{m.searchResults.title}</h1>
        </header>

        <div className="search-results__scroll">
          <div className="search-results__chat" role="log" aria-live="polite">
            {messages.map((msg, i) => (
              <div key={i} className={`search-results__bubble search-results__bubble--${msg.role}`}>
                {msg.text}
              </div>
            ))}
          </div>

          <div className="search-results__filters" role="group" aria-label={m.searchResults.title}>
            <button type="button" className={`s-chip${onlyNetwork ? '' : ' is-active'}`} aria-pressed={!onlyNetwork} onClick={() => setOnlyNetwork(false)}>
              {m.searchResults.all}
            </button>
            <button type="button" className={`s-chip${onlyNetwork ? ' is-active' : ''}`} aria-pressed={onlyNetwork} onClick={() => setOnlyNetwork(true)}>
              {m.searchResults.networkOnly}
            </button>
          </div>

          {visibleMatches.length ? (
            <div className="search-results__people" aria-label={m.searchResults.matches(visibleMatches.length)}>
              {visibleMatches.map((person) => (
                <button key={person.id} type="button" className="search-results__person" onClick={() => router.push(`/u/${person.id}`)}>
                  <AvatarImage src={person.image} alt={person.name} className="search-results__avatar" />
                  <span className="search-results__person-name">{person.name}</span>
                  <span className="search-results__person-bio">{bioFirstLine(person.bio)}</span>
                  {person.degree != null ? <span className="search-results__person-meta">{m.searchResults.degree(person.degree)}</span> : null}
                </button>
              ))}
            </div>
          ) : (
            <p className="search-results__empty" role="status">{m.searchResults.empty}</p>
          )}

          {postHits.length ? (
            <section className="search-results__posts" aria-label="相关博客">
              <h2>相关博客</h2>
              <div className="search-results__post-strip">
                {postHits.slice(0, 8).map((post) => (
                  <Link key={post.id} href={`/p/${post.id}`} className="search-results__post">
                    <span className="search-results__post-type">{post.kind === 'find_people' ? '找人帖' : '博客'}</span>
                    <strong>{post.title || post.body.replace(/<[^>]+>/g, '').slice(0, 42)}</strong>
                    <span>{post.author.name} · {post.body.replace(/<[^>]+>/g, '').slice(0, 64)}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {liveResult.intent ? <p className="search-results__intent-note">理解：{liveResult.intent}</p> : null}
        </div>

        <AgentInput
          onSubmit={refine}
          busy={busy}
        />

      </motion.div>
      {spotlightLayer}
    </>
  )

  if (!portalReady) return null
  return createPortal(searchLayer, document.body)
}
