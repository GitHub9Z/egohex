import { useId, useState } from 'react'
import { ArrowUpRight, ChevronRight, FileText, MessageSquareText, UserRoundPlus, UsersRound } from 'lucide-react'
import type { AdminDay, AdminOverview } from '@/types/admin'
import { activityTitle, count, fmt, pathTitle, relativeTime, type Filters } from './consoleData'

const metrics = [
  { key: 'activeUsers', name: '活跃用户', icon: UsersRound },
  { key: 'registrations', name: '新增用户', icon: UserRoundPlus },
  { key: 'posts', name: '发布内容', icon: FileText },
  { key: 'dmMessages', name: '私信消息', icon: MessageSquareText },
] as const
type Metric = typeof metrics[number]['key']
const shortDate = (day: string) => day.slice(5).replace('-', '/')

function path(values: number[], max: number) {
  const width = 100 / (values.length - 1 || 1)
  const y = values.map(v => 100 - 100 * v / max)
  return y.map((v, i) => {
    if (!i) return 'M0,' + v
    const x = (i - .5) * width
    return 'C' + x + ',' + y[i - 1] + ' ' + x + ',' + v + ' ' + (i * width) + ',' + v
  }).join(' ')
}

function Line({ values, max, mini = false }: { values: number[]; max: number; mini?: boolean }) {
  const fill = useId()
  if (!values.length) return null
  const line = path(values, max)
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={mini ? 'ops-spark' : 'ops-line'} aria-hidden>
      <defs><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".2" /><stop offset="1" stopColor="currentColor" stopOpacity=".01" />
      </linearGradient></defs>
      <path fill={'url(#' + fill + ')'} d={line + ' L100 100 H0Z'} />
      <path stroke="currentColor" strokeLinecap="round" strokeWidth={mini ? 1.5 : 2.5} vectorEffect="non-scaling-stroke" fill="none" d={line} />
    </svg>
  )
}

function Trend({ days, metric }: { days: AdminDay[]; metric: Metric }) {
  const [hover, setHover] = useState<number | null>(null)
  const values = days.map(day => day[metric])
  const peak = Math.max(1, ...values)
  const magnitude = 10 ** Math.floor(Math.log10(peak / 4))
  const step = Math.max(1, Math.ceil(Math.ceil(peak / 4 / magnitude) * magnitude))
  const max = 4 * step
  const last = days.length - 1
  const index = Math.max(0, Math.min(hover ?? last, last))
  const point = days[index]
  if (!point) return <div className="ops-empty">暂无趋势数据</div>
  const x = index / (last || 1) * 100
  const y = 100 - point[metric] / max * 100
  const label = metrics.find(m => m.key === metric)!.name
  return (
    <div className="ops-chart">
      {[4, 3, 2, 1, 0].map(i => <div className="ops-gridline" key={i} style={{ top: (4 - i) * 25 + '%' }}>
        <span>{count(i * step)}</span>
      </div>)}
      <Line values={values} max={max} />
      {days.map((d, i) => {
        if (i !== last && i % (last > 14 ? 6 : last > 7 ? 3 : 1)) return null
        if (i < last && last - i < last / 8) return null
        return <span className="ops-date" key={d.date} style={{ left: i / (last || 1) * 100 + '%' }}>{shortDate(d.date)}</span>
      })}
      <div className="ops-chart__target" role="slider" tabIndex={0} aria-label={label + '每日趋势'}
        aria-valuemin={0} aria-valuemax={last} aria-valuenow={index} aria-valuetext={point.date + ' ' + point[metric]}
        onFocus={() => setHover(h => h ?? last)} onBlur={() => setHover(null)}
        onPointerMove={e => {
          const rect = e.currentTarget.getBoundingClientRect()
          setHover(Math.round((e.clientX - rect.left) / rect.width * last))
        }}
        onPointerDown={e => {
          const rect = e.currentTarget.getBoundingClientRect()
          setHover(Math.round((e.clientX - rect.left) / rect.width * last))
        }}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setHover(null) }}
        onKeyDown={e => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setHover(Math.max(0, index - 1))
          else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setHover(Math.min(last, index + 1))
          else if (e.key === 'Home') setHover(0)
          else if (e.key === 'End') setHover(last)
          else if (e.key === 'Escape') setHover(null)
          else return
          e.preventDefault()
        }}>
        <span className="ops-chart__dot" style={{ left: x + '%', top: y + '%' }} />
        {hover !== null && <>
          <span className="ops-chart__guide" style={{ left: x + '%' }} />
          <span className="ops-chart__tooltip" style={{
            left: x + '%', top: y + '%',
            transform: 'translate(' + (x > 55 ? 'calc(-100% - 12px)' : '12px') + ', ' + (y < 40 ? '4px' : 'calc(-100% - 4px)') + ')',
          }}>{shortDate(point.date)} · {label}<b>{count(point[metric])}</b></span>
        </>}
      </div>
    </div>
  )
}

export function OverviewPanel({ data, inspectUser, users }: {
  data: AdminOverview; inspectUser: (id: string) => void; users: (filters: Filters) => void
}) {
  const [metric, setMetric] = useState<Metric>('activeUsers')
  const [range, setRange] = useState(14)
  const { today, counts, recentActive, recentUsers, recentSearches, daily } = data
  const [period, setPeriod] = useState<'today' | '24h'>('24h')
  const activeCount = period === 'today' ? today.activeUsers : data.activeLast24Hours
  // 最近 24 小时已按时间倒序，今日用户一定排在跨日用户之前。
  const activeRows = recentActive.slice(0, activeCount)
  const [expanded, setExpanded] = useState(false)
  const [allSearches, setAllSearches] = useState(false)
  const top = Math.max(1, ...today.topPaths.map(p => p.views))
  const totals = [
    ['注册用户', counts.users], ['用户名片', counts.userCards], ['人脉连接', counts.connections],
    ['私信消息', counts.dmMessages], ['搜索次数', counts.searches],
  ] as const
  return (
    <div className="ops-overview">
      <div className="ops-metrics" role="group" aria-label="选择趋势指标">
        {metrics.map(({ key, name, icon: Icon }) => {
          const values = daily.slice(-range).map(d => d[key])
          return (
            <button type="button" key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}
              className="ops-metric" data-large={today[key] >= 100000} title={'查看' + name + '趋势'}>
              <span><Icon size={17} strokeWidth={1.8} />今日{name}</span>
              <strong>{count(today[key])}</strong>
              <Line values={values} max={Math.max(1, ...values)} mini />
            </button>
          )
        })}
      </div>

      <div className="ops-summary">
        <section className="ops-panel ops-trend">
          <header><div><h2>{metrics.find(m => m.key === metric)?.name}趋势</h2>
            <p>按日统计 · 北京时间</p></div>
            <div className="ops-period" role="group" aria-label="时间范围">
              {[7, 14, 30].map(n => <button type="button" key={n} aria-pressed={range === n}
                onClick={() => setRange(n)}>{n} 天</button>)}
            </div>
          </header>
          <Trend days={daily.slice(-range)} metric={metric} key={metric + range} />
        </section>

        <section className="ops-panel ops-active">
          <header>
            <h2>最近活跃</h2>
            <div className="ops-period" role="group" aria-label="活跃用户时间范围">
              <button type="button" aria-pressed={period === '24h'} onClick={() => setPeriod('24h')}>近 24 小时</button>
              <button type="button" aria-pressed={period === 'today'} onClick={() => setPeriod('today')}>今天</button>
            </div>
          </header>
          {activeRows.map(({ id, displayName, action }, i) => (
            <button key={id} type="button" className="ops-active-row" onClick={() => inspectUser(id)}>
              <span className="ops-initial" data-color={i % 4}>{Array.from(displayName)[0] || '用'}</span>
              <span><b>{displayName || '未命名用户'}</b><small>{activityTitle(action)}</small></span>
              <time title={fmt(action.createdAt)}>{relativeTime(action.createdAt, data.generatedAt)}</time>
              <ChevronRight size={14} />
            </button>
          ))}
          {!activeRows.length && <div className="ops-empty">该时段还没有活跃用户</div>}
          <button type="button" className="ops-link ops-active-all" onClick={() => users({ period })}>
            查看全部 {count(activeCount)} 人 <ArrowUpRight size={15} />
          </button>
        </section>
      </div>

      <div className="ops-recent">
        <section className="ops-panel ops-paths">
          <header><h2>今日热门页面</h2><span>浏览量</span></header>
          <ol>
            {today.topPaths.map(({ path: url, views }, i) => (
              <li key={url} title={url}>
                <span>{i + 1}</span>
                <div><b>{pathTitle(url)}</b>{pathTitle(url) !== url && <small>{url}</small>}
                  <i style={{ width: views / top * 100 + '%' }} />
                </div>
                <strong>{count(views)}</strong>
              </li>
            ))}
          </ol>
          {!today.topPaths.length && <div className="ops-empty">今天还没有页面访问</div>}
        </section>
        <section className="ops-panel">
          <header><h2>最近注册</h2><button type="button" className="ops-link" onClick={() => users({ sort: 'registered' })}>查看全部 <ArrowUpRight size={15} /></button></header>
          {recentUsers.slice(0, expanded ? undefined : 5).map((u, i) => (
            <button className="ops-person-row" key={u.id} type="button" onClick={() => inspectUser(u.id)}>
              <span className="ops-initial" data-color={i % 4}>{Array.from(u.displayName)[0] || '用'}</span>
              <b>{u.displayName || '未命名用户'}</b><small>{u.phoneMasked}</small><time>{fmt(u.createdAt)}</time><ChevronRight size={14} />
            </button>
          ))}
          {!recentUsers.length && <div className="ops-empty">暂无注册记录</div>}
          {recentUsers.length > 5 && <button className="ops-expand" type="button" aria-expanded={expanded}
            onClick={() => setExpanded(v => !v)}>{expanded ? '收起' : '显示更多'}</button>}
        </section>

      </div>
      <div className="ops-recent">
        <section className="ops-panel">
          <header><h2>最近搜索</h2><span>匹配人数</span></header>
          {recentSearches.slice(0, allSearches ? undefined : 5).map((s, i) => (
            <div key={s.createdAt + i} className="ops-search-row">
              <span title={s.query}>{s.query || '—'}</span><time>{fmt(s.createdAt)}</time><b>{s.matchedCount}</b>
            </div>
          ))}
          {!recentSearches.length && <div className="ops-empty">暂无搜索记录</div>}
          {recentSearches.length > 5 && <button className="ops-expand" type="button" aria-expanded={allSearches}
            onClick={() => setAllSearches(v => !v)}>{allSearches ? '收起' : '显示更多'}</button>}
        </section>
        <section className="ops-panel ops-totals">
          <h2>平台累计</h2>
          <dl>{totals.map(([title, value]) => <div key={title}><dt>{title}</dt><dd>{count(value)}</dd></div>)}</dl>
        </section>
      </div>
    </div>
  )
}
