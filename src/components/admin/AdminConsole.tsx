'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { Activity, BarChart3, Bot, Database, LogOut, Plus, RefreshCw, Search, Trash2, Users, X } from 'lucide-react'
import { UserBadgePills } from '@/components/UserBadgePills'
import {
  USER_BADGE_LIMITS,
  USER_BADGE_PRESETS,
  type UserBadge,
  type UserBadgeInput,
} from '@/types/userBadge'

const STORAGE_KEY = 'egohex.admin.opsToken'

type Overview = {
  generatedAt: string
  mongo: string
  counts: Record<string, number>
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
  tags: string[]
  badges: UserBadge[]
  posts: number
  connections: number
  followers: number
  following: number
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
  searches: number
  connectionsList: { id: string; name: string; role: string; since: string }[]
  followersList: { id: string; name: string; since: string }[]
  followingList: { id: string; name: string; since: string }[]
  postsList: { id: string; type: string; title: string; excerpt: string; createdAt: string; likeCount: number; commentCount: number }[]
  automations: { id: string; prompt: string; frequency: string; enabled: boolean; lastRunAt?: string; lastError?: string }[]
  events: EventRow[]
}

type LlmLogRow = {
  id: string
  createdAt: string
  purpose: string
  model: string
  status: string
  durationMs: number
  systemPrompt: string
  userPrompt: string
  responseText?: string
  httpStatus?: number
  error?: string
  meta?: Record<string, string | number | boolean | null>
}

type Tab = 'overview' | 'users' | 'events' | 'llm'

const fmt = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'

const nav: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
  { id: 'overview', label: '数据概览', icon: BarChart3 },
  { id: 'users', label: '用户管理', icon: Users },
  { id: 'events', label: '事件流', icon: Activity },
  { id: 'llm', label: '大模型日志', icon: Bot },
]

export function AdminConsole() {
  const [token, setToken] = useState('')
  const [draft, setDraft] = useState('')
  const [tab, setTab] = useState<Tab>('overview')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [users, setUsers] = useState<UserSummary[] | null>(null)
  const [userQuery, setUserQuery] = useState('')
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [badgeDraft, setBadgeDraft] = useState<UserBadgeInput[]>([])
  const [badgeSaving, setBadgeSaving] = useState(false)
  const [events, setEvents] = useState<EventRow[] | null>(null)
  const [eventUser, setEventUser] = useState('')
  const [eventType, setEventType] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<EventRow | null>(null)
  const [llmLogs, setLlmLogs] = useState<LlmLogRow[] | null>(null)
  const [llmPurpose, setLlmPurpose] = useState('')
  const [llmStatus, setLlmStatus] = useState('')
  const [llmQuery, setLlmQuery] = useState('')
  const [selectedLlm, setSelectedLlm] = useState<LlmLogRow | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const drawerOpen = Boolean(token && (selectedEvent || detail || selectedLlm))
  useBodyScrollLock(drawerOpen)
  useEscapeKey(drawerOpen, () => {
    if (detail) setDetail(null)
    else if (selectedLlm) setSelectedLlm(null)
    else setSelectedEvent(null)
  })

  useEffect(() => {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (saved) setToken(saved)
  }, [])

  const request = useCallback(async <T,>(
    path: string,
    bearer: string,
    init?: RequestInit,
  ): Promise<T> => {
    const res = await fetch(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${bearer}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    })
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

  const loadLlmLogs = useCallback(async (bearer: string, purpose = '', status = '', q = '') => {
    setLoading(true); setError(null)
    try {
      const params = new URLSearchParams({ limit: '100' })
      if (purpose.trim()) params.set('purpose', purpose.trim())
      if (status.trim()) params.set('status', status.trim())
      if (q.trim()) params.set('q', q.trim())
      const data = await request<{ logs: LlmLogRow[] }>(`/api/admin/llm-logs?${params}`, bearer)
      setLlmLogs(data.logs)
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
    finally { setLoading(false) }
  }, [request])

  useEffect(() => {
    if (!token) return
    void loadOverview(token); void loadUsers(token); void loadEvents(token); void loadLlmLogs(token)
  }, [token, loadOverview, loadUsers, loadEvents, loadLlmLogs])

  const openUser = async (id: string) => {
    try {
      const data = await request<{ user: UserDetail }>(`/api/admin/users/${encodeURIComponent(id)}`, token)
      setDetail(data.user)
      setBadgeDraft(data.user.badges?.map((b) => ({ ...b })) ?? [])
    } catch (e) { setError(e instanceof Error ? e.message : '加载失败') }
  }

  const saveBadges = async () => {
    if (!detail) return
    setBadgeSaving(true)
    setError(null)
    try {
      const data = await request<{ user: UserDetail; badges: UserBadge[] }>(
        `/api/admin/users/${encodeURIComponent(detail.id)}/badges`,
        token,
        { method: 'PUT', body: JSON.stringify({ badges: badgeDraft }) },
      )
      setDetail(data.user)
      setBadgeDraft(data.badges.map((b) => ({ ...b })))
      setUsers((prev) =>
        prev
          ? prev.map((u) => (u.id === data.user.id ? { ...u, badges: data.badges } : u))
          : prev,
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存标签失败')
    } finally {
      setBadgeSaving(false)
    }
  }

  const addBadge = (preset?: Omit<UserBadge, 'id'>) => {
    if (badgeDraft.length >= USER_BADGE_LIMITS.max) return
    const base = preset ?? { text: '新标签', color: '#1f2937', background: '#f3f4f6', border: '#d1d5db' }
    setBadgeDraft((rows) => [
      ...rows,
      { id: `tmp_${Date.now()}`, text: base.text, color: base.color, background: base.background, border: base.border },
    ])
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
            <input type="password" aria-label="运维令牌" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="运维令牌" autoFocus />
            <button type="submit" disabled={!draft.trim()}>进入后台</button>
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
            if (tab === 'llm') void loadLlmLogs(token, llmPurpose, llmStatus, llmQuery)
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
                  <tr><th>用户</th><th>身份标签</th><th>发布</th><th>人脉</th><th>粉丝</th><th>最近活跃</th><th>加入时间</th></tr>
                </thead>
                <tbody>
                  {(users ?? []).map((u) => (
                    <tr key={u.id} onClick={() => void openUser(u.id)} title="查看用户详情 / 打标签">
                      <td>
                        <div className="user-cell">
                          <span className="avatar">{u.displayName.slice(0, 1)}</span>
                          <span><strong>{u.displayName}</strong><small>{u.phoneMasked}</small></span>
                        </div>
                      </td>
                      <td>{u.badges?.length ? <UserBadgePills badges={u.badges} /> : <span className="muted">—</span>}</td>
                      <td>{u.posts}</td>
                      <td>{u.connections}</td>
                      <td>{u.followers}</td>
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

        {tab === 'llm' ? (
          <div className="console-stack">
            <div className="toolbar">
              <input className="field" value={llmPurpose} onChange={(e) => setLlmPurpose(e.target.value)} placeholder="purpose，如 post_ingest" />
              <input className="field" value={llmStatus} onChange={(e) => setLlmStatus(e.target.value)} placeholder="status：ok/error/empty" />
              <input className="field" value={llmQuery} onChange={(e) => setLlmQuery(e.target.value)} placeholder="搜索 prompt / postId" />
              <button type="button" className="console-btn" onClick={() => void loadLlmLogs(token, llmPurpose, llmStatus, llmQuery)}>筛选</button>
            </div>
            <section className="panel panel--flush">
              <table>
                <thead><tr><th>时间</th><th>用途</th><th>模型</th><th>状态</th><th>耗时</th><th>摘要</th></tr></thead>
                <tbody>
                  {(llmLogs ?? []).map((row) => (
                    <tr key={row.id} onClick={() => setSelectedLlm(row)}>
                      <td className="muted">{fmt(row.createdAt)}</td>
                      <td><span className="tag">{row.purpose}</span></td>
                      <td className="muted">{row.model}</td>
                      <td>{row.status}</td>
                      <td className="muted">{row.durationMs}ms</td>
                      <td className="muted">{(row.error || row.userPrompt || '').slice(0, 72)}</td>
                    </tr>
                  ))}
                  {llmLogs && !llmLogs.length ? (
                    <tr><td colSpan={6} className="muted">暂无日志</td></tr>
                  ) : null}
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

      {selectedLlm ? (
        <>
          <button type="button" className="drawer-mask" aria-label="关闭" onClick={() => setSelectedLlm(null)} />
          <aside className="drawer">
            <header>
              <div>
                <h2>{selectedLlm.purpose}</h2>
                <p>{fmt(selectedLlm.createdAt)} · {selectedLlm.model} · {selectedLlm.status} · {selectedLlm.durationMs}ms</p>
              </div>
              <button type="button" onClick={() => setSelectedLlm(null)} aria-label="关闭"><X size={18} /></button>
            </header>
            <div className="drawer-body">
              <div className="detail-stats">
                <div><p>HTTP</p><strong>{selectedLlm.httpStatus ?? '—'}</strong></div>
                <div><p>状态</p><strong>{selectedLlm.status}</strong></div>
                <div><p>耗时</p><strong>{selectedLlm.durationMs}ms</strong></div>
              </div>
              {selectedLlm.error ? (
                <>
                  <h3>错误</h3>
                  <p className="muted">{selectedLlm.error}</p>
                </>
              ) : null}
              {selectedLlm.meta ? (
                <>
                  <h3>Meta</h3>
                  <pre className="event-meta">{JSON.stringify(selectedLlm.meta, null, 2)}</pre>
                </>
              ) : null}
              <h3>System Prompt</h3>
              <pre className="event-meta">{selectedLlm.systemPrompt || '—'}</pre>
              <h3>User Prompt</h3>
              <pre className="event-meta">{selectedLlm.userPrompt || '—'}</pre>
              <h3>Response</h3>
              <pre className="event-meta">{selectedLlm.responseText || '—'}</pre>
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

              <h3>身份标签</h3>
              <p className="badge-editor__hint">自定义文案与颜色，最多 {USER_BADGE_LIMITS.max} 个；展示在用户主页昵称旁。</p>
              <div className="badge-editor__presets">
                {USER_BADGE_PRESETS.map((preset) => (
                  <button
                    key={preset.text}
                    type="button"
                    className="badge-editor__preset"
                    disabled={badgeDraft.length >= USER_BADGE_LIMITS.max}
                    onClick={() => addBadge(preset)}
                  >
                    <UserBadgePills badges={[{ id: preset.text, ...preset }]} />
                  </button>
                ))}
              </div>
              <div className="badge-editor__list">
                {badgeDraft.map((badge, index) => (
                  <div key={badge.id ?? index} className="badge-editor__row">
                    <input
                      className="field"
                      value={badge.text}
                      maxLength={USER_BADGE_LIMITS.text}
                      placeholder="标签文案"
                      onChange={(e) =>
                        setBadgeDraft((rows) =>
                          rows.map((row, i) => (i === index ? { ...row, text: e.target.value } : row)),
                        )
                      }
                    />
                    <label className="badge-editor__color">
                      字
                      <input
                        type="color"
                        value={badge.color}
                        onChange={(e) =>
                          setBadgeDraft((rows) =>
                            rows.map((row, i) => (i === index ? { ...row, color: e.target.value } : row)),
                          )
                        }
                      />
                    </label>
                    <label className="badge-editor__color">
                      底
                      <input
                        type="color"
                        value={badge.background}
                        onChange={(e) =>
                          setBadgeDraft((rows) =>
                            rows.map((row, i) => (i === index ? { ...row, background: e.target.value } : row)),
                          )
                        }
                      />
                    </label>
                    <label className="badge-editor__color">
                      边
                      <input
                        type="color"
                        value={badge.border || badge.color}
                        onChange={(e) =>
                          setBadgeDraft((rows) =>
                            rows.map((row, i) => (i === index ? { ...row, border: e.target.value } : row)),
                          )
                        }
                      />
                    </label>
                    <UserBadgePills
                      badges={[
                        {
                          id: String(badge.id ?? index),
                          text: badge.text || '预览',
                          color: badge.color,
                          background: badge.background,
                          border: badge.border,
                        },
                      ]}
                    />
                    <button
                      type="button"
                      className="badge-editor__remove"
                      aria-label="删除标签"
                      onClick={() => setBadgeDraft((rows) => rows.filter((_, i) => i !== index))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {!badgeDraft.length ? <p className="muted">暂无标签，可点预设或新增</p> : null}
              </div>
              <div className="badge-editor__actions">
                <button
                  type="button"
                  className="console-btn console-btn--ghost"
                  disabled={badgeDraft.length >= USER_BADGE_LIMITS.max}
                  onClick={() => addBadge()}
                >
                  <Plus size={14} /> 新增
                </button>
                <button type="button" className="console-btn" disabled={badgeSaving} onClick={() => void saveBadges()}>
                  {badgeSaving ? '保存中…' : '保存标签'}
                </button>
                <button type="button" className="console-btn console-btn--ghost" onClick={() => jumpToUserEvents(detail.id)}>
                  查看事件流
                </button>
              </div>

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
