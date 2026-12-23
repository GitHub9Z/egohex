'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Activity, ArrowRight, ArrowUpRight, ChartNoAxesCombined, ChevronRight, Cpu, KeyRound,
  Gamepad2, LoaderCircle, LogOut, Rocket, RefreshCw, ShieldCheck, UsersRound } from 'lucide-react'
import { EgohexLogo } from '@/components/EgohexLogo'
import type { AdminOverview, AdminUserDetail } from '@/types/admin'
import { OverviewPanel } from './OverviewPanel'
import { Audience } from './Audience'
import { MiniAudience } from './MiniAudience'
import { BalancePanel } from './BalancePanel'
import { CodePanel } from './CodePanel'
import { GameLogs } from './GameLogs'
import { PetPanel } from './PetPanel'
import { Records } from './Records'
import { Inspector } from './Inspector'
import { describe, fmt, listPath, readAdmin, SessionExpired,
  type Filters, type Results, type Selection, type Tab } from './consoleData'

const STORAGE_KEY = 'egohex.admin.opsToken'
type Session = { token: string; overview: AdminOverview }
const nav = [
  { id: 'overview', label: '数据概览', icon: ChartNoAxesCombined },
  { id: 'users', label: '用户管理', icon: UsersRound },
  { id: 'games', label: '游戏日志', icon: Gamepad2 },
  { id: 'pets', label: '小喷友', icon: Rocket },
  { id: 'events', label: '行为事件', icon: Activity },
  { id: 'llm', label: '模型日志', icon: Cpu },
] as const

function Brand() {
  return <div className="ops-brand"><EgohexLogo size={32} title="" /><span>EgoHex</span></div>
}

export function AdminConsole() {
  const [session, setSession] = useState<Session | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const attempt = useRef<AbortController | null>(null)

  const signOut = useCallback((message = '') => {
    try { sessionStorage.removeItem(STORAGE_KEY) } catch { /* storage disabled */ }
    setSession(null)
    setDraft('')
    setError(message)
  }, [])

  const signIn = useCallback(async (token: string) => {
    attempt.current?.abort()
    const controller = new AbortController()
    attempt.current = controller
    setBusy(true)
    setError('')
    try {
      const overview = await readAdmin<AdminOverview>(token, 'overview', { signal: controller.signal })
      if (controller.signal.aborted) return
      try { sessionStorage.setItem(STORAGE_KEY, token) } catch { /* use this page only */ }
      setSession({ token, overview })
      setDraft('')
    } catch (e) {
      if (controller.signal.aborted) return
      if (e instanceof SessionExpired) signOut(e.message)
      else setError(describe(e))
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }, [signOut])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = sessionStorage.getItem(STORAGE_KEY)
        if (saved) void signIn(saved)
      } catch { /* session storage unavailable */ }
    }, 0)
    return () => {
      window.clearTimeout(timer)
      attempt.current?.abort()
    }
  }, [signIn])

  if (session) return <Workspace session={session} signOut={signOut} />
  return (
    <main className="ops ops-login">
      <section className="ops-login__frame">
        <div className="ops-login__art">
          <Brand />
          <svg className="ops-geometry" viewBox="0 0 400 440" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => (
              <path key={i} d="M200 20 373 120V320L200 420 27 320V120Z"
                transform={'translate(200 220) rotate(' + (i * 4) + ') scale(' + (1 - i * .041) + ') translate(-200 -220)'} />
            ))}
          </svg>
        </div>
        <form className="ops-login__form" onSubmit={e => {
          e.preventDefault()
          if (!busy && draft.trim()) void signIn(draft.trim())
        }}>
          <h1>运营工作台</h1>
          <p>使用运维令牌登录 EgoHex</p>
          <label htmlFor="ops-token">运维令牌</label>
          <div className="ops-input"><KeyRound size={17} />
            <input id="ops-token" type="password" value={draft} onChange={e => setDraft(e.target.value)}
              autoComplete="current-password" required disabled={busy} placeholder="请输入令牌" />
          </div>
          {error && <p className="ops-error" role="alert">{error}</p>}
          <button className="ops-btn ops-btn--primary" disabled={busy || !draft.trim()}>
            {busy ? '正在验证' : '进入工作台'}{busy ? <LoaderCircle className="ops-rotate" size={17} /> : <ArrowRight size={17} />}
          </button>
          <small><ShieldCheck size={15} />仅限授权人员使用</small>
        </form>
      </section>
    </main>
  )
}

function Workspace({ session, signOut }: { session: Session; signOut: (message?: string) => void }) {
  const [tab, setTab] = useState<Tab>('overview')
  const [data, setData] = useState<Partial<Results>>({ overview: session.overview })
  const [filters, setFilters] = useState<Partial<Record<Tab, Filters>>>({})
  const [selection, setSelection] = useState<Selection | null>(null)
  const [updated, setUpdated] = useState(session.overview.generatedAt)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const active = useRef<AbortController | null>(null)
  const changedBadge = useRef(false)
  const scroller = useRef<HTMLElement | null>(null)
  const request = useCallback(async <T,>(path: string, options?: RequestInit) => {
    try {
      return await readAdmin<T>(session.token, path, options)
    } catch (e) {
      if (e instanceof SessionExpired) signOut(e.message)
      throw e
    }
  }, [session.token, signOut])
  useEffect(() => () => active.current?.abort(), [])

  async function show(next: Tab, filter = filters[next] ?? {}) {
    active.current?.abort()
    const controller = new AbortController()
    active.current = controller
    changedBadge.current = false
    setSelection(null)
    setTab(next)
    setError('')
    setLoading(true)
    if (next !== tab || next === 'users' || next === 'games') scroller.current?.scrollTo({ top: 0 })
    const changed = listPath(next, filters[next] ?? {}) !== listPath(next, filter)
    setFilters(prev => ({ ...prev, [next]: filter }))
    if (changed) setData(prev => ({ ...prev, [next]: undefined }))
    try {
      const result = await request<Results[Tab]>(listPath(next, filter), { signal: controller.signal })
      if (controller.signal.aborted) return
      setData(prev => ({ ...prev, [next]: result }))
      setUpdated('generatedAt' in result ? result.generatedAt : new Date().toISOString())
    } catch (e) {
      if (!controller.signal.aborted) setError(describe(e))
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  const inspectUser = (id: string) => setSelection({ kind: 'user', id })
  const showUsers = (f: Filters) => void show('users', f)
  const userGames = (userId: string) => void show('games', { userId, period: '90d', source: 'web' })
  const pilotGames = (pilot: string, source: 'wechat' | 'douyin') =>
    void show('games', { userId: (source === 'wechat' ? 'wx:' : 'tt:') + pilot, period: '90d', source })
  const inspectPilot = (pilot: string, source: 'wechat' | 'douyin') => showUsers({ source, q: '#' + pilot })
  const userEvents = (userId: string) => void show('events', { userId })
  const onSaved = (user: AdminUserDetail) => {
    changedBadge.current = true
    setData(prev => prev.users ? {
      ...prev, users: { ...prev.users, users: prev.users.users.map(u => u.id === user.id ? { ...u, badges: user.badges } : u) },
    } : prev)
  }
  const closeInspector = () => {
    setSelection(null)
    if (tab === 'users' && filters.users?.badge && changedBadge.current) void show('users')
    changedBadge.current = false
  }
  const mongo = data.overview?.mongo
  const label = nav.find(n => n.id === tab)!.label
  return (
    <main className="ops ops-workspace">
      <aside className="ops-side">
        <div className="ops-side__brand"><Brand /><span>运营工作台</span></div>
        <nav aria-label="工作台导航">
          {nav.map(({ id, icon: Icon, label: name }) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => {
              if (id !== tab) void show(id)
            }}><Icon size={18} strokeWidth={1.8} />{name}</button>
          ))}
        </nav>
        <div className="ops-side__foot">
          <a href="/feed" target="_blank" rel="noreferrer">浏览站点 <ArrowUpRight size={15} /></a>
          <span data-mongo={mongo}><i />{mongo === 'up' ? '数据库已连接' : mongo === 'disabled' ? '数据库未启用' : '数据库未连接'}</span>
          <button type="button" onClick={() => signOut()} aria-label="退出登录"><LogOut size={17} /><span>退出登录</span></button>
        </div>
      </aside>
      <section className="ops-scroll" ref={scroller} aria-label={label}>
        <div className="ops-canvas">
          <header className="ops-top">
            <h1>{label}</h1>
            <div>
              <span>{loading ? '正在获取数据' : '更新于 ' + fmt(updated)}</span>
              <button className="ops-btn" type="button" aria-label="刷新" disabled={loading}
                onClick={() => void show(tab)}><RefreshCw size={15} className={loading ? 'ops-rotate' : ''} /><b>刷新</b></button>
            </div>
          </header>
          {error && <div className="ops-error" role="alert">{error}
            <button onClick={() => void show(tab)}>重试 <ChevronRight size={15} /></button></div>}
          {tab === 'overview' ? (
            <OverviewPanel data={data.overview!} inspectUser={inspectUser} users={showUsers} />
          ) : tab === 'users' ? (
            <>
              <div className="ops-period ops-user-source" role="group" aria-label="用户来源">
                <button type="button" aria-pressed={!filters.users?.source} onClick={() => showUsers({})}>主站用户</button>
                <button type="button" aria-pressed={filters.users?.source === 'wechat'} onClick={() => showUsers({source: 'wechat'})}>微信玩家</button>
                <button type="button" aria-pressed={filters.users?.source === 'douyin'} onClick={() => showUsers({source: 'douyin'})}>抖音玩家</button>
              </div>
              {filters.users?.source === 'wechat' || filters.users?.source === 'douyin' ? (
                <MiniAudience key={listPath(tab, filters.users)} data={data.users} pending={loading}
                  filters={filters.users} apply={showUsers} games={pilotGames} />
              ) : (
                <Audience key={listPath(tab, filters.users ?? {})} data={data.users} pending={loading}
                  filters={filters.users ?? {}} apply={showUsers} inspect={setSelection} />
              )}
            </>
          ) : tab === 'games' ? (
            <GameLogs key={listPath(tab, filters.games ?? {})} data={data.games} pending={loading}
              filters={filters.games ?? {}} apply={f => void show('games', f)} inspectUser={inspectUser} inspectPilot={inspectPilot} />
          ) : tab === 'pets' ? (
            <><BalancePanel request={request} /><CodePanel request={request} /><PetPanel data={data.pets} pending={loading} users={showUsers} inspect={setSelection} games={() => void show('games', {})} /></>
          ) : (
            <Records key={listPath(tab, filters[tab] ?? {})} tab={tab} data={data} pending={loading}
              filters={filters[tab] ?? {}} apply={f => void show(tab, f)} inspect={setSelection} userEvents={userEvents} />
          )}
        </div>
      </section>
      {selection && <Inspector selection={selection} request={request} onClose={closeInspector}
        userEvents={userEvents} userGames={userGames} onSaved={onSaved} />}
    </main>
  )
}
