'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { fetchLedger } from '@/api/social'
import { api } from '@/api/http'
import { useAuth } from '@/context/AuthContext'
import { useLocale } from '@/context/LocaleContext'
import { formatNumber, formatRelative } from '@/lib/socialFormat'
import type { LedgerItem } from '@/types/profileView'
import { EmptyState } from '@/components/EmptyState'
import { WalletPageSkeleton } from '@/components/skeletons/PageSkeletons'
import { PageShell } from './PageShell'

type TaskStatus = { id: 'checkin' | 'profile' | 'first_post'; reward: number; claimed: boolean; eligible: boolean }

export function WalletPage() {
  const { user, loading: authLoading } = useAuth()
  const { locale, m } = useLocale()
  const s = m.social
  const w = s.wallet
  const [data, setData] = useState<{ balance: number; items: LedgerItem[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tasks, setTasks] = useState<TaskStatus[] | null>(null)
  const [claiming, setClaiming] = useState<string | null>(null)

  const loadTasks = () => api<{ tasks: TaskStatus[] }>('/api/tasks').then((r) => setTasks(r.tasks)).catch(() => setTasks([]))

  useEffect(() => {
    if (authLoading || !user) return
    void loadTasks()
  }, [authLoading, user])

  const claim = async (taskId: string) => {
    if (claiming) return
    setClaiming(taskId)
    try {
      await api('/api/tasks/claim', { body: { taskId } })
      await Promise.all([fetchLedger().then(setData), loadTasks()])
    } catch (e) {
      setError(e instanceof Error ? e.message : s.common.loadFailed)
    } finally {
      setClaiming(null)
    }
  }

  useEffect(() => {
    if (authLoading || !user) return
    void fetchLedger()
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : s.common.loadFailed))
  }, [authLoading, user, s.common.loadFailed])

  const label = (it: LedgerItem) => {
    const name = it.counterpart?.name ?? ''
    if (it.kind === 'public_account') return w.kinds.publicAccount
    if (it.kind === 'task_reward') return w.kinds.taskReward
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
          <section className="wallet-tasks s-card">
            <h2 className="wallet-tasks__title">{w.tasksTitle}</h2>
            <ul className="wallet-tasks__list">
              {(tasks ?? []).map((t) => (
                <li key={t.id} className="wallet-tasks__item">
                  <span className="wallet-tasks__name">{w.tasks[t.id]}</span>
                  <span className="wallet-tasks__reward">{w.tasks.reward(formatNumber(t.reward, locale))}</span>
                  {t.claimed ? (
                    <span className="wallet-tasks__state">{w.tasks.claimed}</span>
                  ) : t.eligible ? (
                    <button
                      type="button"
                      className="s-btn s-btn--primary s-btn--sm"
                      disabled={claiming === t.id}
                      onClick={() => void claim(t.id)}
                    >
                      {claiming === t.id ? '…' : w.tasks.claim}
                    </button>
                  ) : (
                    <span className="wallet-tasks__state">{w.tasks.locked}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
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
