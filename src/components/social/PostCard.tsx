'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Fragment, useRef, useState } from 'react'
import { useClickOutside } from '@/hooks/useClickOutside'
import { ArrowRight, ArrowUpRight, ChevronRight, Eye, Heart, MessageCircle, MoreHorizontal, Plus, Share2, Users } from 'lucide-react'
import { deletePost, endorsePost, fetchPost, recordPostShare, setPostLiked, setServiceStatus } from '@/api/social'
import { AvatarImage } from '@/components/AvatarImage'
import { EgohexLogo } from '@/components/EgohexLogo'
import { TagLevelMark } from '@/components/TagLevelMark'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { openDmWith } from '@/lib/dmDeepLink'
import { saveFeedScroll } from '@/lib/feedScroll'
import { formatRelative, formatServicePrice } from '@/lib/socialFormat'
import type { ClientPost } from '@/types/post'
import { ImageGrid } from './ImageGrid'
import { RichText } from '@/components/RichText'
import { cardUrlIndex } from '@/lib/linkCardText'
import { bioFirstLine } from '@/lib/bioDisplay'
import { WorkBuddyLogo } from '@/components/WorkBuddyLogo'
import { AutomationTaskDialog } from './AutomationTaskDialog'
import { AGENT_BRANDS, isAgentSource, type TaskAgent } from '@/lib/agentBrand'
import { GamepadIcon } from '@/components/GamepadIcon'
import { FindPeoplePicker } from './FindPeoplePicker'
import { useConfirm } from '@/hooks/useConfirm'
import './GameCard.css'

type PostCardProps = {
  post: ClientPost
  onChange?: (post: ClientPost) => void
  onDeleted?: (id: string) => void
  /** 详情页展示全文，不折叠 */
  full?: boolean
  /** 详情页不使用卡片样式 */
  flat?: boolean
  /** 详情页点评论：滚到并聚焦评论输入框 */
  onCommentClick?: () => void
}

function findHeadline(post: ClientPost): string {
  const signups = post.findSignupCount ?? 0
  const suggested = (post.findMatches?.length ?? 0) - signups
  if (signups) return `${signups} 人报名${suggested > 0 ? ` · 系统推荐 ${suggested} 位` : ''}`
  if (suggested > 0) return `找到 ${suggested} 位可能合适的人`
  return post.viewer.isAuthor ? '还没有人报名' : '可以报名或引荐合适的人'
}

function AutomationBadge({ text }: { text: string }) {
  const [before, ...rest] = text.split('EgoHex')
  const after = rest.join('EgoHex')
  return (
    <span className="post-card__automation-badge">
      {before}
      <EgohexLogo size={13} className="post-card__automation-logo" />
      <span className="post-card__automation-brand">EgoHex</span>
      {after}
    </span>
  )
}

function LinkCardItem({ card: c }: { card: NonNullable<ClientPost['linkCards']>[number] }) {
  const [wide, setWide] = useState(false)
  return (
    <a
      className={`link-card${c.image ? (wide ? ' link-card--thumb-top' : ' link-card--thumb-right') : ''}`}
      href={c.url}
      target="_blank"
      rel="noopener noreferrer nofollow"
    >
      <span className="link-card__body">
        <span className="link-card__site">{c.site || c.url.replace(/^https?:\/\//, '').split('/')[0]}</span>
        <span className="link-card__title">{c.title}</span>
        {c.description ? <span className="link-card__desc">{c.description}</span> : null}
      </span>
      {c.image ? (
        <img
          className="link-card__thumb"
          src={c.image}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            const { naturalWidth, naturalHeight } = e.currentTarget
            if (naturalWidth && naturalHeight) setWide(naturalWidth / naturalHeight >= 1.45)
          }}
        />
      ) : null}
    </a>
  )
}

function LinkCardList({ cards }: { cards: NonNullable<ClientPost['linkCards']> }) {
  return (
    <div className="link-cards">
      {cards.map((c) => <LinkCardItem key={c.url} card={c} />)}
    </div>
  )
}


export function PostCard({ post, onChange, onDeleted, full = false, flat = false, onCommentClick }: PostCardProps) {
  const router = useRouter()
  const { user, requestSignIn } = useAuth()
  const { locale, m } = useLocale()
  const s = m.social
  const [menuOpen, setMenuOpen] = useState(false)
  const [taskAgent, setTaskAgent] = useState<TaskAgent | null>(null)
  const openTaskDialog = (agent: TaskAgent) => {
    if (user) setTaskAgent(agent)
    else requestSignIn({ onSuccess: () => setTaskAgent(agent) })
  }
  const menuRef = useRef<HTMLDivElement>(null)
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen)
  const [busy, setBusy] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { ask, dialog: confirmDialog } = useConfirm()

  const href = `/p/${post.id}`
  const rememberFeed = () => { if (!full) saveFeedScroll() }
  const openDetail = (e: React.MouseEvent) => {
    if (full) return
    const target = e.target as HTMLElement
    if (target.closest('a,button,input,textarea,img,video')) return
    rememberFeed()
    router.push(href)
  }
  const authorHref = `/u/${post.author.id}`
  const showBody = Boolean(post.body && !post.repost && !post.game)
  const trailingCards = (post.linkCards ?? []).filter((c) => !showBody || cardUrlIndex(post.body, c.url) < 0)
  const folded = !full && post.body.length > 320

  const requireLogin = () => {
    if (user) return true
    requestSignIn()
    return false
  }

  const toggleLike = async () => {
    if (!requireLogin()) return
    const liked = !post.viewer.liked
    const next = { ...post, likeCount: post.likeCount + (liked ? 1 : -1), viewer: { ...post.viewer, liked } }
    onChange?.(next)
    try {
      await setPostLiked(post.id, liked)
    } catch (e) {
      onChange?.(post)
      setError(e instanceof Error ? e.message : s.common.loadFailed)
    }
  }

  const endorse = async () => {
    if (!requireLogin()) return
    setBusy(true)
    setError(null)
    try {
      onChange?.(await endorsePost(post.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : s.common.loadFailed)
    } finally {
      setBusy(false)
    }
  }

  const toggleService = async () => {
    if (!post.service) return
    setBusy(true)
    try {
      onChange?.(await setServiceStatus(post.id, post.service.status === 'open' ? 'closed' : 'open'))
    } catch (e) {
      setError(e instanceof Error ? e.message : s.common.loadFailed)
    } finally {
      setBusy(false)
      setMenuOpen(false)
    }
  }

  const remove = async () => {
    setMenuOpen(false)
    const ok = await ask({
      title: s.post.delete,
      description: s.post.deleteConfirm,
      confirmLabel: s.post.delete,
      cancelLabel: s.common.cancel,
      tone: 'danger',
    })
    if (!ok) return
    try {
      await deletePost(post.id)
      onDeleted?.(post.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : s.common.loadFailed)
    }
  }



  const contact = () => {
    if (!requireLogin()) return
    const title = post.title ?? ''
    const draft =
      post.type === 'service_offer' ? s.post.contactDraftOffer(title) : s.post.contactDraftRequest(title)
    openDmWith(post.author.id, draft)
  }

  const claim = post.tagClaim
  const required = Math.max(1, post.requiredEndorsements ?? 1)
  const progress = claim ? Math.min(100, Math.round((claim.endorsementCount / required) * 100)) : 0

  return (
    <article className={`post-card${flat ? ' post-card--flat' : ' s-card'}`}>
      <header className="post-card__head">
        <Link href={authorHref}>
          <AvatarImage src={post.author.image} alt="" className="post-card__avatar" />
        </Link>
        <Link href={authorHref} className="post-card__who">
          <span className="post-card__name-row">
            <span className="post-card__name">{post.author.name}</span>
            <span className="post-card__meta">
              {formatRelative(post.createdAt, locale, m)}
              {post.visibility === 'friends' ? ` · ${s.visibility.friends}` : ''}
            </span>
          </span>
          {post.author.bio || post.author.industryName ? (
            <span className="post-card__author-bio">
              {post.author.industryName ? <span className="post-card__author-industry">{post.author.industryName}</span> : null}
              {post.author.bio && post.author.industryName ? ' | ' : null}
              {post.author.bio ? bioFirstLine(post.author.bio) : null}
            </span>
          ) : null}
        </Link>
        {post.kind === 'game' ? (
          <span className="post-card__type post-card__type--game">小游戏</span>
        ) : post.kind === 'find_people' ? (
          <span className="post-card__type post-card__type--find">找人</span>
        ) : post.type !== 'note' ? (
          <span className={`post-card__type post-card__type--${post.type}`}>{s.postTypes[post.type]}</span>
        ) : null}
      </header>

      {post.repost ? (
        <div className="post-repost-wrap">
          {post.body ? <p className="post-repost__text">{post.body}</p> : null}
          <Link href={`/p/${post.repost.id}`} className="post-repost" onClick={rememberFeed}>
            <div className="post-repost__head">
              <AvatarImage src={post.repost.author.image} alt="" className="post-repost__avatar" />
              <span>{post.repost.author.name}</span>
              {post.repost.relationDegree ? <em>转发者与原作者 · {post.repost.relationDegree} 度人脉</em> : null}
            </div>
            <p>{post.repost.body.replace(/<[^>]+>/g, '').slice(0, 180)}</p>
          </Link>
        </div>
      ) : null}

      {claim ? (
        <div className="claim-box">
          <div className="claim-box__head">
            <span className="claim-box__levels">
              <span className="claim-box__tag">{claim.tag}</span>
              <TagLevelMark level={claim.fromLevel} />
              <ArrowRight size={12} strokeWidth={1.75} aria-hidden />
              <TagLevelMark level={claim.toLevel} />
              {claim.valueGain ? <span className="claim-box__gain">{s.post.claimGain(claim.valueGain)}</span> : null}
            </span>
            <span className={`claim-box__status claim-box__status--${claim.status}`}>
              {s.post.claimStatus[claim.status]}
            </span>
          </div>
          {claim.status === 'approved' ? null : (
            <>
            <div className="claim-box__bar" aria-hidden>
              <span style={{ width: `${progress}%` }} />
            </div>
            <div className="claim-box__foot">
              <span>{s.post.claimProgress(Math.min(claim.endorsementCount, required), required)}</span>
              {post.endorsers?.length ? (
                <span className="claim-box__endorsers">
                  {post.endorsers.map((a) => (
                    <AvatarImage key={a.id} src={a.image} alt={a.name} title={a.name} />
                  ))}
                </span>
              ) : null}
              {claim.status === 'pending' && !post.viewer.isAuthor ? (
                <span className="claim-box__cta">
                  {post.viewer.endorsed ? (
                    <span>{s.post.endorsed}</span>
                  ) : (
                    <button
                      type="button"
                      className="s-btn s-btn--sm s-btn--dark"
                      disabled={busy || !post.viewer.canEndorse}
                      title={post.viewer.canEndorse ? undefined : s.post.endorseHint}
                      onClick={() => void endorse()}
                    >
                      {s.post.endorse}
                    </button>
                  )}
                </span>
              ) : null}
            </div>
            </>
          )}
        </div>
      ) : null}

      {post.game && !post.repost && !full ? (
        <div className={`game-teaser game-teaser--${post.game.type}`}>
          <span className="game-teaser__eyebrow">
            <GamepadIcon size={14} />
            小游戏 · {post.game.type === 'turtle_soup' ? '海龟汤' : post.game.type === 'semantic_word' ? '语义猜词' : '二十问'}
          </span>
          <h3>{post.game.title}</h3>
          <p>{post.game.prompt}</p>
          <div className="game-teaser__foot">
            <span className="game-teaser__meta">
              免费参与 · 24h 互动
            </span>
            <Link href={href} className="game-teaser__play" onClick={rememberFeed}>
              开始玩 <ArrowUpRight size={14} aria-hidden />
            </Link>
          </div>
        </div>
      ) : null}

      {showBody ? (
        <div className={`post-card__rich${folded ? ' is-folded' : ''}${!full ? ' is-clickable' : ''}`} onClick={openDetail}>
          <RichText className="post-card__body" format={post.format ?? 'text'} text={post.body} linkCards={post.linkCards} />
        </div>
      ) : null}
      {folded && !post.game ? (
        <Link href={href} className="post-card__more" onClick={rememberFeed}>查看全文</Link>
      ) : null}
      {post.kind === 'find_people' ? (
        <div className="find-match-box">
          <div className="find-match-box__head">
            <Users size={15} strokeWidth={1.75} aria-hidden />
            {findHeadline(post)}
          </div>
          {post.findMatches?.length || !post.viewer.isAuthor ? (
            <div className={`find-match-box__list${full ? ' find-match-box__list--full' : ''}`}>
              {!post.viewer.isAuthor ? (
                <button
                  type="button"
                  className={`find-match-box__person find-match-box__person--add${full ? ' find-match-box__person--full' : ''}`}
                  onClick={() => {
                    if (!user) {
                      requestSignIn()
                      return
                    }
                    setPickerOpen(true)
                  }}
                >
                  <span className="find-match-box__add-icon"><Plus size={17} strokeWidth={2} aria-hidden /></span>
                  {full ? (
                    <span className="find-match-box__info">
                      <span className="find-match-box__name">报名或引荐</span>
                      <span className="find-match-box__role">从人脉列表中选择</span>
                    </span>
                  ) : (
                    <span className="find-match-box__name">报名</span>
                  )}
                </button>
              ) : null}
              {(post.findMatches ?? []).map((person, index) => (
                <Fragment key={person.id}>
                  {index > 0 && index === post.findSignupCount ? (
                    full ? <p className="find-match-box__group">系统推荐</p> : <span className="find-match-box__divider" aria-hidden />
                  ) : null}
                  <Link
                    href={`/u/${person.id}`}
                    className={`find-match-box__person${full ? ' find-match-box__person--full' : ''}`}
                    title={person.role || person.name}
                  >
                    <AvatarImage src={person.image} alt="" className="find-match-box__avatar" />
                    {full ? (
                      <span className="find-match-box__info">
                        <span className="find-match-box__name">{person.name}</span>
                        {person.role ? <span className="find-match-box__role">{person.role}</span> : null}
                        {person.bio ? <span className="find-match-box__bio">{bioFirstLine(person.bio)}</span> : null}
                      </span>
                    ) : (
                      <span className="find-match-box__name">{person.name}</span>
                    )}
                    {full ? <ChevronRight size={15} className="find-match-box__chevron" aria-hidden /> : null}
                  </Link>
                </Fragment>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {post.video?.url ? (
        <div className="post-video">
          <video src={post.video.url} controls playsInline preload="metadata" />
        </div>
      ) : null}
      {trailingCards.length ? <LinkCardList cards={trailingCards} /> : null}

      {post.service ? (
        <div className="service-box">
          <div className="service-box__item">
            <span className="service-box__label">{s.post.priceLabel}</span>
            <span className="service-box__value">{formatServicePrice(post.service, locale, m)}</span>
          </div>
          <div className="service-box__item">
            <span className="service-box__label">{s.composer.mode}</span>
            <span className="service-box__value">
              {s.composer.modes[post.service.mode]}
              {post.service.city ? ` · ${post.service.city}` : ''}
            </span>
          </div>
          {post.service.deadline ? (
            <div className="service-box__item">
              <span className="service-box__label">{s.composer.deadline}</span>
              <span className="service-box__value">{post.service.deadline}</span>
            </div>
          ) : null}
          <div className="service-box__item">
            <span className="service-box__label">{m.social.extras.status}</span>
            <span className={`service-box__value service-box__value--${post.service.status}`}>
              {s.post.serviceStatus[post.service.status]}
            </span>
          </div>
        </div>
      ) : null}

      <ImageGrid images={post.images} />

      {post.automation ? (
        <p className="post-card__automation">
          {post.automation.kind === 'api' && isAgentSource(post.automation.source) ? (
            <span className="post-card__automation-badge">
              <span className="post-card__automation-from">内容由</span>
              {post.automation.source === 'WORKBUDDY' ? (
                <WorkBuddyLogo size={14} className="post-card__automation-logo" />
              ) : (
                <img
                  className="post-card__automation-logo post-card__automation-logo--doubao"
                  src={AGENT_BRANDS[post.automation.source].icon}
                  alt=""
                />
              )}
              <span className="post-card__automation-brand">{AGENT_BRANDS[post.automation.source].label}</span>
              <span className="post-card__automation-suffix">生成</span>
            </span>
          ) : post.automation.kind === 'api' && post.automation.source ? (
            <span className="post-card__automation-badge">
              内容由 {post.automation.source} AI代理生成
            </span>
          ) : (
            <AutomationBadge text={s.automation.badge} />
          )}
          {post.automation.kind === 'user_task' && post.viewer.isAuthor ? (
            <Link href="/automations" className="post-card__automation-cta">{s.automation.manage}</Link>
          ) : post.automation.kind === 'api' && !isAgentSource(post.automation.source) ? null : (
            <button
              type="button"
              className="post-card__automation-cta"
              onClick={() => openTaskDialog(post.automation?.kind === 'api' && isAgentSource(post.automation.source) ? post.automation.source : 'EGOHEX')}
            >
              {s.automation.cta}
            </button>
          )}
        </p>
      ) : null}

      {error ? <p className="s-error" role="alert">{error}</p> : null}
      {taskAgent ? <AutomationTaskDialog initialAgent={taskAgent} onClose={() => setTaskAgent(null)} /> : null}

      <footer className="post-card__actions">
        {post.viewer.isAuthor ? (
          <div className="menu-pop menu-pop--foot" ref={menuRef}>
            <button
              type="button"
              className="post-card__action"
              aria-label={s.profile.more}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((v) => !v)}
            >
              <MoreHorizontal size={16} aria-hidden />
            </button>
            {menuOpen ? (
              <div className="menu-pop__list" role="menu">
                {post.kind !== 'game' ? (
                  <Link href={`/p/${post.id}/edit`} role="menuitem" className="menu-pop__item">
                    编辑博客
                  </Link>
                ) : null}
                {post.service ? (
                  <button type="button" role="menuitem" className="menu-pop__item" disabled={busy} onClick={() => void toggleService()}>
                    {post.service.status === 'open' ? s.post.closeService : s.post.reopenService}
                  </button>
                ) : null}
                <button type="button" role="menuitem" className="menu-pop__item menu-pop__item--danger" onClick={() => void remove()}>
                  {s.post.delete}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <button
          type="button"
          className={`post-card__action${post.viewer.liked ? ' is-on' : ''}`}
          aria-pressed={post.viewer.liked}
          onClick={() => void toggleLike()}
        >
          <Heart size={15} fill={post.viewer.liked ? 'currentColor' : 'none'} aria-hidden />
          <span className="post-card__action-label">{post.likeCount || s.post.like}</span>
        </button>
        {full && onCommentClick ? (
          <button type="button" className="post-card__action" onClick={onCommentClick}>
            <MessageCircle size={15} aria-hidden />
            <span className="post-card__action-label">{post.commentCount || s.post.comment}</span>
          </button>
        ) : (
          <Link href={`${href}#comment`} className="post-card__action" onClick={rememberFeed}>
            <MessageCircle size={15} aria-hidden />
            <span className="post-card__action-label">{post.commentCount || s.post.comment}</span>
          </Link>
        )}
        {full ? (
          <button
            type="button"
            className="post-card__action"
            aria-label="分享"
            onClick={() => {
              void navigator.share?.({ title: post.title || '', url: window.location.href }).catch(() => {})
              void recordPostShare(post.id).catch(() => {})
            }}
          >
            <Share2 size={15} aria-hidden />
            <span className="post-card__action-label">分享</span>
          </button>
        ) : null}
        {full ? (
          <span className="post-card__action" title={s.post.readCount}>
            <Eye size={15} aria-hidden />
            <span className="post-card__action-label">{post.viewCount ?? 0}</span>
          </span>
        ) : null}
        <span className="post-card__actions-spacer" />
        {post.viewer.canContact ? (
          <button type="button" className="s-btn s-btn--sm s-btn--primary" onClick={contact}>
            {post.type === 'service_offer' ? s.post.contactOffer : s.post.contactRequest}
          </button>
        ) : null}
      </footer>
      {!post.viewer.isAuthor ? (
        <FindPeoplePicker
          postId={post.id}
          open={pickerOpen}
          existingIds={(post.findMatches ?? []).slice(0, post.findSignupCount ?? 0).map((person) => person.id)}
          onClose={() => setPickerOpen(false)}
          onAdded={() => {
            void fetchPost(post.id).then((next) => onChange?.(next)).catch(() => {})
          }}
        />
      ) : null}
      {confirmDialog}
    </article>
  )
}
