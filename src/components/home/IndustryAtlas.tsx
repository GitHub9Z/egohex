'use client'

import { ArrowUpRight, ChevronRight, LockKeyhole, Pin, PinOff, Search, UsersRound, X } from 'lucide-react'
import Link from 'next/link'
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { findPeopleClient } from '@/api/findPeople'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { usePeopleSearch } from '@/hooks/usePeopleSearch'
import { readAtlasIds, saveAtlasIds, useIndustryAtlas } from '@/hooks/useIndustryAtlas'
import { atlasGoal, atlasIndustries, featuredPins } from '@/lib/industryAtlas'
import { STAR_STAGES } from '@/lib/starRewards'
import { bioFirstLine } from '@/lib/bioDisplay'
import type { AtlasData, AtlasPeer } from '@/types/industryAtlas'
import { AvatarImage } from '../AvatarImage'
import { EmptyState } from '../EmptyState'
import { PageShell } from '../social/PageShell'
import { searchIndustries } from '../career/industrySearch'
import { industrySymbols } from './industrySymbols'
import { PinSymbols, PinArt } from './PinArt'
import './IndustryAtlas.css'

type Industry = (typeof atlasIndustries)[number]
type Collection = AtlasData & { fresh: string[] }

const byId = new Map(atlasIndustries.map(i => [i.industryId, i]))
const keywords = new Map(atlasIndustries.map(i => [
  i.industryId,
  [...i.keywords, ...(industrySymbols[i.industryId] ?? [])].filter((s): s is string => !!s),
]))

function label(item: Industry) {
  const names = industrySymbols[item.industryId]
  return item.name.length > 6 && !/^[\x20-\x7e]+$/.test(item.name) ? names?.[1] || names?.[0] || item.name : item.name
}

export function IndustryAtlasPage() {
  const { user, loading, requestSignIn } = useAuth()
  const { m } = useLocale()
  const { data, failed, retry } = useIndustryAtlas(user?.id)
  return (
    <PageShell title={m.atlas.title} backFallback="/me">
      {loading || (user && !data && !failed) ? <p className="s-empty" role="status">{m.atlas.loading}</p> : !user ? (
        <EmptyState description={m.atlas.signIn}>
          <button className="s-btn s-btn--primary" onClick={() => requestSignIn({ deferWelcome: true })}>{m.social.common.signIn}</button>
        </EmptyState>
      ) : failed || !data ? (
        <EmptyState description={m.social.common.loadFailed}>
          <button className="s-btn" onClick={retry}>{m.social.common.retry}</button>
        </EmptyState>
      ) : <IndustryAtlas key={data.userId} data={data} />}
    </PageShell>
  )
}

function IndustryAtlas({ data }: { data: Collection }) {
  const { m: { atlas: t } } = useLocale()
  const { userId, people, unlocked, fresh } = data
  const [preferred, setPreferred] = useState(() => readAtlasIds(userId, 'pins'))
  const [query, setQuery] = useState<string | null>(null)
  const [selected, select] = useState<Industry | null>(null)
  const [hovered, hover] = useState<Industry | null>(null)
  const featured = featuredPins(unlocked, preferred)
  const focus = hovered ?? byId.get(fresh[0] ?? featured[0] ?? unlocked[0]) ?? atlasIndustries[0]
  const groups = useMemo(() => {
    const map = new Map<string, AtlasPeer[]>()
    for (const peer of people) {
      const peers = map.get(peer.industryId) ?? []
      peers.push(peer)
      map.set(peer.industryId, peers)
    }
    return map
  }, [people])
  const matches = useMemo(() => {
    if (!query?.trim()) return null
    const hits = searchIndustries(query, atlasIndustries, id => keywords.get(id) ?? [], atlasIndustries.length)
    return new Set(hits.map(hit => hit.option.industryId))
  }, [query])

  function toggle(id: string) {
    if (!groups.has(id)) return
    const pins = featured.includes(id) ? featured.filter(pin => pin !== id) : [...featured.slice(0, 2), id]
    setPreferred(pins)
    saveAtlasIds(userId, 'pins', pins)
  }

  return (
    <div className="atlas-page">
      <PinSymbols />
      <section className="industry-atlas" aria-label={t.title}>
        <div className="atlas-top">
          {query === null ? <>
            <div className="atlas-score">
              {t.unlocked} <strong>{unlocked.length}</strong><span>/ {data.total}</span>
            </div>
            <span className="atlas-featured">{t.featured}</span>
            <button type="button" className="atlas-action" aria-label={t.filter} onClick={() => setQuery('')}>
              <Search size={17} />
            </button>
          </> : <>
            <label className="atlas-filter">
              <Search size={16} />
              <input autoFocus value={query} placeholder={t.placeholder} aria-label={t.filter}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') setQuery(null)
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && matches?.size) {
                    e.preventDefault()
                    e.stopPropagation()
                    e.currentTarget.blur()
                    select(byId.get([...matches][0])!)
                  }
                }} />
              {matches && <span role="status">{matches.size || t.empty}</span>}
            </label>
            <button type="button" className="atlas-action" onClick={() => setQuery(null)} aria-label={t.close}><X size={18} /></button>
          </>}
        </div>
        <div className="atlas-display" role="group" aria-label={t.featured}>
          {featured.length ? featured.map(id => {
            const item = byId.get(id)!
            return <button key={id} type="button" onClick={() => select(item)} aria-label={item.name} aria-haspopup="dialog">
              <PinArt id={id} />
              <span>{label(item)}</span>
            </button>
          }) : <span>{unlocked.length ? t.choose : t.start}</span>}
        </div>
        <div className="atlas-drawer" role="group" aria-label={t.all}>
          {atlasIndustries.map((item, i) => {
            const id = item.industryId
            const count = groups.get(id)?.length ?? 0
            const status = item.name + ' · ' + (count ? t.friends(count) : t.locked)
            const classes = ['atlas-item', count && 'lit', featured.includes(id) && 'shown',
              fresh.includes(id) && 'fresh', matches && (matches.has(id) ? 'found' : 'dim')]
            return <button key={id} type="button" data-industry={id}
              className={classes.filter(Boolean).join(' ')}
              aria-label={status} aria-haspopup="dialog" aria-current={focus === item || undefined}
              style={{ '--skew': ((i * 101) % 19 - 9) + 'deg' } as CSSProperties}
              onMouseEnter={() => hover(item)} onFocus={() => hover(item)} onClick={() => select(item)}>
              <PinArt id={id} lit={!!count} />
            </button>
          })}
        </div>
        <button className="atlas-inspect" type="button" onClick={() => select(focus)} aria-haspopup="dialog">
          <PinArt id={focus.industryId} />
          <span><b>{focus.name}</b>
            {groups.has(focus.industryId) ? t.friends(groups.get(focus.industryId)!.length) : t.locked}
          </span>
          <ChevronRight size={18} />
        </button>
      </section>
      <CollectionGoal data={data} select={select} />
      <Link className="atlas-rule" href="/me/pet?tab=tasks">{t.reward} <ChevronRight size={14} /></Link>
      {selected && <IndustryDetail key={selected.industryId} industry={selected}
        friends={groups.get(selected.industryId) ?? []} close={() => select(null)}
        pinAction={featured.includes(selected.industryId) ? t.unpin : featured.length === 3 ? t.replace : t.pin}
        toggle={() => toggle(selected.industryId)} />}
    </div>
  )
}

function CollectionGoal({ data, select }: { data: Collection; select: (item: Industry) => void }) {
  const { locale, m: { atlas: t } } = useLocale()
  const { fresh, unlocked } = data
  const goal = atlasGoal(unlocked, fresh)
  const count = data.lifetime ?? unlocked.length
  const target = STAR_STAGES.find(stage => stage.count > count)
  const ids = goal?.ids ?? fresh.slice(0, 3)
  return (
    <section className="atlas-goal" aria-live="polite">
      <div>
        <strong>
          {fresh.length > 0 && <span>{t.newPins(fresh.length)} </span>}
          {goal ? goal[locale] + ' · ' + (goal.ids.length - goal.missing.length) + '/' + goal.ids.length
            : !target ? t.allRewards : count ? t.lifetime(count, target.count) : t.first}
        </strong>
        {goal && goal.missing.length ? (
          <button type="button" className="atlas-next" onClick={() => select(byId.get(goal.missing[0])!)}>
            {t.goal} · {label(byId.get(goal.missing[0])!)} <ChevronRight size={15} />
          </button>
        ) : <small>{goal ? t.completed : !target ? t.current : count ? t.milestone(target.count - count, target.reward) : t.rule}</small>}
      </div>
      {ids.length > 0 && <div className="atlas-set">
        {ids.map(id => <button key={id} type="button" aria-label={byId.get(id)?.name} aria-haspopup="dialog"
          className={unlocked.includes(id) ? 'lit' : ''} onClick={() => select(byId.get(id)!)}>
          <PinArt id={id} lit={unlocked.includes(id)} />
        </button>)}
      </div>}
    </section>
  )
}

function IndustryDetail({ industry, friends, close, toggle, pinAction }: {
  industry: Industry; friends: AtlasPeer[]; close: () => void; toggle: () => void; pinAction: string
}) {
  const { m: { atlas: t, search } } = useLocale()
  const { open } = usePeopleSearch()
  const dialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  async function find() {
    if (busy) return
    setBusy(true)
    setError(false)
    try {
      const result = await findPeopleClient(t.query(industry.name))
      if (!dialog.current?.open) return
      close()
      open(result)
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="atlas-detail" aria-labelledby="atlas-detail-name"
      onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className="atlas-detail__inner">
        <header>
          <span className="pretty-pin"><PinArt id={industry.industryId} /></span>
          <div>
            <small>{industry.path.slice(0, -1).join(' / ') || t.title}</small>
            <h2 id="atlas-detail-name">{industry.name}</h2>
          </div>
          <button type="button" aria-label={t.close} onClick={close}><X size={20} /></button>
        </header>
        {friends.length ? <>
          <div className="detail-actions">
            <strong><UsersRound size={16} />{t.friends(friends.length)}</strong>
            <button className="pin-op" type="button" onClick={toggle}>
              {pinAction === t.unpin ? <PinOff size={15} /> : <Pin size={15} />}{pinAction}
            </button>
          </div>
          <ul>{friends.map(friend => (
            <li key={friend.id}>
              <Link href={'/u/' + encodeURIComponent(friend.id)} onClick={close}>
                <AvatarImage src={friend.image} alt="" />
                <span><b>{friend.name}</b><small>{bioFirstLine(friend.bio)}</small></span>
                <ArrowUpRight size={16} aria-hidden />
              </Link>
            </li>
          ))}</ul>
        </> : <>
          <strong className="is-locked"><LockKeyhole size={15} />{t.locked}</strong>
          <p>{t.hint}</p>
        </>}
        {error && <p role="alert">{search.failed}</p>}
        <button type="button" className="atlas-detail__find" disabled={busy} onClick={() => void find()}>
          <Search size={16} />{busy ? t.searching : t.find}
        </button>
      </div>
    </dialog>
  )
}
