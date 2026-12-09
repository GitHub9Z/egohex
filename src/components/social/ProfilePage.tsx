'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { MoreHorizontal, Plus } from 'lucide-react'
import { fetchFeed, fetchProfile, followUser, removeFriend, setBlocked } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { track } from '@/lib/analytics'
import { fetchFriendQuote, sendFriendRequest } from '@/api/friendRequests'
import { openDmWith } from '@/lib/dmDeepLink'
import { ECoinDisplay } from '@/components/ECoinDisplay'
import { ECoinMark } from '@/components/ECoinMark'
import { UserCardTagGroups } from '@/components/UserCardTagGroups'
import { UserRegionDisplay } from '@/components/UserRegionDisplay'
import { useAuth } from '@/context/AuthContext'
import { useNetworkPurchase } from '@/hooks/useNetworkPurchase'
import { useToast } from '@/components/Toast'
import { ConfirmPrompt } from '@/components/ConfirmPrompt'
import { useLocale } from '@/context/LocaleContext'
import { defaultTagGroups, TAG_CATEGORIES } from '@/data/presetTags'
import { formatDate } from '@/lib/socialFormat'
import { ApiError } from '@/api/http'
import { syncTagMeta } from '@/lib/tagMeta'
import { regionFromPerson } from '@/lib/userRegion'
import { isVerifiedTag, tagMetaKey } from '@/types/tagMeta'
import type { ClientPost, PostType } from '@/types/post'
import type { ProfileView } from '@/types/profileView'
import { FollowListSheet } from './FollowListSheet'
import { EmptyState } from '@/components/EmptyState'
import { ProfilePageSkeleton } from '@/components/skeletons/PageSkeletons'
import { PageShell } from './PageShell'
import { PostList } from './PostList'
import { ProfileExtrasView } from './ProfileExtrasView'
import '@/styles/ecoin.css'

type Tab = 'posts' | 'services' | 'verified'

export function ProfilePage({ userId }: { userId: string }) {
  const { user, loading: authLoading } = useAuth()
  const { locale, m } = useLocale()
  const { toast } = useToast()
  const s = m.social

  const [view, setView] = useState<ProfileView | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [authRequired, setAuthRequired] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('posts')
  const [typeFilter, setTypeFilter] = useState<PostType | 'all'>('all')
  const [posts, setPosts] = useState<ClientPost[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loadingPosts, setLoadingPosts] = useState(false)
  const [postsError, setPostsError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [listKind, setListKind] = useState<'followers' | 'following' | null>(null)
  const [valueOpen, setValueOpen] = useState(false)
  const [friendState, setFriendState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [connectOpen, setConnectOpen] = useState(false)
  const [paidQuote, setPaidQuote] = useState<number | null>(null)

  const loadProfile = useCallback(async () => {
    try {
      setView(await fetchProfile(userId))
      setNotFound(false)
      setAuthRequired(false)
      setLoadError(null)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setAuthRequired(true)
        setNotFound(false)
      } else if (e instanceof ApiError && e.status === 404) {
        setNotFound(true)
        setAuthRequired(false)
      } else {
        // 网络抖动 / 切后台恢复失败：不要误报「用户不存在」
        setLoadError(e instanceof Error ? e.message : s.common.loadFailed)
        setNotFound(false)
        setAuthRequired(false)
      }
    }
  }, [userId])

  // 登录态变化（登录/退出）后要重新取，关注、私信等按钮依赖当前身份
  useEffect(() => {
    if (!authLoading) void loadProfile()
  }, [authLoading, loadProfile, user])

  const loadPosts = useCallback(
    async (reset: boolean, next: string | null) => {
      setLoadingPosts(true)
      setPostsError(null)
      try {
        const res = await fetchFeed({
          mode: 'author',
          author: userId,
          type: tab === 'services' ? 'service_offer' : tab === 'verified' ? 'tag_verify' : typeFilter,
          open: tab === 'services',
          cursor: reset ? null : next,
        })
        setPosts((prev) => (reset ? res.posts : [...prev, ...res.posts]))
        setCursor(res.nextCursor)
      } catch (e) {
        setPostsError(e instanceof Error ? e.message : s.common.loadFailed)
      } finally {
        setLoadingPosts(false)
      }
    },
    [userId, tab, typeFilter, s.common.loadFailed],
  )

  useEffect(() => {
    if (!view || view.viewer.blockedByMe) return
    void loadPosts(true, null)
  }, [view, loadPosts])

  const person = view?.person
  const tagGroups = person?.tagGroups ?? defaultTagGroups()
  const tagMeta = useMemo(() => syncTagMeta(tagGroups, person?.tagMeta), [tagGroups, person?.tagMeta])
  const verifiedTags = useMemo(
    () =>
      TAG_CATEGORIES.flatMap((cat) =>
        tagGroups[cat]
          .map((tag) => ({ cat, tag, meta: tagMeta[tagMetaKey(cat, tag)] }))
          .filter((x) => isVerifiedTag(x.meta)),
      ),
    [tagGroups, tagMeta],
  )

  const purchase = useNetworkPurchase(person ?? null, user?.id, () => {
    void loadProfile()
    void loadPosts(true, null)
  })

  useEffect(() => {
    if (!user || !view || view.viewer.friend || view.viewer.isSelf || view.viewer.blockedByMe) return
    let active = true
    void fetchFriendQuote(userId)
      .then((amount) => {
        if (active) setPaidQuote(amount)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user, view, userId])


  if (loadError) {
    return (
      <PageShell>
        <EmptyState inCard description={loadError}>
          <button type="button" className="s-btn s-btn--primary" onClick={() => void loadProfile()}>
            {m.social.common.retry ?? '重试'}
          </button>
        </EmptyState>
      </PageShell>
    )
  }
  if (authRequired) {
    return (
      <PageShell>
        <EmptyState inCard description={m.social.common.signInRequired}>
          <a className="s-btn s-btn--primary" href="/?auth=1">
            {m.social.common.signIn}
          </a>
        </EmptyState>
      </PageShell>
    )
  }
  if (notFound) {
    return (
      <PageShell>
        <EmptyState inCard description={s.profile.notFound} />
      </PageShell>
    )
  }
  if (!view || !person) {
    return (
      <PageShell>
        <ProfilePageSkeleton />
      </PageShell>
    )
  }

  const v = view.viewer
  const region = regionFromPerson(person)

  const run = async (fn: () => Promise<unknown>, confirmText?: string) => {
    setMenuOpen(false)
    if (confirmText && !window.confirm(confirmText)) return
    setBusy(true)
    setActionError(null)
    try {
      await fn()
      await loadProfile()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : s.common.loadFailed)
    } finally {
      setBusy(false)
    }
  }

  const requireLogin = () => {
    if (user) return true
    window.location.assign('/?auth=1')
    return false
  }

  return (
    <PageShell
      bleed
      flushTop
      title={person.name}
      actions={
        v.isSelf ? (
          <Link className="page-shell__icon-btn" href="/feed?compose=note" aria-label={s.feed.compose}>
            <Plus size={20} strokeWidth={1.5} aria-hidden />
          </Link>
        ) : undefined
      }
    >
      <div
        className={`profile-page__cover${view.extras.coverImage ? '' : ' is-default'}`}
        style={view.extras.coverImage ? { backgroundImage: `url(${view.extras.coverImage})` } : undefined}
      />
      <section className="profile-page__card s-card">
        <div className="profile-page__top">
          <AvatarImage src={person.image} alt={person.name} className="profile-page__avatar" />
          <div className="profile-page__actions">
            {v.isSelf ? (
              <a className="s-btn s-btn--ghost" href="/me/edit">
                {s.profile.edit}
              </a>
            ) : v.blockedByMe ? (
              <button type="button" className="s-btn s-btn--ghost" disabled={busy} onClick={() => void run(() => setBlocked(userId, false))}>
                {s.profile.unblock}
              </button>
            ) : (
              <>
                {v.dmAccess !== 'blocked' && v.friend ? (
                  <button
                    type="button"
                    className="s-btn s-btn--ghost"
                    onClick={() => requireLogin() && openDmWith(userId)}
                  >
                    {s.profile.message}
                  </button>
                ) : null}
                {v.dmAccess !== 'blocked' && !v.friend ? (
                  <button
                    type="button"
                    className="s-btn s-btn--dark"
                    disabled={friendState === 'sending'}
                    onClick={() => {
                      if (requireLogin()) setConnectOpen(true)
                    }}
                  >
                    {friendState === 'sent' ? m.profile.friendRequested : m.profile.addFriend}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`s-btn ${v.following ? 's-btn--ghost' : 's-btn--dark'}`}
                  disabled={busy}
                  onClick={() => {
                    if (!requireLogin()) return
                    track('follow', { following: !v.following })
                    void run(() => followUser(userId, !v.following))
                  }}
                >
                  {v.following ? s.profile.followingNow : s.profile.follow}
                </button>
                {v.signedIn ? (
                  <div className="menu-pop">
                    <button
                      type="button"
                      className="s-btn s-btn--ghost"
                      aria-label={s.profile.more}
                      aria-expanded={menuOpen}
                      onClick={() => setMenuOpen((x) => !x)}
                    >
                      <MoreHorizontal size={16} aria-hidden />
                    </button>
                    {menuOpen ? (
                      <div className="menu-pop__list" role="menu">
                        {v.friend ? (
                          <button
                            type="button"
                            role="menuitem"
                            className="menu-pop__item"
                            onClick={() => void run(() => removeFriend(userId), s.profile.removeFriendConfirm(person.name))}
                          >
                            {s.profile.removeFriend}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          role="menuitem"
                          className="menu-pop__item menu-pop__item--danger"
                          onClick={() => void run(() => setBlocked(userId, true), s.profile.blockConfirm(person.name))}
                        >
                          {s.profile.block}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>

        <h2 className="profile-page__name">{person.name}</h2>
        {person.role ? <p className="profile-page__role">{person.role}</p> : null}
        <div className="profile-page__badges">
          {view.extras.status ? (
            <span className="profile-page__badge profile-page__badge--status">{s.extras.statuses[view.extras.status]}</span>
          ) : null}
          {v.friend ? <span className="profile-page__badge profile-page__badge--friend">{s.profile.friend}</span> : null}
          {view.isPublicAccount ? <span className="profile-page__badge">{s.profile.publicAccount}</span> : null}
          {person.value ? (
            <button
              type="button"
              className="profile-page__badge profile-page__badge--value"
              aria-expanded={valueOpen}
              title={m.profile.valueBreakdown}
              onClick={() => setValueOpen((v) => !v)}
            >
              <ECoinMark variant="inline" /> <ECoinDisplay value={person.value.totalValue} variant="inline" locale={locale} />
              <span className="profile-page__value-caret" aria-hidden>▾</span>
            </button>
          ) : null}
        </div>
        {purchase.eligible && !purchase.completed && purchase.quote ? (
          <div className="profile-page__unlock">
            <span className="profile-page__unlock-hint">{m.personCard.publicPurchaseHint}</span>
            <button
              type="button"
              className="s-btn s-btn--dark"
              disabled={purchase.paying || !purchase.quote.canAfford}
              onClick={() => {
                if (!requireLogin()) return
                void purchase.pay()
              }}
            >
              {purchase.paying
                ? m.personCard.purchasePaying
                : m.personCard.purchasePay(`${purchase.quote.price} EHC`)}
            </button>
            {purchase.error ? <span className="profile-page__unlock-error">{purchase.error}</span> : null}
          </div>
        ) : null}

        {valueOpen && person.value ? (
          <div className="profile-page__value-pop" role="dialog">
            <div>
              <span>{m.profile.network}</span>
              <ECoinDisplay value={Math.round(person.value.networkQuality * 14)} variant="inline" locale={locale} />
            </div>
            <div>
              <span>{m.profile.tags}</span>
              <ECoinDisplay value={Math.round(person.value.tagScore * 11)} variant="inline" locale={locale} />
            </div>
            <div className="profile-page__value-total">
              <span>{m.profile.value}</span>
              <ECoinDisplay value={person.value.totalValue} variant="inline" locale={locale} />
            </div>
          </div>
        ) : null}

        <p className="profile-page__meta">
          <UserRegionDisplay
            country={region.country}
            province={region.province}
            location={region.location}
            emptyLabel=""
          />
          {' · '}
          {s.profile.joined(formatDate(view.joinedAt, locale))}
        </p>
        {person.bio ? <p className="profile-page__bio">{person.bio}</p> : null}
        <div className="profile-page__stats">
          <button type="button" onClick={() => setListKind('followers')}>
            <strong>{view.stats.followers}</strong>
            {s.profile.followers}
          </button>
          <button type="button" onClick={() => setListKind('following')}>
            <strong>{view.stats.following}</strong>
            {s.profile.following}
          </button>
          <span>
            <strong>{view.stats.posts}</strong>
            {s.profile.posts}
          </span>
        </div>
        {actionError ? <p className="s-error" role="alert">{actionError}</p> : null}
        {!v.blockedByMe ? (
          <div className="profile-page__tags">
            <h3>{m.profile.tags}</h3>
            <UserCardTagGroups groups={tagGroups} tagMeta={tagMeta} showSource />
            <div style={{ marginTop: '0.85rem' }}>
              <ProfileExtrasView extras={view.extras} />
            </div>
          </div>
        ) : null}
      </section>

      {v.blockedByMe ? (
        <EmptyState inCard className="eh-empty--spaced" description={s.profile.blockedNotice} />
      ) : (
        <>
          <div className="s-tabs" role="tablist" style={{ marginTop: '1rem' }}>
            {(['posts', 'services', 'verified'] as Tab[]).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`s-tab${tab === t ? ' is-active' : ''}`}
                onClick={() => setTab(t)}
              >
                {s.profile.tabs[t]}
              </button>
            ))}
          </div>
          {tab === 'posts' ? (
            <div className="s-chips" role="tablist">
              {(['all', 'note', 'service_request'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={typeFilter === t}
                  className={`s-chip${typeFilter === t ? ' is-active' : ''}`}
                  onClick={() => setTypeFilter(t)}
                >
                  {t === 'all' ? s.feed.allTypes : s.postTypes[t]}
                </button>
              ))}
            </div>
          ) : null}
          {tab === 'verified' && verifiedTags.length ? (
            <p className="s-muted" style={{ marginBottom: '0.6rem' }}>
              {s.profile.verifiedTags}：{verifiedTags.map((x) => x.tag).join(' · ')}
            </p>
          ) : null}
          <PostList
            posts={posts}
            loading={loadingPosts}
            error={postsError}
            hasMore={Boolean(cursor)}
            emptyText={tab === 'services' ? s.profile.noServices : tab === 'verified' ? s.profile.noVerified : s.profile.noPosts}
            onLoadMore={() => void loadPosts(false, cursor)}
            onChange={(p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))}
            onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))}
          />
        </>
      )}
      <FollowListSheet userId={userId} kind={listKind} onClose={() => setListKind(null)} />
      <ConfirmPrompt
        open={connectOpen}
        title={m.profile.addFriendTitle(person.name)}
        description={m.profile.addFriendDesc}
        onClose={() => setConnectOpen(false)}
        actions={[
          {
            label: m.profile.friendRequest,
            tone: 'ghost',
            disabled: friendState !== 'idle',
            onClick: async () => {
              setFriendState('sending')
              try {
                await sendFriendRequest(userId, 'free')
                setFriendState('sent')
                setConnectOpen(false)
                toast(m.profile.friendRequested)
              } catch (e) {
                setFriendState('idle')
                toast(e instanceof Error ? e.message : s.common.loadFailed)
              }
            },
          },
          {
            label: `${m.profile.paidConnect}${paidQuote ? ` · ${paidQuote} EHC` : ''}`,
            tone: 'primary',
            disabled: friendState !== 'idle',
            onClick: async () => {
              setFriendState('sending')
              try {
                await sendFriendRequest(userId, 'paid')
                setFriendState('sent')
                setConnectOpen(false)
                toast(m.profile.friendRequested)
              } catch (e) {
                setFriendState('idle')
                toast(e instanceof Error ? e.message : s.common.loadFailed)
              }
            },
          },
        ]}
      />
    </PageShell>
  )
}
