import { useEffect, useRef, useState } from 'react'
import { Activity, ChevronDown, X } from 'lucide-react'
import { AvatarImage } from '@/components/AvatarImage'
import type { AdminEventRow, AdminLog, AdminUserDetail } from '@/types/admin'
import { BadgeEditor, type EditState } from './BadgeEditor'
import { actionTitle, count, describe, fmt, statuses, type RequestAdmin, type Selection } from './consoleData'

type Props = {
  selection: Selection
  request: RequestAdmin
  onClose: () => void
  userEvents: (id: string) => void
  onSaved: (u: AdminUserDetail) => void
}

export function Inspector({ selection, request, onClose, userEvents, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [user, setUser] = useState<AdminUserDetail>()
  const [log, setLog] = useState<AdminLog>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [editing, setEditing] = useState<EditState>('idle')

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (selection.kind === 'event') return
    const controller = new AbortController()
    const { signal } = controller
    const id = encodeURIComponent(selection.id)
    async function load() {
      try {
        if (selection.kind === 'user') {
          const result = await request<{ user: AdminUserDetail }>('users/' + id, { signal })
          if (!signal.aborted) setUser(result.user)
        } else {
          const result = await request<{ log: AdminLog }>('llm-logs?id=' + id, { signal })
          if (!signal.aborted) setLog(result.log)
        }
      } catch (e) {
        if (!signal.aborted) setError(describe(e))
      }
    }
    void load()
    return () => controller.abort()
  }, [selection, request, retry])

  const canLeave = () => editing === 'idle' || (editing === 'dirty' && window.confirm('放弃尚未保存的标签修改？'))
  const close = () => { if (canLeave()) onClose() }
  const showEvents = (id: string) => { if (canLeave()) userEvents(id) }

  return (
    <dialog className="ops-drawer" aria-labelledby="ops-detail-title" ref={dialog}
      onCancel={e => { e.preventDefault(); close() }}
      onClick={e => { if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) close() }}>
      <header>
        <h2 id="ops-detail-title">{{ user: '用户详情', event: '行为详情', llm: '调用详情' }[selection.kind]}</h2>
        <button type="button" aria-label="关闭" disabled={editing === 'saving'} onClick={close}><X size={19} /></button>
      </header>
      <div className="ops-drawer__body">
        {error ? <div className="ops-error" role="alert">{error}<button type="button" onClick={() => {
          setError('')
          setRetry(v => v + 1)
        }}>重试</button></div> : selection.kind === 'event' ? (
          <EventView event={selection.event} userEvents={showEvents} />
        ) : log ? <LogView log={log} /> : user ? <>
          <div className="ops-profile">
            {user.card?.image ? <AvatarImage src={user.card.image} width={50} height={50} />
              : <span className="ops-initial">{Array.from(user.displayName)[0] || '用'}</span>}
            <div>
              <h3>{user.displayName || '未命名用户'}</h3>
              <p>{[user.phoneMasked, user.card?.region].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" className="ops-link" disabled={editing === 'saving'} onClick={() => showEvents(user.id)}>
              <Activity size={15} />查看事件
            </button>
          </div>
          {user.card?.bio && <p className="ops-bio">{user.card.bio}</p>}
          <p className="ops-id">ID　{user.id}</p>
          <dl className="ops-stats">
            {([['发布', user.posts], ['人脉', user.connections], ['粉丝', user.followers], ['关注', user.following],
              ['私信', user.dmMessages], ['搜索', user.searches]] as const).map(([title, value]) =>
              <div key={title}><dt>{title}</dt><dd>{count(value)}</dd></div>)}
          </dl>
          <BadgeEditor request={request} user={user} state={editing} change={setEditing} onSaved={u => {
            setUser(u)
            onSaved(u)
          }} />
          <UserLists user={user} />
        </> : <div className="ops-empty" role="status">正在加载详情…</div>}
      </div>
    </dialog>
  )
}

function EventView({ event, userEvents }: { event: AdminEventRow; userEvents: Props['userEvents'] }) {
  const id = event.userId
  return <>
    <h3>{actionTitle(event.type)}</h3>
    <p>{fmt(event.createdAt)} · {event.type}</p>
    <dl className="ops-properties">
      <div><dt>用户</dt><dd>{event.userName || (id ? '未命名用户' : '游客')}</dd></div>
      <div><dt>用户 ID</dt><dd>{id || '—'}</dd></div>
      <div><dt>路径</dt><dd>{event.path || '—'}</dd></div>
    </dl>
    <Content label="附加信息" text={JSON.stringify(event.meta, null, 2)} />
    {id && <button type="button" className="ops-btn" onClick={() => userEvents(id)}>查看此用户的行为事件</button>}
  </>
}

function LogView({ log }: { log: AdminLog }) {
  return <>
    <h3>{log.purpose}</h3>
    <p>{fmt(log.createdAt)} · {log.model}</p>
    <dl className="ops-stats">
      <div><dt>HTTP</dt><dd>{log.httpStatus ?? '—'}</dd></div>
      <div><dt>状态</dt><dd><span className="ops-status" data-status={log.status}>{statuses[log.status] || log.status}</span></dd></div>
      <div><dt>耗时</dt><dd>{log.durationMs} ms</dd></div>
    </dl>
    {log.error && <div className="ops-error">{log.error}</div>}
    {log.meta && <Content label="调用参数" text={JSON.stringify(log.meta, null, 2)} />}
    <Content label="系统提示词" text={log.systemPrompt} />
    <Content label="用户输入" text={log.userPrompt} />
    <Content label="模型回复" text={log.responseText} />
  </>
}

function Content({ label, text }: { label: string; text?: string }) {
  return <section className="ops-content"><h3>{label}</h3><pre>{text || '—'}</pre></section>
}

function UserLists({ user }: { user: AdminUserDetail }) {
  const lists = [
    { title: '最近发布', rows: user.postsList.map(p => ({
      id: p.id, main: p.title || p.excerpt || '无标题', sub: fmt(p.createdAt),
    })) },
    { title: 'AI 任务', rows: user.automations.map(a => ({
      id: a.id, main: a.prompt, sub: a.enabled ? '进行中' : '已停用',
    })) },
    ...([['人脉', user.connectionsList], ['关注', user.followingList], ['粉丝', user.followersList]] as const)
      .map(([title, people]) => ({ title, rows: people.map(p => ({
        id: p.id, main: p.name || p.id, sub: ('role' in p && typeof p.role === 'string' && p.role) || fmt(p.since),
      })) })),
  ]
  return lists.map(({ title, rows }) => <details className="ops-fold" key={title}>
    <summary>{title}<small>{rows.length}</small><ChevronDown size={15} /></summary>
    {rows.length ? <ul>{rows.map(row => <li key={row.id}><span>{row.main}</span><small>{row.sub}</small></li>)}</ul>
      : <p>暂无记录</p>}
  </details>)
}
