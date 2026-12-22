'use client'

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Pencil, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { useH5Stack } from '@/hooks/useH5Stack'
import { h5StackEnterTransition, h5StackExitTransition } from '@/lib/h5StackMotion'
import { AnimatePresence, motion } from 'framer-motion'
import type { SearchSession } from '@/hooks/usePeopleSearch'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { Person } from '@/types/person'
import { AgentInput } from '@/components/AgentInput'
import { BackButton } from '@/components/BackButton'
import { H5StackBack } from '@/components/H5StackBack'
import { AvatarImage } from './AvatarImage'
import { PersonSpotlightCard } from './PersonSpotlightCard'
import './SearchResultsPage.css'

type SearchResultsPageProps = {
  session: SearchSession
  onRefine: (query: string) => Promise<boolean>
  onClose: () => void
  dmEligibleIds?: ReadonlySet<string>
  onOpenDm?: (peerId: string) => void
}

function SearchConditions({ items, busy, submit }: {
  items: string[]
  busy: boolean
  submit: (query: string) => Promise<boolean>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const replace = (query: string) => submit(query ? '重新搜索 ' + query : '清空条件')
  if (draft !== null) {
    return (
      <form className="search-results__filters" onSubmit={async event => {
        event.preventDefault()
        if (!busy && await replace(draft.trim())) setDraft(null)
      }}>
        <input autoFocus aria-label="编辑搜索条件" value={draft} disabled={busy}
          onChange={event => setDraft(event.target.value)} placeholder="城市、领域、职业或人脉范围" />
        <button type="submit" disabled={busy}>{draft.trim() ? '搜索' : '清空'}</button>
        <button type="button" disabled={busy} onClick={() => setDraft(null)}>取消</button>
      </form>
    )
  }
  if (!items.length) return null
  return (
    <div className="search-results__filters" role="group" aria-label="当前搜索条件">
      {items.map((item, i) => (
        <button type="button" key={i} disabled={busy} aria-label={'移除条件 ' + item}
          onClick={() => void replace(items.filter((_, index) => index !== i).join('，'))}>
          <span>{item}</span><X size={13} aria-hidden />
        </button>
      ))}
      <button type="button" disabled={busy} onClick={() => setDraft(items.join('，'))}>
        <Pencil size={13} aria-hidden />编辑
      </button>
    </div>
  )
}

export function SearchResultsPage({ session, onRefine, onClose, dmEligibleIds, onOpenDm }: SearchResultsPageProps) {
  const { m } = useLocale()
  const { user } = useAuth()
  const [selected, setSelected] = useState<Person | null>(null)
  const { result: liveResult, messages, busy, posts: postHits, saveScroll } = session
  const [position] = useState(session.readScroll)
  const scrollRef = useRef<HTMLDivElement>(null)
  const lastMessageCount = useRef(messages.length)
  const router = useRouter()
  const h5Stack = useH5Stack()

  useBodyScrollLock(true)

  useLayoutEffect(() => {
    if (lastMessageCount.current === messages.length) return
    lastMessageCount.current = messages.length
    const scroll = scrollRef.current
    const latest = scroll?.querySelectorAll<HTMLElement>('.search-results__bubble--user')
    const bubble = latest?.item(latest.length - 1)
    if (scroll && bubble) {
      scroll.scrollTop += bubble.getBoundingClientRect().top - scroll.getBoundingClientRect().top
      scroll.querySelector('.search-results__people')?.scrollTo(0, 0)
      scroll.querySelector('.search-results__post-strip')?.scrollTo(0, 0)
    }
  }, [messages.length])

  useLayoutEffect(() => {
    const scroll = scrollRef.current
    if (!scroll) return
    // 博客可能在首屏之后才加载，离开时从当前结果区取两条横向列表。
    const people = () => scroll.querySelector('.search-results__people')
    const posts = () => scroll.querySelector('.search-results__post-strip')
    // 移动端导航与「最近搜索」先后改变可用高度，直到用户操作前都按保存位置对齐。
    const panel = scroll.parentElement
    const restore = () => {
      if (!position) return
      people()?.scrollTo(position.people, 0)
      posts()?.scrollTo(position.posts, 0)
      scroll.scrollTop = position.top
    }
    const observer = new ResizeObserver(restore)
    const stopRestoring = () => observer.disconnect()
    const gestures = ['pointerdown', 'wheel', 'keydown']
    if (position) {
      observer.observe(scroll)
      restore()
      for (const event of gestures) panel?.addEventListener(event, stopRestoring, { passive: true })
    }
    return () => {
      observer.disconnect()
      for (const event of gestures) panel?.removeEventListener(event, stopRestoring)
      saveScroll({
        top: scroll.scrollTop,
        people: people()?.scrollLeft ?? 0,
        posts: posts()?.scrollLeft ?? 0,
      })
    }
  }, [position, saveScroll])

  const handleEscape = useCallback(() => {
    if (selected) setSelected(null)
    else onClose()
  }, [selected, onClose])
  useEscapeKey(true, handleEscape)

  const matches = useMemo(() => {
    const byId = new Map(liveResult.people.map((p) => [p.id, p]))
    return liveResult.matchedIds.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p))
  }, [liveResult])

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
        initial={position ? false : h5Stack ? { x: '100%' } : { opacity: 0, y: 12 }}
        animate={{ x: 0, opacity: 1, y: 0 }}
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

        <div className="search-results__scroll" ref={scrollRef}>
          <div className="search-results__chat" role="log" aria-live="polite">
            {messages.map((msg, i) => (
              <div key={i} className={`search-results__bubble search-results__bubble--${msg.role}`}>
                {msg.text}
              </div>
            ))}
          </div>

          <SearchConditions items={liveResult.conditions ?? []} busy={busy} submit={onRefine} />
          {matches.length ? (
            <div className="search-results__people" aria-label={m.searchResults.matches(matches.length)}>
              {matches.map((person) => (
                <button key={person.id} type="button" className="search-results__person" onClick={() => router.push(`/u/${person.id}`)}>
                  <AvatarImage src={person.image} alt={person.name} className="search-results__avatar" />
                  <span className="search-results__person-name">{person.name}</span>
                  <span className="search-results__person-bio">{bioFirstLine(person.bio)}</span>
                  {person.degree != null ? <span className="search-results__person-meta">{m.searchResults.degree(person.degree)}</span> : null}
                </button>
              ))}
            </div>
          ) : liveResult.conditions?.length === 0 ? null : (
            <p className="search-results__empty" role="status">{m.searchResults.empty}</p>
          )}

          {postHits.length ? (
            <section className="search-results__posts" aria-label="相关博客">
              <h2>相关博客</h2>
              <div className="search-results__post-strip">
                {postHits.map((post) => (
                  <Link key={post.id} href={`/p/${post.id}`} className="search-results__post">
                    <span className="search-results__post-type">{post.kind === 'find_people' ? '找人帖' : '博客'}</span>
                    <strong>{post.title || post.body.replace(/<[^>]+>/g, '').slice(0, 42)}</strong>
                    <span>{post.author.name} · {post.body.replace(/<[^>]+>/g, '').slice(0, 64)}</span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {!liveResult.conditions && liveResult.intent ? <p className="search-results__intent-note">{liveResult.intent}</p> : null}
        </div>

        <AgentInput
          onSubmit={onRefine}
          busy={busy}
        />

      </motion.div>
      {spotlightLayer}
    </>
  )

  if (typeof document === 'undefined') return null
  return createPortal(searchLayer, document.body)
}
