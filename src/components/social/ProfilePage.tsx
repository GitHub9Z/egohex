'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useClickOutside } from '@/hooks/useClickOutside'
import { ChevronRight, MoreHorizontal, Plus } from 'lucide-react'
import { fetchFeed, fetchProfile, followUser, removeFriend, setBlocked, uploadImage } from '@/api/social'
import { fetchUserCardRemote, saveUserCardRemote } from '@/api/profileCard'
import { AvatarImage } from '@/components/AvatarImage'
import { track } from '@/lib/analytics'
import { sendFriendRequest } from '@/api/friendRequests'
import { openDmWith } from '@/lib/dmDeepLink'
import { UserRegionDisplay } from '@/components/UserRegionDisplay'
import { RelationPathGraph } from '@/components/RelationPathGraph'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/components/Toast'
import { ConfirmPrompt } from '@/components/ConfirmPrompt'
import { useConfirm } from '@/hooks/useConfirm'
import { bioFirstLine } from '@/lib/bioDisplay'
import { RichText } from '@/components/RichText'
import { useLocale } from '@/context/LocaleContext'
import { formatCount, formatDate } from '@/lib/socialFormat'
import { ApiError } from '@/api/http'
import { regionFromPerson } from '@/lib/userRegion'
import type { ClientPost } from '@/types/post'
import type { ProfileView } from '@/types/profileView'
import { FollowListSheet } from './FollowListSheet'
import { UserBadgePills } from '@/components/UserBadgePills'
import { InfluenceSheet } from './InfluenceSheet'
import { EmptyState } from '@/components/EmptyState'
import { ProfilePageSkeleton } from '@/components/skeletons/PageSkeletons'
import { PageShell } from './PageShell'
import { PostList } from './PostList'
export function ProfilePage({ userId }: { userId: string }) {
  const { user, loading: authLoading, requestSignIn } = useAuth()
  const router = useRouter()
  const { locale, m } = useLocale()
  const { toast } = useToast()
  const s = m.social

  const [view, setView] = useState<ProfileView | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [authRequired, setAuthRequired] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [posts, setPosts] = useState<ClientPost[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [loadingPosts, setLoadingPosts] = useState(false)
  const [postsError, setPostsError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [listKind, setListKind] = useState<'followers' | 'following' | null>(null)
  const [influenceOpen, setInfluenceOpen] = useState(false)
  const [friendState, setFriendState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [connectOpen, setConnectOpen] = useState(false)
  const { ask, dialog: confirmDialog } = useConfirm()
  const avatarInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen)
  const [uploadingMedia, setUploadingMedia] = useState(false)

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
    [userId, s.common.loadFailed],
  )

  useEffect(() => {
    if (!view || view.viewer.blockedByMe) return
    void loadPosts(true, null)
  }, [view, loadPosts])

  const person = view?.person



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
          <button type="button" className="s-btn s-btn--primary" onClick={() => requestSignIn({ deferWelcome: true })}>
            {m.social.common.signIn}
          </button>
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
  const friendRequested = friendState === 'sent' || v.friendRequested
  const industryHref = view.industryId ? `/feed?mode=industry&industryId=${encodeURIComponent(view.industryId)}` : null
  const region = regionFromPerson(person)
  const run = async (
    fn: () => Promise<unknown>,
    confirm?: { title: string; description: string; confirmLabel: string },
  ) => {
    setMenuOpen(false)
    if (confirm) {
      const ok = await ask({
        title: confirm.title,
        description: confirm.description,
        confirmLabel: confirm.confirmLabel,
        cancelLabel: s.common.cancel,
        tone: 'danger',
      })
      if (!ok) return
    }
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

  const withLogin = (action: () => void) => {
    if (user) action()
    else requestSignIn({ onSuccess: action })
  }

  const replaceMedia = async (file: File | undefined, kind: 'avatar' | 'cover') => {
    if (!file || uploadingMedia) return
    setUploadingMedia(true)
    try {
      const uploaded = await uploadImage(file, kind)
      const card = await fetchUserCardRemote()
      if (card) {
        const next = kind === 'avatar'
          ? { ...card, image: uploaded.url }
          : { ...card, extras: { ...card.extras, coverImage: uploaded.url } }
        await saveUserCardRemote(next)
        await loadProfile()
      }
      toast('已更新')
    } catch (e) {
      toast(e instanceof Error ? e.message : s.common.loadFailed)
    } finally {
      setUploadingMedia(false)
      if (avatarInput.current) avatarInput.current.value = ''
      if (coverInput.current) coverInput.current.value = ''
    }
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
      <button
        type="button"
        className={`profile-page__cover${view.extras.coverImage ? '' : ' is-default'}`}
        style={view.extras.coverImage ? { backgroundImage: `url(${view.extras.coverImage})` } : undefined}
        disabled={!v.isSelf || uploadingMedia}
        aria-label={v.isSelf ? '更换封面' : undefined}
        onClick={() => v.isSelf && coverInput.current?.click()}
      />
      <input
        ref={coverInput}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void replaceMedia(e.target.files?.[0], 'cover')}
      />
      <section className="profile-page__card s-card">
        <div className="profile-page__top">
          <button
            type="button"
            className="profile-page__avatar-btn"
            disabled={!v.isSelf || uploadingMedia}
            aria-label={v.isSelf ? '更换头像' : undefined}
            onClick={() => v.isSelf && avatarInput.current?.click()}
          >
            <AvatarImage src={person.image} alt={person.name} className="profile-page__avatar" />
          </button>
          <input
            ref={avatarInput}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => void replaceMedia(e.target.files?.[0], 'avatar')}
          />
          <div className="profile-page__actions">
            {v.isSelf ? (
              <>
                <a className="s-btn s-btn--ghost" href="/me/edit">
                  {s.profile.edit}
                </a>
                <Link className="s-btn s-btn--ghost" href="/career">
                  职业体检
                </Link>
              </>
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
                    onClick={() => withLogin(() => openDmWith(userId))}
                  >
                    {s.profile.message}
                  </button>
                ) : null}
                {v.dmAccess !== 'blocked' && !v.friend ? (
                  <button
                    type="button"
                    className={`s-btn ${friendRequested ? 's-btn--ghost' : 's-btn--dark'}`}
                    disabled={friendRequested || friendState === 'sending'}
                    onClick={() => withLogin(() => setConnectOpen(true))}
                  >
                    {friendRequested ? m.profile.friendPending : m.profile.addFriend}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`s-btn ${v.following ? 's-btn--ghost' : 's-btn--dark'}`}
                  disabled={busy}
                  onClick={() => {
                    if (!user) return requestSignIn({ deferWelcome: true })
                    track('follow', { following: !v.following })
                    void run(() => followUser(userId, !v.following))
                  }}
                >
                  {v.following ? s.profile.followingNow : s.profile.follow}
                </button>
                {v.signedIn ? (
                  <div className="menu-pop" ref={menuRef}>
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
                            onClick={() =>
                              void run(() => removeFriend(userId), {
                                title: s.profile.removeFriend,
                                description: s.profile.removeFriendConfirm(person.name),
                                confirmLabel: s.profile.removeFriend,
                              })
                            }
                          >
                            {s.profile.removeFriend}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          role="menuitem"
                          className="menu-pop__item menu-pop__item--danger"
                          onClick={() =>
                            void run(() => setBlocked(userId, true), {
                              title: s.profile.block,
                              description: s.profile.blockConfirm(person.name),
                              confirmLabel: s.profile.block,
                            })
                          }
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

        <div className="profile-page__name-row">
          <h2 className="profile-page__name">{person.name}</h2>
          {person.badges?.length || view.industryName ? (
            <span className="profile-page__name-tags">
              <UserBadgePills badges={person.badges} />
              {view.industryName ? (
                industryHref ? (
                  <Link
                    href={industryHref}
                    className="profile-page__tag profile-page__tag--link"
                    onClick={(e) => {
                      if (user) return
                      e.preventDefault()
                      requestSignIn({ onSuccess: () => router.push(industryHref) })
                    }}
                  >
                    <span>{view.industryName}</span>
                    <ChevronRight size={11} strokeWidth={2.25} aria-hidden />
                  </Link>
                ) : (
                  <span className="profile-page__tag">{view.industryName}</span>
                )
              ) : null}
            </span>
          ) : null}
        </div>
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
        {person.bio ? <RichText className="profile-page__bio" text={bioFirstLine(person.bio)} /> : null}

        <div className="profile-page__stats">
          {view.followStatsVisible ? (
            <>
              <button type="button" className="profile-page__stat" onClick={() => setListKind('following')}>
                <strong>{formatCount(view.stats.following, locale)}</strong>
                {s.profile.following}
              </button>
              <button type="button" className="profile-page__stat" onClick={() => setListKind('followers')}>
                <strong>{formatCount(view.stats.followers, locale)}</strong>
                {s.profile.followers}
              </button>
            </>
          ) : null}
          <span className="profile-page__stat">
            <strong>{formatCount(view.stats.posts, locale)}</strong>
            {s.profile.posts}
          </span>
          {view.influence ? (
            <button type="button" className="profile-page__stat" onClick={() => setInfluenceOpen(true)}>
              <strong>{formatCount(view.influence.authority, locale)}</strong>
              {s.profile.influence}
            </button>
          ) : null}
        </div>

        {!view.viewer.isSelf && person.degree != null && person.degree >= 2 && person.pathNames && person.pathNames.length > 1 ? (
          <section className="profile-page__relation" aria-label="人脉路径">
            <RelationPathGraph
              pathNames={person.pathNames}
              pathNodes={person.pathNodes}
              degree={Math.min(3, person.degree) as 1 | 2 | 3}
              revealed
              targetImage={person.image}
            />
          </section>
        ) : null}
        {actionError ? <p className="s-error" role="alert">{actionError}</p> : null}
      </section>

      {v.blockedByMe ? (
        <EmptyState inCard className="eh-empty--spaced" description={s.profile.blockedNotice} />
      ) : (
        <>
          <PostList
            posts={posts}
            loading={loadingPosts}
            error={postsError}
            hasMore={Boolean(cursor)}
            emptyText={s.profile.noPosts}
            onLoadMore={() => void loadPosts(false, cursor)}
            onChange={(p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))}
            onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))}
          />
        </>
      )}
      <FollowListSheet
        key={userId}
        userId={userId}
        kind={listKind}
        counts={{ following: view.stats.following, followers: view.stats.followers }}
        onKindChange={setListKind}
        onClose={() => setListKind(null)}
      />
      {view.influence ? (
        <InfluenceSheet
          open={influenceOpen}
          influence={view.influence}
          isSelf={view.viewer.isSelf}
          onClose={() => setInfluenceOpen(false)}
        />
      ) : null}
      <ConfirmPrompt
        open={connectOpen}
        title={m.profile.addFriendTitle(person.name)}
        description={m.profile.addFriendDesc}
        cancelLabel={s.common.cancel}
        onClose={() => setConnectOpen(false)}
        actions={[
          {
            label: '发送好友申请',
            tone: 'ghost',
            disabled: friendState !== 'idle',
            onClick: async () => {
              setFriendState('sending')
              try {
                await sendFriendRequest(userId)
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
      {confirmDialog}
    </PageShell>
  )
}
