import { PilotAvatar } from './PilotAvatar'
import { ChevronLeft, ChevronRight, Gamepad2, Search, SearchX } from 'lucide-react'
import type { AdminUsersPage } from '@/types/admin'
import { TRACKS } from '@/lib/jetRun'
import { count, fmt, relativeTime, type Filters } from './consoleData'

export function MiniAudience({
  data,
  pending,
  filters,
  apply,
  games,
}: {
  data?: AdminUsersPage
  pending: boolean
  filters: Filters
  apply: (filter: Filters) => void
  games: (pilot: string, platform: 'wechat' | 'douyin') => void
}) {
  const source = filters.source === 'douyin' ? 'douyin' : 'wechat'
  const label = source === 'wechat' ? '微信' : '抖音'
  const players = data?.[source]
  const page = data?.page ?? 1
  const pages = data ? Math.ceil(data.total / data.limit) : 1
  const update = (form: HTMLFormElement) => apply({ source, ...Object.fromEntries(new FormData(form)) })
  const reset = () => apply({ source })
  return (
    <section className="ops-panel ops-directory ops-pilots" aria-busy={pending}>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          update(event.currentTarget)
        }}
      >
        <header>
          <h2>{label}小游戏</h2>
          <span role="status">{data ? '共 ' + count(data.total) + ' 人' : '查询中…'}</span>
        </header>
        <div className="ops-pilots__form">
          <div className="ops-input">
            <Search size={16} />
            <input
              name="q"
              type="search"
              aria-label="昵称或飞行员编号"
              placeholder="昵称或飞行员编号"
              maxLength={64}
              defaultValue={filters.q}
            />
          </div>
          <select
            className="ops-field"
            name="period"
            aria-label={label + '活跃时间'}
            value={filters.period || ''}
            onChange={(e) => update(e.target.form!)}
          >
            <option value="">全部时间</option>
            <option value="today">今日活跃</option>
            <option value="24h">近 24 小时</option>
            <option value="7d">近 7 天</option>
            <option value="30d">近 30 天</option>
          </select>
          <select
            className="ops-field"
            name="sort"
            aria-label={label + '玩家排序'}
            value={filters.sort || 'active'}
            onChange={(e) => update(e.target.form!)}
          >
            <option value="active">最近活跃</option>
            <option value="flights">局数最多</option>
            <option value="registered">最新注册</option>
          </select>
          <button className="ops-btn ops-btn--primary" type="submit" disabled={pending}>
            搜索
          </button>
          <button className="ops-link" type="button" onClick={reset}>
            重置
          </button>
        </div>
      </form>
      <div className="ops-directory__head ops-pilots__row">
        <span>飞行员 / 注册时间</span>
        <span>最近活跃</span>
        <span>结算局数</span>
        <span>最远距离</span>
        <span>火花余额</span>
        <span>对局</span>
      </div>
      {players?.map((p) => {
        const best = Math.max(0, ...p.best)
        return (
          <article className="ops-pilots__row" key={p.pilot}>
            <div className="ops-pilots__identity">
              <PilotAvatar url={p.avatarUrl} />
              <div>
                <b title={p.name}>{p.name || '未授权玩家'}</b>
                <small>#{p.pilot}</small>
                <small>{p.createdAt ? fmt(p.createdAt) : '注册时间未知'}</small>
              </div>
            </div>
            <time title={fmt(p.lastActiveAt)}>
              {p.lastActiveAt ? relativeTime(p.lastActiveAt, data!.generatedAt) : '活跃时间未知'}
            </time>
            <span>
              <small>结算局数</small>
              {count(p.flights)}
            </span>
            <span title={TRACKS[p.best.indexOf(best)]?.name}>
              <small>最远距离</small>
              {p.flights ? count(best) + ' m' : '—'}
            </span>
            <span>
              <small>火花余额</small>
              {p.sparks.toLocaleString('zh-CN', { maximumFractionDigits: 4 })}
            </span>
            <button
              type="button"
              className="ops-link"
              onClick={() => games(p.pilot, source)}
              aria-label={'查看 ' + p.pilot + ' 的游戏日志'}
            >
              <Gamepad2 size={15} />
              游戏日志
            </button>
          </article>
        )
      })}
      {!players?.length && (
        <div className="ops-empty" role="status">
          {pending ? (
            '正在加载玩家…'
          ) : (
            <>
              <SearchX size={22} />
              暂无匹配的{label}玩家
              <button type="button" className="ops-link" onClick={reset}>
                查看全部{label}玩家
              </button>
            </>
          )}
        </div>
      )}
      {data && (pages > 1 || page > 1) && (
        <footer className="ops-pager">
          <span>共 {count(data.total)} 人</span>
          <button
            type="button"
            className="ops-btn"
            aria-label="上一页"
            disabled={pending || page <= 1}
            onClick={() => apply({ ...filters, page: String(page - 1) })}
          >
            <ChevronLeft size={16} />
          </button>
          <span aria-live="polite">
            {page} / {Math.max(pages, 1)}
          </span>
          <button
            type="button"
            className="ops-btn"
            aria-label="下一页"
            disabled={pending || page >= pages}
            onClick={() => apply({ ...filters, page: String(page + 1) })}
          >
            <ChevronRight size={16} />
          </button>
        </footer>
      )}
    </section>
  )
}
