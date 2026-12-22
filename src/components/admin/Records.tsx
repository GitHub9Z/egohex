import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ListFilter, Search, SearchX } from 'lucide-react'
import { actionTitle, fmt, pathTitle, statuses, type Filters, type Results, type Selection } from './consoleData'

const headers = {
  events: ['时间', '用户', '事件', '路径', '附加信息'],
  llm: ['时间', '用途', '模型', '状态', '耗时', '摘要'],
}
const pageSize = 10

export function Records({ tab, data, filters, pending, apply, inspect, userEvents }: {
  tab: 'events' | 'llm'
  data: Partial<Results>
  filters: Filters
  pending: boolean
  apply: (filters: Filters) => void
  inspect: (s: Selection) => void
  userEvents: (id: string) => void
}) {
  const [page, setPage] = useState(1)
  const panel = useRef<HTMLElement>(null)
  const events = data.events?.events
  const logs = data.llm?.logs
  const usage = tab === 'llm' ? data.llm?.usage : undefined
  const total = tab === 'llm' ? usage?.count ?? 0 : events?.length ?? 0
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const current = tab === 'llm' ? Number(filters.page || 1) : Math.min(page, pages)
  const start = (current - 1) * pageSize
  const end = start + pageSize
  function move(next: number) {
    if (tab === 'llm') apply({ ...filters, page: String(next) })
    else setPage(next)
    panel.current?.scrollIntoView({ block: 'start' })
  }
  return (
    <section className={'ops-panel ops-records ops-' + tab} ref={panel} aria-busy={pending}>
      <form className="ops-filters" role="search" onSubmit={e => {
        e.preventDefault()
        setPage(1)
        apply(Object.fromEntries(new FormData(e.currentTarget)))
      }}>
        {tab === 'events' ? <>
          <div className="ops-input"><Search size={16} />
            <input name="userId" defaultValue={filters.userId} aria-label="用户 ID" placeholder="用户 ID" />
          </div>
          <input name="type" className="ops-field" defaultValue={filters.type} placeholder="事件类型，如 pageview" aria-label="事件类型" />
        </> : (
          <div className="ops-input"><Search size={16} />
            <input type="search" name="q" defaultValue={filters.q} maxLength={200} aria-label="关键词"
              placeholder="模型、请求 ID、文章或任务 ID" />
          </div>
        )}
        {tab === 'llm' && <>
          <div className="ops-log-range">
            <span>北京时间</span>
            <input className="ops-field" type="datetime-local" name="from" aria-label="开始时间（含）" defaultValue={filters.from} />
            <span>至</span>
            <input className="ops-field" type="datetime-local" name="until" aria-label="结束时间（不含）" defaultValue={filters.until} />
            <span>不含结束时间</span>
          </div>
          <input name="purpose" className="ops-field" defaultValue={filters.purpose} placeholder="用途，如 post_ingest" aria-label="用途" />
          <select name="status" className="ops-field" defaultValue={filters.status ?? ''} aria-label="调用状态">
            <option value="">全部状态</option>
            {Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </>}
        <button className="ops-btn ops-btn--primary" disabled={pending}>
          <ListFilter size={16} />筛选
        </button>
        <button className="ops-link" type="button" onClick={e => {
          e.currentTarget.form?.reset()
          setPage(1)
          apply({})
        }}>重置</button>
      </form>
      {usage && <div className="ops-log-summary">
        <span>共 <b>{usage.count.toLocaleString()}</b> 条日志</span>
        <span>已记录用量 <b>{usage.withUsage ? usage.tokens.toLocaleString() + ' Tokens' : '—'}</b>（{usage.withUsage} 条）</span>
        <span>余额不足 HTTP 402 <b>{usage.insufficient}</b> 次</span>
        <small>保留 45 天 · 仅统计本站有用量回执的请求</small>
      </div>}
      <table>
        <thead><tr>{headers[tab].map(label => <th key={label} scope="col">{label}</th>)}<th aria-label="详情" /></tr></thead>
        <tbody>
          {tab === 'events' && events?.slice(start, end).map(e => (
            <tr key={e.id} onClick={() => inspect({ kind: 'event', event: e })}>
              <td><time>{fmt(e.createdAt)}</time></td>
              <td>{e.userId ? <button type="button" className="ops-link" title="只看该用户的行为" onClick={ev => {
                ev.stopPropagation()
                userEvents(e.userId!)
              }}>{e.userName || e.userId}</button> : '游客'}</td>
              <td><b>{actionTitle(e.type)}</b>{actionTitle(e.type) !== e.type && <small>{e.type}</small>}</td>
              <td title={e.path}>{pathTitle(e.path) || '—'}{pathTitle(e.path) !== e.path && <small>{e.path}</small>}</td>
              <td data-empty={!Object.keys(e.meta).length}>{Object.entries(e.meta).map(([k, v]) => k + ' · ' + v).join('  /  ') || '—'}</td>
              <td><Open label={e.type + '事件详情'} /></td>
            </tr>
          ))}
          {tab === 'llm' && logs?.map(row => (
            <tr key={row.id} onClick={() => inspect({ kind: 'llm', id: row.id })}>
              <td><time>{fmt(row.createdAt)}</time></td>
              <td><b title={row.purpose}>{row.purpose}</b></td>
              <td title={row.model}>{row.model}{row.totalTokens != null && <small>{row.totalTokens.toLocaleString()} Tokens</small>}</td>
              <td><span className="ops-status" data-status={row.status}>{row.httpStatus === 402 ? '欠费 402' : statuses[row.status] || row.status}</span></td>
              <td>{row.durationMs} ms</td>
              <td>{row.summary || '—'}</td>
              <td><Open label={row.purpose + '调用详情'} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!total ? <div className="ops-empty" role="status">
        {pending ? '正在加载…' : <><SearchX size={24} />{Object.values(filters).some(Boolean) ? '没有匹配的记录，请调整筛选条件' : '暂无记录'}</>}
      </div> : <footer className="ops-pager">
        <span>{tab === 'llm' ? '共' : '最近'} {total} 条记录</span>
        <button type="button" className="ops-btn" disabled={current <= 1} onClick={() => move(current - 1)} aria-label="上一页"><ChevronLeft size={16} /></button>
        <span aria-live="polite">{current} / {pages}</span>
        <button type="button" className="ops-btn" disabled={current >= pages} onClick={() => move(current + 1)} aria-label="下一页"><ChevronRight size={16} /></button>
      </footer>}
    </section>
  )
}

// 点击和键盘激活都冒泡到当前行。
function Open({ label }: { label: string }) {
  return <button type="button" className="ops-open" aria-label={label}><ChevronRight size={16} /></button>
}
