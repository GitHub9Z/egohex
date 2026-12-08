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
  today?: {
    registrations: number
    activeUsers: number
    posts: number
    dmMessages: number
    events: number
    topPaths: { path: string; views: number }[]
  }
}

type UserSummary = {
  id: string
  phoneMasked: string
  displayName: string
  createdAt: string
  isAiPersona: boolean
  tags: string[]
  posts: number
  connections: number
  followers: number
  following: number
  balance: number
  lastActiveAt: string | null
}

type EventRow = {
  id: string
  userId: string | null
  userName: string
  type: string
  path: string
  meta: Record<string, string | number | boolean>
  createdAt: string
}

type UserDetail = UserSummary & {
  card: {
    role: string
    bio: string
    region: string
    image: string
    isPublicAccount: boolean
    tagItems: { category: string; tag: string; level: number; verified: boolean }[]
  } | null
  dmMessages: number
  purchases: number
  searches: number
  connectionsList: { id: string; name: string; role: string; since: string }[]
  followersList: { id: string; name: string; since: string }[]
  followingList: { id: string; name: string; since: string }[]
  postsList: {
    id: string
    type: string
    title: string
    excerpt: string
    createdAt: string
    likeCount: number
    commentCount: number
  }[]
  ledger: { id: string; kind: string; role: string; amount: number; createdAt: string; counterpart: { id: string; name: string } | null }[]
  automations: { id: string; prompt: string; frequency: string; enabled: boolean; lastRunAt?: string; lastError?: string }[]
  events: EventRow[]
}

type Tab = 'overview' | 'users' | 'events'

const fmt = (iso: string | null | undefined, withTime = true) =>
  iso ? new Date(iso).toLocaleString('zh-CN', withTime ? undefined : { dateStyle: 'short' }) : '—'

export function AdminConsole() {
  const router = useRouter()
  const [token, setToken] = useState('')
  const [draft, setDraft] = useState('')
  const [tab, setTab] = useState<Tab>('overview')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [users, setUsers] = useState<UserSummary[] | null>(null)
  const [userQuery, setUserQuery] = useState('')
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [events, setEvents] = useState<EventRow[] | null>(null)
  const [eventUser, setEventUser] = useState('')
  const [eventType, setEventType] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? sessionStorage.getItem(STORAGE_KEY) : null
    if (saved) setToken(saved)
  }, [])

  const request = useCallback(
    async <T,>(path: string, bearer: string): Promise<T> => {
      const res = await fetch(path, { headers: { Authorization: `Bearer ${bearer}` } })
      const body = (await res.json().catch(() => ({}))) as T & { error?: string }
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
      return body
    },
    [],
  )

  const loadOverview = useCallback(
    async (bearer: string) => {
      setLoading(true)
      setError(null)
      try {
        setOverview(await request<Overview>('/api/admin/overview', bearer))
      } catch (e) {
        setOverview(null)
        setError(e instanceof Error ? e.message : '加载失败')
      } finally {
        setLoading(false)
      }
    },
    [request],
  )

  const loadUsers = useCallback(
    async (bearer: string, q = '') => {
      setLoading(true)
      setError(null)
      try {
        const data = await request<{ users: UserSummary[] }>(
          `/api/admin/users?q=${encodeURIComponent(q)}&limit=50`,
          bearer,
        )
        setUsers(data.users)
      } catch (e) {
        setError(e instanceof Error ? e.message : '加载失败')
      } finally {
        setLoading(false)
      }
    },
    [request],
  )

  const loadDetail = useCallback(
    async (bearer: string, id: string) => {
      setError(null)
      try {
        const data = await request<{ user: UserDetail }>(`/api/admin/users/${encodeURIComponent(id)}`, bearer)
        setDetail(data.user)
      } catch (e) {
        setDetail(null)
        setError(e instanceof Error ? e.message : '加载失败')
      }
    },
    [request],
  )

  const loadEvents = useCallback(
    async (bearer: string, userId = '', type = '') => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({ limit: '150' })
        if (userId.trim()) params.set('userId', userId.trim())
        if (type.trim()) params.set('type', type.trim())
        const data = await request<{ events: EventRow[] }>(`/api/admin/events?${params}`, bearer)
        setEvents(data.events)
      } catch (e) {
        setError(e instanceof Error ? e.message : '加载失败')
      } finally {
        setLoading(false)
      }
    },
    [request],
  )

  useEffect(() => {
    if (!token) return
    void loadOverview(token)
    void loadUsers(token)
    void loadEvents(token)
  }, [token, loadOverview, loadUsers, loadEvents])

  const openUser = (id: string) => {
    setTab('users')
    void loadDetail(token, id)
  }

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
    setUsers(null)
    setEvents(null)
    setDetail(null)
    setDraft('')
  }

  if (!token) {
    return (
      <main className="admin">
        <div className="admin__shell admin__shell--narrow">
          <p className="admin__eyebrow">EgoHex Ops</p>
          <h1 className="admin__title">运维后台</h1>
          <p className="admin__lead">输入固定后台口令（默认 admin），仅用于站内运营查看。</p>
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
            <h1 className="admin__title">运维后台</h1>
            {overview ? (
              <p className="admin__meta">
                Mongo <strong>{overview.mongo}</strong> · 更新于 {fmt(overview.generatedAt)}
              </p>
            ) : null}
          </div>
          <div className="admin__head-actions">
            <button
              type="button"
              className="admin__ghost"
              disabled={loading}
              onClick={() => {
                void loadOverview(token)
                if (tab === 'users') void loadUsers(token, userQuery)
                if (tab === 'events') void loadEvents(token, eventUser, eventType)
              }}
            >
              {loading ? '刷新中…' : '刷新'}
            </button>
            <button type="button" className="admin__ghost" onClick={handleLogout}>
              退出
            </button>
          </div>
        </header>

        <nav className="admin__tabs" aria-label="后台栏目">
          {(
            [
              ['overview', '概览'],
              ['users', '用户'],
              ['events', '事件流'],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`admin__tab${tab === key ? ' is-active' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>

        {error ? (
          <p className="admin__error" role="alert">
            {error}
          </p>
        ) : null}

        {tab === 'overview' ? (
          overview ? (
            <>
              <section className="admin__grid" aria-label="今日数据">
                {[
                  ['今日注册', overview.today?.registrations ?? 0],
                  ['今日活跃', overview.today?.activeUsers ?? 0],
                  ['今日发帖', overview.today?.posts ?? 0],
                  ['今日私信', overview.today?.dmMessages ?? 0],
                  ['今日事件', overview.today?.events ?? 0],
                ].map(([label, value]) => (
                  <div key={label as string} className="admin__stat">
                    <p className="admin__stat-label">{label}</p>
                    <p className="admin__stat-value">{value as number}</p>
                  </div>
                ))}
              </section>

              <section className="admin__grid" aria-label="总量">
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
                  EHC 流通总量 <strong>{overview.ecoin.totalBalance.toLocaleString('zh-CN')}</strong>
                </p>
                <p className="admin__muted">
                  平台池 <strong>{overview.ecoin.platformWallet.toLocaleString('zh-CN')}</strong>
                </p>
              </section>

              <div className="admin__columns">
                <section>
                  <h2 className="admin__section-title">今日热门路径</h2>
                  <ul className="admin__table">
                    {(overview.today?.topPaths ?? []).map((p) => (
                      <li key={p.path}>
                        <span className="admin__cell-name">{p.path}</span>
                        <span className="admin__cell-muted">{p.views} 次</span>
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
                          {fmt(s.createdAt)}
                        </time>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <section>
                <h2 className="admin__section-title">最近注册</h2>
                <ul className="admin__table">
                  {overview.recentUsers.map((u) => (
                    <li key={u.id}>
                      <button type="button" className="admin__cell-link" onClick={() => openUser(u.id)}>
                        {u.displayName || u.phoneMasked}
                      </button>
                      <span className="admin__cell-muted">{u.phoneMasked}</span>
                      <time className="admin__cell-time" dateTime={u.createdAt}>
                        {fmt(u.createdAt, false)}
                      </time>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          ) : loading ? (
            <p className="admin__muted">加载中…</p>
          ) : null
        ) : null}

        {tab === 'users' ? (
          <>
            <form
              className="admin__search"
              onSubmit={(e) => {
                e.preventDefault()
                void loadUsers(token, userQuery)
              }}
            >
              <input
                className="admin__input"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="搜索昵称或掩码手机号"
              />
              <button type="submit" className="admin__primary admin__primary--sm" disabled={loading}>
                搜索
              </button>
            </form>

            {detail ? (
              <section className="admin__detail" aria-label="用户详情">
                <div className="admin__detail-head">
                  <div>
                    <h2 className="admin__section-title">{detail.displayName || detail.phoneMasked}</h2>
                    <p className="admin__muted">
                      {detail.phoneMasked} · 注册 {fmt(detail.createdAt)} · 最近活跃 {fmt(detail.lastActiveAt)}
                    </p>
                    {detail.card ? (
                      <p className="admin__muted">
                        {[detail.card.role, detail.card.region, detail.card.bio].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                    {detail.tags.length ? (
                      <p className="admin__muted">标签：{detail.tags.join(' · ')}</p>
                    ) : null}
                  </div>
                  <button type="button" className="admin__ghost" onClick={() => setDetail(null)}>
                    关闭
                  </button>
                </div>

                <div className="admin__detail-stats">
                  {[
                    ['贴文', detail.posts],
                    ['人脉', detail.connections],
                    ['关注者', detail.followers],
                    ['关注', detail.following],
                    ['私信', detail.dmMessages],
                    ['解锁', detail.purchases],
                    ['检索', detail.searches],
                    ['EHC', detail.balance],
                  ].map(([label, value]) => (
                    <div key={label as string} className="admin__stat admin__stat--compact">
                      <p className="admin__stat-label">{label}</p>
                      <p className="admin__stat-value">{value as number}</p>
                    </div>
                  ))}
                </div>

                <div className="admin__columns">
                  <section>
                    <h3 className="admin__section-title">操作路径</h3>
                    <ul className="admin__events">
                      {detail.events.map((e) => (
                        <li key={e.id}>
                          <time className="admin__cell-time" dateTime={e.createdAt}>
                            {fmt(e.createdAt)}
                          </time>
                          <span className="admin__event-type">{e.type}</span>
                          <span className="admin__cell-muted">{e.path}</span>
                          {Object.keys(e.meta).length ? (
                            <span className="admin__cell-muted">
                              {Object.entries(e.meta)
                                .map(([k, v]) => `${k}=${v}`)
                                .join(' · ')}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h3 className="admin__section-title">贴文</h3>
                    <ul className="admin__table">
                      {detail.postsList.map((p) => (
                        <li key={p.id}>
                          <a className="admin__cell-link" href={`/p/${p.id}`} target="_blank" rel="noreferrer">
                            {p.title || p.excerpt || p.type}
                          </a>
                          <span className="admin__cell-muted">赞 {p.likeCount}</span>
                          <time className="admin__cell-time" dateTime={p.createdAt}>
                            {fmt(p.createdAt, false)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>

                <div className="admin__columns">
                  <section>
                    <h3 className="admin__section-title">人脉（{detail.connectionsList.length}）</h3>
                    <ul className="admin__table">
                      {detail.connectionsList.map((c) => (
                        <li key={c.id}>
                          <button type="button" className="admin__cell-link" onClick={() => openUser(c.id)}>
                            {c.name}
                          </button>
                          <span className="admin__cell-muted">{c.role}</span>
                          <time className="admin__cell-time" dateTime={c.since}>
                            {fmt(c.since, false)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h3 className="admin__section-title">关注 / 关注者</h3>
                    <p className="admin__muted">关注了 {detail.followingList.length} 人</p>
                    <ul className="admin__table">
                      {detail.followingList.slice(0, 10).map((f) => (
                        <li key={f.id}>
                          <button type="button" className="admin__cell-link" onClick={() => openUser(f.id)}>
                            {f.name}
                          </button>
                          <time className="admin__cell-time" dateTime={f.since}>
                            {fmt(f.since, false)}
                          </time>
                        </li>
                      ))}
                    </ul>
                    <p className="admin__muted">被 {detail.followersList.length} 人关注</p>
                    <ul className="admin__table">
                      {detail.followersList.slice(0, 10).map((f) => (
                        <li key={f.id}>
                          <button type="button" className="admin__cell-link" onClick={() => openUser(f.id)}>
                            {f.name}
                          </button>
                          <time className="admin__cell-time" dateTime={f.since}>
                            {fmt(f.since, false)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>

                <div className="admin__columns">
                  <section>
                    <h3 className="admin__section-title">钱包流水</h3>
                    <ul className="admin__table">
                      {detail.ledger.map((l) => (
                        <li key={l.id}>
                          <span className={`admin__amount${l.amount < 0 ? ' is-out' : ''}`}>
                            {l.amount > 0 ? '+' : ''}
                            {l.amount}
                          </span>
                          <span className="admin__cell-muted">{l.role}</span>
                          <span className="admin__cell-muted">{l.counterpart?.name ?? ''}</span>
                          <time className="admin__cell-time" dateTime={l.createdAt}>
                            {fmt(l.createdAt, false)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h3 className="admin__section-title">自动化任务</h3>
                    <ul className="admin__table">
                      {detail.automations.map((a) => (
                        <li key={a.id}>
                          <span className="admin__cell-name">{a.prompt}</span>
                          <span className="admin__cell-muted">
                            {a.frequency} · {a.enabled ? '启用' : '停用'} · 上次 {fmt(a.lastRunAt)}
                          </span>
                          {a.lastError ? <span className="admin__cell-muted">失败：{a.lastError}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </section>
            ) : null}

            {users ? (
              <ul className="admin__table admin__table--users">
                {users.map((u) => (
                  <li key={u.id}>
                    <button type="button" className="admin__cell-link" onClick={() => void loadDetail(token, u.id)}>
                      {u.displayName || u.phoneMasked}
                      {u.isAiPersona ? <span className="admin__pill">AI</span> : null}
                    </button>
                    <span className="admin__cell-muted">{u.phoneMasked}</span>
                    <span className="admin__cell-muted">贴文 {u.posts}</span>
                    <span className="admin__cell-muted">人脉 {u.connections}</span>
                    <span className="admin__cell-muted">余额 {u.balance}</span>
                    <span className="admin__cell-muted">活跃 {fmt(u.lastActiveAt)}</span>
                  </li>
                ))}
              </ul>
            ) : loading ? (
              <p className="admin__muted">加载中…</p>
            ) : null}

          </>
        ) : null}

        {tab === 'events' ? (
          <>
            <form
              className="admin__search"
              onSubmit={(e) => {
                e.preventDefault()
                void loadEvents(token, eventUser, eventType)
              }}
            >
              <input
                className="admin__input"
                value={eventUser}
                onChange={(e) => setEventUser(e.target.value)}
                placeholder="按 userId 过滤（可空）"
              />
              <input
                className="admin__input"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                placeholder="按事件类型（如 pageview）"
              />
              <button type="submit" className="admin__primary admin__primary--sm" disabled={loading}>
                筛选
              </button>
            </form>
            <ul className="admin__events">
              {(events ?? []).map((e) => (
                <li key={e.id}>
                  <time className="admin__cell-time" dateTime={e.createdAt}>
                    {fmt(e.createdAt)}
                  </time>
                  <span className="admin__event-type">{e.type}</span>
                  <span className="admin__cell-name">{e.userName || e.userId || '匿名'}</span>
                  <span className="admin__cell-muted">{e.path}</span>
                  {Object.keys(e.meta).length ? (
                    <span className="admin__cell-muted">
                      {Object.entries(e.meta)
                        .map(([k, v]) => `${k}=${v}`)
                        .join(' · ')}
                    </span>
                  ) : null}
                  {e.userId ? (
                    <button type="button" className="admin__cell-link" onClick={() => openUser(e.userId!)}>
                      查看用户
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <footer className="admin__foot">
          <a href="/">返回站点</a>
          <span className="admin__muted">灌库请在服务器执行 deploy/seed-on-server.sh</span>
        </footer>
      </div>
    </main>
  )
}
