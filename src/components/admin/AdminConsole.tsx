'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { BackButton } from '@/components/BackButton'

const STORAGE_KEY = 'egohex.admin.opsToken'

type Overview = {
  generatedAt: string
  mongo: string
  counts: Record<string, number>
  ecoin: { totalBalance: number; platformWallet: number }
  recentUsers: { id: string; phoneMasked: string; displayName: string; createdAt: string }[]
  recentSearches: { query: string; userId: string | null; matchedCount: number; createdAt: string }[]
}

export function AdminConsole() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [draft, setDraft] = useState('')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEY) : null
    if (saved) setToken(saved)
  }, [])

  const load = useCallback(async (bearer: string) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${bearer}` },
      })
      const body = (await res.json().catch(() => ({}))) as Overview & { error?: string }
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
      setOverview(body)
    } catch (e) {
      setOverview(null)
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (token) void load(token)
  }, [token, load])

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault()
    const t = draft.trim()
    if (!t) return
    sessionStorage.setItem(STORAGE_KEY, t)
    setToken(t)
  }

  const handleLogout = () => {
    sessionStorage.removeItem(STORAGE_KEY)
    setToken('')
    setOverview(null)
    setDraft('')
  }

  if (!token) {
    return (
      <main className="admin">
        <div className="admin__shell admin__shell--narrow">
          <p className="admin__eyebrow">EgoHex Ops</p>
          <h1 className="admin__title">运维后台</h1>
          <p className="admin__lead">输入服务器配置的 <code>ADMIN_OPS_TOKEN</code>，仅用于站内运营查看。</p>
          <form className="admin__form" onSubmit={handleUnlock}>
            <label className="admin__label">
              运维令牌
              <input
                type="password"
                className="admin__input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                autoComplete="off"
                placeholder="Bearer 密钥"
              />
            </label>
            <button type="submit" className="admin__primary">
              进入
            </button>
          </form>
          <BackButton onClick={() => router.push('/')} label="返回首页" className="admin__back" />
        </div>
      </main>
    )
  }

  return (
    <main className="admin">
      <div className="admin__shell">
        <header className="admin__head">
          <div>
            <p className="admin__eyebrow">EgoHex Ops</p>
            <h1 className="admin__title">数据概览</h1>
            {overview ? (
              <p className="admin__meta">
                Mongo <strong>{overview.mongo}</strong> · 更新于{' '}
                {new Date(overview.generatedAt).toLocaleString('zh-CN')}
              </p>
            ) : null}
          </div>
          <div className="admin__head-actions">
            <button type="button" className="admin__ghost" disabled={loading} onClick={() => void load(token)}>
              {loading ? '刷新中…' : '刷新'}
            </button>
            <button type="button" className="admin__ghost" onClick={handleLogout}>
              退出
            </button>
          </div>
        </header>

        {error ? (
          <p className="admin__error" role="alert">
            {error}
          </p>
        ) : null}

        {overview ? (
          <>
            <section className="admin__grid" aria-label="统计">
              {[
                ['注册用户', overview.counts.users],
                ['名片', overview.counts.userCards],
                ['人脉边', overview.counts.connections],
                ['私信条数', overview.counts.dmMessages],
                ['检索次数', overview.counts.searches],
                ['解锁订单', overview.counts.networkPurchases],
                ['公开账户', overview.counts.publicAccounts],
                ['人设（库内）', overview.counts.aiPersonas],
                ['实时合成', overview.counts.syntheticRuntime],
              ].map(([label, value]) => (
                <div key={label as string} className="admin__stat">
                  <p className="admin__stat-label">{label}</p>
                  <p className="admin__stat-value">{value as number}</p>
                </div>
              ))}
            </section>

            <section className="admin__ecoin">
              <p>
                E-Coin 流通总量 <strong>{overview.ecoin.totalBalance.toLocaleString('zh-CN')}</strong>
              </p>
              <p className="admin__muted">
                平台池 <strong>{overview.ecoin.platformWallet.toLocaleString('zh-CN')}</strong>
              </p>
            </section>

            <div className="admin__columns">
              <section>
                <h2 className="admin__section-title">最近注册</h2>
                <ul className="admin__table">
                  {overview.recentUsers.map((u) => (
                    <li key={u.id}>
                      <span className="admin__cell-name">{u.displayName}</span>
                      <span className="admin__cell-muted">{u.phoneMasked}</span>
                      <time className="admin__cell-time" dateTime={u.createdAt}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString('zh-CN') : '—'}
                      </time>
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <h2 className="admin__section-title">最近检索</h2>
                <ul className="admin__table">
                  {overview.recentSearches.map((s, i) => (
                    <li key={`${s.createdAt}-${i}`}>
                      <span className="admin__cell-name">{s.query || '（空）'}</span>
                      <span className="admin__cell-muted">{s.matchedCount} 条匹配</span>
                      <time className="admin__cell-time" dateTime={s.createdAt}>
                        {s.createdAt ? new Date(s.createdAt).toLocaleString('zh-CN') : '—'}
                      </time>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </>
        ) : loading ? (
          <p className="admin__muted">加载中…</p>
        ) : null}

        <footer className="admin__foot">
          <a href="/">返回站点</a>
          <span className="admin__muted">灌库请在服务器执行 deploy/seed-on-server.sh</span>
        </footer>
      </div>
    </main>
  )
}