'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fetchLedger } from '@/api/social'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { formatNumber, formatRelative } from '@/lib/socialFormat'
import type { LedgerItem } from '@/types/profileView'
import { EmptyState } from '@/components/EmptyState'
import { WalletPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { PageShell } from './PageShell'

export function WalletPage() {
  const { user, loading: authLoading } = useAuth()
  const { locale, m } = useLocale()
  const s = m.social
  const w = s.wallet
  const [data, setData] = useState<{ balance: number; items: LedgerItem[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading || !user) return
    void fetchLedger()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : s.common.loadFailed))
  }, [authLoading, user, s.common.loadFailed])

  const label = (it: LedgerItem) => {
    const name = it.counterpart?.name ?? ''
    if (it.kind === 'public_account') return w.kinds.publicAccount
    if (it.kind === 'network_unlock') {
      if (it.role === 'buyer') return w.kinds.unlockPaid(name)
      if (it.role === 'target') return w.kinds.unlockIncome(name)
      if (it.role === 'inviter') return w.kinds.inviterIncome(name)
      if (it.role === 'path') return w.kinds.pathIncome(name)
    }
    return w.kinds.other
  }

  return (
    <PageShell title={w.title}>
      {!authLoading && !user ? (
        <EmptyState inCard description={s.common.signInRequired}>
          <a className="s-btn s-btn--primary" href="/?auth=1">
            {s.common.signIn}
          </a>
        </EmptyState>
      ) : null}
      {error ? <p className="s-error">{error}</p> : null}
      {authLoading || (user && !data && !error) ? <WalletPageSkeleton /> : null}
      {data ? (
        <>
          <section className="wallet-head s-card">
            <div className="wallet-head__label">{w.balance}</div>
            <div className="wallet-head__value">
              {formatNumber(data.balance, locale)} <span className="wallet-head__unit">EHC</span>
            </div>
            <p className="wallet-head__hint">{w.howToEarn}</p>
          </section>
          {data.items.length ? (
            <ul className="s-list s-card">
              {data.items.map((it) => (
                <li key={it.id} className="s-list__item">
                  <span className="s-list__main">
                    {it.counterpart ? (
                      <Link href={`/u/${it.counterpart.id}`} style={{ color: 'inherit' }}>
                        {label(it)}
                      </Link>
                    ) : (
                      label(it)
                    )}
                    <span className="s-list__time">{formatRelative(it.createdAt, locale, m)}</span>
                  </span>
                  <span className={`s-list__amount ${it.amount >= 0 ? 's-list__amount--in' : 's-list__amount--out'}`}>
                    {it.amount >= 0 ? '+' : '−'}
                    {formatNumber(Math.abs(it.amount), locale)}
                    <span className="s-list__unit">EHC</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState inCard description={w.empty} />
          )}
        </>
      ) : null}
    </PageShell>
  )
}
