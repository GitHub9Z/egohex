'use client'

import type { CSSProperties, ReactNode } from 'react'
import { Skeleton } from '@/components/ui/Skeleton'
import { DmInboxSkeleton } from '@/components/messages/DmSkeletons'
import { useLocale } from '@/context/LocaleContext'
import type { HubTab } from '@/types/profileHub'
import './PageSkeletons.css'

function SkelStatus({
  className,
  style,
  children,
}: {
  className?: string
  style?: CSSProperties
  children: ReactNode
}) {
  const { m } = useLocale()
  return (
    <div
      className={className}
      style={style}
      role="status"
      aria-busy="true"
      aria-label={m.social.feed.loading}
    >
      {children}
    </div>
  )
}

export function PostCardSkeleton({ flat = false, media = false }: { flat?: boolean; media?: boolean }) {
  return (
    <article className={`post-skel${flat ? ' post-skel--flat' : ''}`}>
      <div className="post-skel__head">
        <Skeleton round className="post-skel__avatar" />
        <div className="post-skel__meta">
          <Skeleton className="post-skel__name" />
          <Skeleton className="post-skel__time" />
        </div>
      </div>
      <Skeleton className="post-skel__line" />
      <Skeleton className="post-skel__line" />
      <Skeleton className="post-skel__line post-skel__line--short" />
      {media ? <Skeleton className="post-skel__image" /> : null}
    </article>
  )
}

export function PostListSkeleton({ count = 4, media = false }: { count?: number; media?: boolean }) {
  return (
    <div className="post-list">
      {Array.from({ length: count }, (_, i) => (
        <PostCardSkeleton key={i} media={media} />
      ))}
    </div>
  )
}

export function FeedListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <SkelStatus className="page-skel page-skel--feed">
      <PostListSkeleton count={count} media />
    </SkelStatus>
  )
}

export function FeedPageSkeleton() {
  return (
    <SkelStatus className="page-skel page-skel--feed">
      <div className="page-skel__tabs" aria-hidden>
        <Skeleton className="page-skel__tab" />
        <Skeleton className="page-skel__tab page-skel__tab--short" />
      </div>
      <div className="page-skel__chips" aria-hidden>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className={`page-skel__chip${i < 2 ? ' page-skel__chip--wide' : ''}`} />
        ))}
      </div>
      <div className="post-list">
        {Array.from({ length: 3 }, (_, i) => (
          <PostCardSkeleton key={i} media />
        ))}
      </div>
    </SkelStatus>
  )
}

export function MePageSkeleton() {
  return (
    <SkelStatus className="me-skel">
      <div className="me-skel__profile">
        <Skeleton round className="me-skel__avatar" />
        <div className="me-skel__text">
          <Skeleton className="me-skel__name" />
          <Skeleton className="me-skel__role" />
        </div>
      </div>
      {[3, 3, 1, 2].map((rows, gi) => (
        <div key={gi} className="me-skel__group">
          {Array.from({ length: rows }, (_, ri) => (
            <div key={ri} className="me-skel__row">
              <Skeleton className="me-skel__icon" />
              <Skeleton className="me-skel__label" />
            </div>
          ))}
        </div>
      ))}
    </SkelStatus>
  )
}

export function NetworkListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <SkelStatus className="page-skel">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="network-skel__row">
          <Skeleton round className="network-skel__avatar" />
          <div className="network-skel__body">
            <Skeleton className="network-skel__name" />
            <Skeleton className="network-skel__role" />
          </div>
        </div>
      ))}
    </SkelStatus>
  )
}

export function ListRowsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <SkelStatus className="page-skel s-card" style={{ padding: '0.5rem 0.85rem' }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="list-skel__row">
          <Skeleton round className="list-skel__avatar" />
          <Skeleton className="list-skel__line" />
        </div>
      ))}
    </SkelStatus>
  )
}

export function WalletPageSkeleton() {
  return (
    <SkelStatus className="page-skel">
      <div className="wallet-skel__balance">
        <Skeleton className="wallet-skel__label" />
        <Skeleton className="wallet-skel__value" />
      </div>
      <div className="s-card" style={{ padding: '0.5rem 0.85rem' }}>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="list-skel__row">
            <Skeleton round className="list-skel__avatar" />
            <Skeleton className="list-skel__line" />
          </div>
        ))}
      </div>
    </SkelStatus>
  )
}

export function ProfilePageSkeleton() {
  return (
    <SkelStatus className="page-skel">
      <div className="profile-skel__hero">
        <Skeleton round className="profile-skel__avatar" />
        <Skeleton className="profile-skel__name" />
        <Skeleton className="profile-skel__role" />
      </div>
      <div className="page-skel__chips" aria-hidden>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="page-skel__chip page-skel__chip--wide" />
        ))}
      </div>
      <PostListSkeleton count={2} />
    </SkelStatus>
  )
}

export function PostDetailSkeleton() {
  return (
    <SkelStatus className="page-skel">
      <PostCardSkeleton flat />
      <Skeleton className="post-skel__media" style={{ marginTop: '0.75rem' }} />
    </SkelStatus>
  )
}

export function SettingsPanelSkeleton() {
  return (
    <SkelStatus className="settings-skel">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="settings-skel__block" />
      ))}
    </SkelStatus>
  )
}

export function AutomationsPageSkeleton() {
  return (
    <SkelStatus className="page-skel">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="automation-skel__card">
          <Skeleton className="automation-skel__title" />
          <Skeleton className="automation-skel__body" />
        </div>
      ))}
    </SkelStatus>
  )
}

export function HubTabRouteSkeleton({ tab }: { tab: HubTab }) {
  return (
    <div className="eh-hub-page">
      <div className="profile-hub profile-hub--route">
        <header className="profile-hub__head profile-hub__head--route">
          <Skeleton className="hub-skel__title" />
        </header>
        <div className="profile-hub__panel profile-hub__panel--me-app">
          {tab === 'card' ? <MePageSkeleton /> : null}
          {tab === 'network' ? (
            <div className="profile-hub__panel profile-hub__panel--network">
              <NetworkListSkeleton />
            </div>
          ) : null}
          {tab === 'messages' ? (
            <div className="hub-skel__dm">
              <DmInboxSkeleton />
            </div>
          ) : null}
          {tab === 'settings' ? (
            <div className="profile-hub__panel profile-hub__panel--settings">
              <SettingsPanelSkeleton />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}