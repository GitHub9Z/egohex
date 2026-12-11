'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUp, Loader2 } from 'lucide-react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { AnimatePresence, motion } from 'framer-motion'
import { findPeopleClient } from '@/api/findPeople'
import { searchPostsClient } from '@/api/searchPosts'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { ClientPost } from '@/types/post'
import type { FindPeopleResponse, Person, SearchTurn } from '@/types/person'
import { EmptyState } from '@/components/EmptyState'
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

export function SearchResultsPage({ result, onClose, dmEligibleIds, onOpenDm }: SearchResultsPageProps) {
  const { m } = useLocale()
  const { user } = useAuth()
  const [selected, setSelected] = useState<Person | null>(null)
  const [portalReady, setPortalReady] = useState(false)
  const [onlyNetwork, setOnlyNetwork] = useState(false)
  const [liveResult, setLiveResult] = useState(result)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [postHits, setPostHits] = useState<ClientPost[]>([])
  const router = useRouter()
  const h5Stack = useH5Stack()

  useEffect(() => { setPortalReady(true) }, [])
  useBodyScrollLock(true)

  useEffect(() => {
    setLiveResult(result)
    setMessages([
      ...(result.query ? [{ role: 'user' as const, text: result.query }] : []),
      { role: 'assistant' as const, text: result.summary || result.intent || '已按你的描述检索。' },
    ])
    if (result.query) void searchPostsClient(result.query).then(setPostHits).catch(() => setPostHits([]))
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
  const visibleMatches = onlyNetwork ? matches.filter((p) => p.degree != null) : matches

  const refine = async () => {
    const query = draft.trim()
    if (!query || busy) return
    setDraft('')
    setBusy(true)
    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: query }]
    setMessages(nextMessages)
    const history: SearchTurn[] = nextMessages.map((m) => ({ role: m.role, text: m.text }))
    try {
      const [next, posts] = await Promise.all([
        findPeopleClient(query, {}, history),
        searchPostsClient(query).catch(() => []),
      ])
      setLiveResult(next)
      setPostHits(posts)
      setMessages([...nextMessages, { role: 'assistant', text: next.summary || next.intent || '已重新检索。' }])
    } catch (e) {
      setMessages([...nextMessages, { role: 'assistant', text: e instanceof Error ? e.message : '检索失败' }])
    } finally {
      setBusy(false)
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
            <button type="button" className={`s-chip${onlyNetwork ? '' : ' is-active'}`} onClick={() => setOnlyNetwork(false)}>
              {m.searchResults.all}
            </button>
            <button type="button" className={`s-chip${onlyNetwork ? ' is-active' : ''}`} onClick={() => setOnlyNetwork(true)}>
              {m.searchResults.networkOnly}
            </button>
          </div>

          {visibleMatches.length === 0 ? (
            <EmptyState description={m.searchResults.empty} />
          ) : (
            <ul className="search-results__list" aria-label={m.searchResults.matches(matches.length)}>
              {visibleMatches.map((person) => (
                <li key={person.id}>
                  <button type="button" className="search-results__card" onClick={() => router.push(`/u/${person.id}`)}>
                    <AvatarImage src={person.image} alt={person.name} className="search-results__avatar" />
                    <span className="search-results__body">
                      <span className="search-results__row">
                        <span className="search-results__name">{person.name}</span>
                        {person.matchScore != null ? (
                          <span className="search-results__score">{m.searchResults.score} {Math.round(person.matchScore)}</span>
                        ) : null}
                      </span>
                      <span className="search-results__bio">{bioFirstLine(person.bio)}</span>
                      {person.degree != null ? (
                        <span className="search-results__reason">
                          {m.searchResults.degree(person.degree)}{person.matchReason ? ` · ${person.matchReason}` : ''}
                        </span>
                      ) : person.matchReason ? <span className="search-results__reason">{person.matchReason}</span> : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {postHits.length ? (
            <section className="search-results__posts" aria-label="相关帖子">
              <h2>相关帖子</h2>
              <div className="search-results__post-list">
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

        <form
          className="search-results__composer"
          onSubmit={(e) => {
            e.preventDefault()
            void refine()
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="补充或纠正：例如「不是销售，我要找技术负责人」"
            disabled={busy}
          />
          <button type="submit" aria-label="继续检索" disabled={busy || !draft.trim()}>
            {busy ? <Loader2 size={16} className="feed-pull__spin" /> : <ArrowUp size={17} />}
          </button>
        </form>
      </motion.div>
      {spotlightLayer}
    </>
  )

  if (!portalReady) return null
  return createPortal(searchLayer, document.body)
}
