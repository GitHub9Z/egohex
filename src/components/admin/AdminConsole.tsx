'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, BadgeDollarSign, BarChart3, Database, Flag, LogOut, RefreshCw, Search, Users, Wallet, X } from 'lucide-react'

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
  postsList: { id: string; type: string; title: string; excerpt: string; createdAt: string; likeCount: number; commentCount: number }[]
  ledger: { id: string; kind: string; role: string; amount: number; createdAt: string; counterpart: { id: string; name: string } | null }[]
  automations: { id: string; prompt: string; frequency: string; enabled: boolean; lastRunAt?: string; lastError?: string }[]
  events: EventRow[]
}

type Tab = 'overview' | 'users' | 'events' | 'sponsors' | 'withdrawals' | 'reports'

const fmt = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'

const nav: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: '数据概览', icon: BarChart3 },
  { id: 'users', label: '用户管理', icon: Users },
  { id: 'events', label: '事件流', icon: Activity },
  { id: 'sponsors', label: '赞助商', icon: BadgeDollarSign },
  { id: 'withdrawals', label: '提现审核', icon: Wallet },
  { id: 'reports', label: '举报处理', icon: Flag },
]

export function AdminConsole() {
  const [token, setToken] = useState('')
  const [draft, setDraft] = useState('')
  const [tab, setTab] = useState<Tab>('overview')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [users, setUsers] = useState<UserSummary[] | null>(null)
  const [userQuery, setUserQuery] = useState('')
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [events, setEvents] = useState<EventRow[] | null>(null)
  const [sponsors, setSponsors] = useState<{ id: string; name: string; logo: string; perRead: number; perLike: number; active: boolean }[] | null>(null)
  const [withdrawals, setWithdrawals] = useState<{ id: string; userName: string; amount: number; account: string; status: string; createdAt: string }[] | null>(null)
  const [reports, setReports] = useState<{ id: string; postId: string; reporterId: string; reason: string; status: string; createdAt: string; post: { body: string; authorId: string } | null }[] | null>(null)
  const [eventUser, setEventUser] = useState('')
  const [eventType, setEventType] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<EventRow | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (saved) setToken(saved)
  }, [])

  const request = useCallback(async <T,>(path: string, bearer: string): Promise<T> => {
    const res = await fetch(path, { headers: { Authorization: `Bearer ${bearer}` } })
    const body = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`)
    return body
  }, [])

  const loadOverview = useCallback(async (bearer: string) => {
    setLoading(true); setError(null)
    try { setOverview(await request<Overview>('/api/admin/overview', bearer)) }
    catch (e) { setOverview(null); setError(e instanceof Error ? e.message : '加载失败') }
    finally { setLoading(false) }
  }, [request])

  const loadUsers = useCallback(async (bearer: string, q = '') => {
    setLoading(true); setError(null)
    try {
      const data = await request<{ users: UserSummary[] }>(`/api/admin/users?q=${encodeURIComponent(q)}&limit=50`, bearer)
      setUsers(data.users)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
    finally { setLoading(false) }
  }, [request])

  const loadSponsors = useCallback(async (bearer: string) => {
    try {
      const data = await request<{ sponsors: typeof sponsors extends null ? never : { id: string; name: string; logo: string; perRead: number; perLike: number; active: boolean }[] }>('/api/admin/sponsors', bearer)
      setSponsors(data.sponsors)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
  }, [request])

  const loadWithdrawals = useCallback(async (bearer: string) => {
    try {
      const data = await request<{ withdrawals: { id: string; userName: string; amount: number; account: string; status: string; createdAt: string }[] }>('/api/admin/withdrawals', bearer)
      setWithdrawals(data.withdrawals)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
  }, [request])

  const loadReports = useCallback(async (bearer: string) => {
    try {
      const data = await request<{ reports: typeof reports extends null ? never : { id: string; postId: string; reporterId: string; reason: string; status: string; createdAt: string; post: { body: string; authorId: string } | null }[] }>('/api/admin/reports', bearer)
      setReports(data.reports)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
  }, [request])

  const loadEvents = useCallback(async (bearer: string, userId = '', type = '') => {
    setLoading(true); setError(null)
    try {
      const params = new URLSearchParams({ limit: '150' })
      if (userId.trim()) params.set('userId', userId.trim())
      if (type.trim()) params.set('type', type.trim())
      const data = await request<{ events: EventRow[] }>(`/api/admin/events?${params}`, bearer)
      setEvents(data.events)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
    finally { setLoading(false) }
  }, [request])

  useEffect(() => {
    if (!token) return
    void loadOverview(token); void loadUsers(token); void loadEvents(token); void loadSponsors(token); void loadWithdrawals(token); void loadReports(token)
  }, [token, loadOverview, loadUsers, loadEvents, loadSponsors, loadWithdrawals, loadReports])

  const openUser = async (id: string) => {
    try {
      const data = await request<{ user: UserDetail }>(`/api/admin/users/${encodeURIComponent(id)}`, token)
      setDetail(data.user)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
  }

  const jumpToUserEvents = (userId: string) => {
    setTab('events')
    setEventUser(userId)
    setSelectedEvent(null)
    void loadEvents(token, userId, '')
  }

  const kpis = useMemo(() => [
    { label: '今日注册', value: overview?.today?.registrations ?? 0 },
    { label: '今日活跃', value: overview?.today?.activeUsers ?? 0 },
    { label: '今日发帖', value: overview?.today?.posts ?? 0 },
    { label: '今日私信', value: overview?.today?.dmMessages ?? 0 },
  ], [overview])

  if (!token) {
    return (
      <main className="console console--login">
        <div className="console-login">
          <div className="console-login__brand"><Database size={22} /> EgoHex Console</div>
          <h1>数据后台</h1>
          <p>输入运维令牌进入，仅限站内运营使用。</p>
          <form onSubmit={(e) => {
            e.preventDefault()
            const t = draft.trim()
            if (!t) return
            sessionStorage.setItem(STORAGE_KEY, t)
            setToken(t)
          }}>
            <input type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="运维令牌" autoFocus />
            <button type="submit">进入后台</button>
          </form>
        </div>
      </main>
    )
  }

  return (
    <main className="console">
      <aside className="console-side">
        <div className="console-side__brand"><Database size={20} /><span>EgoHex</span></div>
        <p className="console-side__eyebrow">CONSOLE</p>
        <nav>
          {nav.map((n) => {
            const Icon = n.icon
            return (
              <button key={n.id} type="button" className={tab === n.id ? 'is-active' : ''} onClick={() => setTab(n.id)}>
                <Icon size={17} /> {n.label}
              </button>
            )
          })}
        </nav>
        <div className="console-side__foot">
          <span className={`console-dot${overview ? ' is-online' : ''}`} />
          {overview ? `Mongo ${overview.mongo}` : '未连接'}
          <button type="button" onClick={() => { sessionStorage.removeItem(STORAGE_KEY); setToken('') }}>
            <LogOut size={15} /> 退出
          </button>
        </div>
      </aside>

      <section className="console-main">
        <header className="console-top">
          <div>
            <h1>{nav.find((n) => n.id === tab)?.label}</h1>
            <p>{overview ? `数据更新于 ${fmt(overview.generatedAt)}` : '正在加载'}</p>
          </div>
          <button type="button" className="console-btn" disabled={loading} onClick={() => {
            void loadOverview(token)
            if (tab === 'users') void loadUsers(token, userQuery)
            if (tab === 'events') void loadEvents(token, eventUser, eventType)
          }}>
            <RefreshCw size={15} /> {loading ? '刷新中' : '刷新'}
          </button>
        </header>

        {error ? <div className="console-error">{error}</div> : null}

        {tab === 'overview' ? (
          <div className="console-stack">
            <div className="kpi-grid">
              {kpis.map((k) => (
                <div key={k.label} className="kpi">
                  <p>{k.label}</p>
                  <strong>{k.value.toLocaleString('zh-CN')}</strong>
                  <span>今日</span>
                </div>
              ))}
            </div>

            <div className="kpi-grid kpi-grid--small">
              {[
                ['注册用户', overview?.counts.users ?? 0],
                ['名片', overview?.counts.userCards ?? 0],
                ['人脉边', overview?.counts.connections ?? 0],
                ['私信条数', overview?.counts.dmMessages ?? 0],
                ['检索次数', overview?.counts.searches ?? 0],
              ].map(([label, value]) => (
                <div key={label as string} className="kpi kpi--muted">
                  <p>{label}</p>
                  <strong>{(value as number).toLocaleString('zh-CN')}</strong>
                </div>
              ))}
            </div>

            <div className="console-grid">
              <section className="panel">
                <h2>最近注册</h2>
                <table>
                  <thead><tr><th>用户</th><th>手机</th><th>注册时间</th></tr></thead>
                  <tbody>
                    {(overview?.recentUsers ?? []).map((u) => (
                      <tr key={u.id} onClick={() => void openUser(u.id)}>
                        <td><span className="avatar">{u.displayName.slice(0, 1)}</span>{u.displayName}</td>
                        <td className="muted">{u.phoneMasked}</td>
                        <td className="muted">{fmt(u.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="panel">
                <h2>最近检索</h2>
                <table>
                  <thead><tr><th>关键词</th><th>结果</th><th>时间</th></tr></thead>
                  <tbody>
                    {(overview?.recentSearches ?? []).map((s, i) => (
                      <tr key={`${s.createdAt}-${i}`}>
                        <td>{s.query || '—'}</td>
                        <td className="muted">{s.matchedCount} 人</td>
                        <td className="muted">{fmt(s.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>

            <section className="panel">
              <h2>今日热门路径</h2>
              <div className="path-bars">
                {(overview?.today?.topPaths ?? []).map((p) => (
                  <div key={p.path} className="path-bar">
                    <span>{p.path}</span>
                    <div><i style={{ width: `${Math.min(100, p.views)}%` }} /></div>
                    <b>{p.views}</b>
                  </div>
                ))}
                {!overview?.today?.topPaths?.length ? <p className="muted">暂无数据</p> : null}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'users' ? (
          <div className="console-stack">
            <div className="toolbar">
              <div className="search-box">
                <Search size={16} />
                <input value={userQuery} onChange={(e) => setUserQuery(e.target.value)} placeholder="搜索名字 / 手机号 / 用户 ID" />
              </div>
              <button type="button" className="console-btn" onClick={() => void loadUsers(token, userQuery)}>搜索</button>
            </div>
            <section className="panel panel--flush">
              <table className="user-table">
                <thead>
                  <tr><th>用户</th><th>发布</th><th>人脉</th><th>粉丝</th><th>余额</th><th>最近活跃</th><th>加入时间</th></tr>
                </thead>
                <tbody>
                  {(users ?? []).map((u) => (
                    <tr key={u.id} onClick={() => jumpToUserEvents(u.id)} title="查看该用户事件流">
                      <td>
                        <div className="user-cell">
                          <span className="avatar">{u.displayName.slice(0, 1)}</span>
                          <span><strong>{u.displayName}</strong><small>{u.phoneMasked}</small></span>
                        </div>
                      </td>
                      <td>{u.posts}</td>
                      <td>{u.connections}</td>
                      <td>{u.followers}</td>
                      <td>{u.balance.toLocaleString('zh-CN')}</td>
                      <td className="muted">{fmt(u.lastActiveAt)}</td>
                      <td className="muted">{fmt(u.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : null}

        {tab === 'events' ? (
          <div className="console-stack">
            <div className="toolbar">
              <input className="field" value={eventUser} onChange={(e) => setEventUser(e.target.value)} placeholder="用户 ID" />
              <input className="field" value={eventType} onChange={(e) => setEventType(e.target.value)} placeholder="事件类型" />
              <button type="button" className="console-btn" onClick={() => void loadEvents(token, eventUser, eventType)}>筛选</button>
            </div>
            <section className="panel panel--flush">
              <table>
                <thead><tr><th>时间</th><th>用户</th><th>事件</th><th>路径</th><th>附加信息</th></tr></thead>
                <tbody>
                  {(events ?? []).map((e) => (
                    <tr key={e.id} onClick={() => setSelectedEvent(e)}>
                      <td className="muted">{fmt(e.createdAt)}</td>
                      <td>
                        <button
                          type="button"
                          className="console-link"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            if (e.userId) jumpToUserEvents(e.userId)
                          }}
                        >
                          {e.userName || e.userId?.slice(0, 8) || '游客'}
                        </button>
                      </td>
                      <td><span className="tag">{e.type}</span></td>
                      <td className="muted">{e.path}</td>
                      <td className="muted">{JSON.stringify(e.meta)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : null}

        {tab === 'sponsors' ? (
          <div className="console-stack">
            <div className="toolbar">
              <span className="muted">阅读/点赞收益单位：元；修改后保存生效</span>
              <button type="button" className="console-btn" onClick={() => {
                void fetch('/api/admin/sponsors', {
                  method: 'PUT',
                  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                  body: JSON.stringify({ sponsors }),
                }).then(() => loadSponsors(token))
              }}>保存赞助商</button>
            </div>
            <section className="panel panel--flush">
              <table>
                <thead><tr><th>Logo</th><th>名称</th><th>每次阅读</th><th>每次点赞</th><th>启用</th></tr></thead>
                <tbody>
                  {(sponsors ?? []).map((sp, i) => (
                    <tr key={sp.id}>
                      <td><img src={sp.logo} alt="" style={{ width: 22, height: 22, objectFit: 'contain' }} /></td>
                      <td><input className="field" value={sp.name} onChange={(e) => setSponsors((rows) => rows?.map((r, j) => j === i ? { ...r, name: e.target.value } : r) ?? null)} /></td>
                      <td><input className="field" type="number" step="0.01" value={sp.perRead} onChange={(e) => setSponsors((rows) => rows?.map((r, j) => j === i ? { ...r, perRead: Number(e.target.value) || 0 } : r) ?? null)} /></td>
                      <td><input className="field" type="number" step="0.01" value={sp.perLike} onChange={(e) => setSponsors((rows) => rows?.map((r, j) => j === i ? { ...r, perLike: Number(e.target.value) || 0 } : r) ?? null)} /></td>
                      <td><input type="checkbox" checked={sp.active} onChange={(e) => setSponsors((rows) => rows?.map((r, j) => j === i ? { ...r, active: e.target.checked } : r) ?? null)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : null}

        {tab === 'withdrawals' ? (
          <div className="console-stack">
            <section className="panel panel--flush">
              <table>
                <thead><tr><th>用户</th><th>金额</th><th>支付宝账号</th><th>状态</th><th>申请时间</th><th>操作</th></tr></thead>
                <tbody>
                  {(withdrawals ?? []).map((w) => (
                    <tr key={w.id}>
                      <td>{w.userName}</td>
                      <td>¥ {Number(w.amount).toFixed(2)}</td>
                      <td className="muted">{w.account}</td>
                      <td><span className="tag">{w.status === 'pending' ? '待审核' : w.status === 'approved' ? '待打款' : w.status === 'paid' ? '已打款' : '已驳回'}</span></td>
                      <td className="muted">{fmt(w.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {w.status === 'pending' ? (
                            <>
                              <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/withdrawals', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: w.id, action: 'approve' }) }).then(() => loadWithdrawals(token)) }}>通过</button>
                              <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/withdrawals', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: w.id, action: 'reject' }) }).then(() => loadWithdrawals(token)) }}>驳回</button>
                            </>
                          ) : w.status === 'approved' ? (
                            <>
                              <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/withdrawals', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: w.id, action: 'paid' }) }).then(() => loadWithdrawals(token)) }}>标记已打款</button>
                              <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/withdrawals', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: w.id, action: 'reject' }) }).then(() => loadWithdrawals(token)) }}>驳回退款</button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : null}

        {tab === 'reports' ? (
          <div className="console-stack">
            <section className="panel panel--flush">
              <table>
                <thead><tr><th>博客</th><th>作者</th><th>举报原因</th><th>时间</th><th>操作</th></tr></thead>
                <tbody>
                  {(reports ?? []).map((r) => (
                    <tr key={r.id}>
                      <td>{r.post?.body || r.postId}</td>
                      <td className="muted">{r.post?.authorId?.slice(0, 8) ?? '—'}</td>
                      <td>{r.reason || '—'}</td>
                      <td className="muted">{fmt(r.createdAt)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/reports', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, action: 'hide' }) }).then(() => loadReports(token)) }}>隐藏博客</button>
                          <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/reports', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, action: 'mute' }) }).then(() => loadReports(token)) }}>禁言24h</button>
                          <button type="button" className="console-btn" onClick={() => { void fetch('/api/admin/reports', { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, action: 'dismiss' }) }).then(() => loadReports(token)) }}>忽略</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        ) : null}
      </section>

      {selectedEvent ? (
        <>
          <button type="button" className="drawer-mask" aria-label="关闭" onClick={() => setSelectedEvent(null)} />
          <aside className="drawer">
            <header>
              <div>
                <h2>{selectedEvent.type}</h2>
                <p>{fmt(selectedEvent.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setSelectedEvent(null)} aria-label="关闭"><X size={18} /></button>
            </header>
            <div className="drawer-body">
              <div className="detail-stats">
                <div><p>用户</p><strong>{selectedEvent.userName || selectedEvent.userId?.slice(0, 8) || '游客'}</strong></div>
                <div><p>事件</p><strong>{selectedEvent.type}</strong></div>
                <div><p>路径</p><strong>{selectedEvent.path}</strong></div>
              </div>
              <h3>用户 ID</h3>
              <p className="muted">{selectedEvent.userId ?? '—'}</p>
              <h3>附加信息</h3>
              <pre className="event-meta">{JSON.stringify(selectedEvent.meta, null, 2)}</pre>
              {selectedEvent.userId ? (
                <button type="button" className="console-btn" onClick={() => jumpToUserEvents(selectedEvent.userId!)}>
                  查看该用户全部事件
                </button>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}

      {detail ? (
        <>
          <button type="button" className="drawer-mask" aria-label="关闭" onClick={() => setDetail(null)} />
          <aside className="drawer">
            <header>
              <div>
                <h2>{detail.displayName}</h2>
                <p>{detail.phoneMasked} · {detail.card?.region || '未填写地区'}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} aria-label="关闭"><X size={18} /></button>
            </header>
            <div className="drawer-body">
              <div className="detail-stats">
                {[
                  ['发布', detail.posts], ['人脉', detail.connections], ['粉丝', detail.followers],
                  ['关注', detail.following], ['私信', detail.dmMessages], ['检索', detail.searches],
                ].map(([l, v]) => <div key={l as string}><p>{l}</p><strong>{v as number}</strong></div>)}
              </div>
              {detail.card?.bio ? <p className="detail-bio">{detail.card.bio}</p> : null}
              <h3>最近发布</h3>
              <ul className="detail-list">
                {detail.postsList.slice(0, 6).map((p) => (
                  <li key={p.id}><span>{p.title || p.excerpt || '无标题'}</span><small>{fmt(p.createdAt)}</small></li>
                ))}
              </ul>
              <h3>人脉</h3>
              <ul className="detail-list">
                {detail.connectionsList.slice(0, 10).map((c) => (
                  <li key={c.id}><span>{c.name}</span><small>{c.role || fmt(c.since)}</small></li>
                ))}
              </ul>
              <h3>AI 任务</h3>
              <ul className="detail-list">
                {detail.automations.map((a) => (
                  <li key={a.id}><span>{a.prompt.slice(0, 40)}</span><small>{a.enabled ? '进行中' : '已停用'}</small></li>
                ))}
              </ul>
            </div>
          </aside>
        </>
      ) : null}
    </main>
  )
}
