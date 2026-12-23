import { PilotAvatar } from './PilotAvatar'
import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Gamepad2, Search, SearchX, X } from 'lucide-react'
import { treasure } from '@/lib/treasures'
import { roundSparks } from '@/lib/starRewards'
import { HZ, TRACKS } from '@/lib/jetRun'
import type { AdminFlight, AdminGamePage } from '@/types/admin'
import { count, fmt, type Filters } from './consoleData'

const states = { launched: '未结算', checkpoint: '已存档', crash: '碰撞结束', exit: '主动退出' }
const rangeOptions = [
  ['24h', '近 24 小时'],
  ['7d', '近 7 天'],
  ['30d', '近 30 天'],
  ['90d', '近 90 天'],
]
const resultOptions = [
  ['', '全部结果'],
  ['crash', '碰撞结束'],
  ['exit', '退出 / 撤离'],
  ['pending', '未结算'],
  ['won', '已中奖'],
  ['miss', '未中奖'],
]
const amounts = (n?: number) => (n == null ? '—' : n.toLocaleString('zh-CN', { maximumFractionDigits: 4 }))
const precision = (n?: number) => (n == null ? '—' : n.toFixed(4))
const drawResult = (row: AdminFlight) => {
  if (row.award != null) return row.award ? '+' + row.award + ' 火花' : '未中奖'
  if (row.partial || row.state === 'checkpoint' || row.state === 'launched') return '—'
  if (row.draw === 'available') return '未抽取'
  return row.draw === 'used' ? '次数已用' : '未拾取'
}

function duration(ticks?: number) {
  if (ticks == null) return '—'
  const seconds = Math.floor(ticks / HZ)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function FlightRow({
  row,
  inspectUser,
  inspectPilot,
  index,
}: {
  row: AdminFlight
  inspectUser: (id: string) => void
  inspectPilot: (pilot: string, source: 'wechat' | 'douyin') => void
  index: number
}) {
  const [open, setOpen] = useState(false)
  const mini = row.source !== 'web'
  const platform = row.source === 'douyin' ? '抖音' : '微信'
  const name = row.name || row.userId
  const pending = row.state === 'launched' || row.state === 'checkpoint'
  const paid =
    row.sparks == null && row.award == null ? undefined : roundSparks((row.sparks ?? 0) + (row.award ?? 0))
  return (
    <article className="ops-flight">
      <div className="ops-flight__row">
        <button
          type="button"
          className="ops-member__name"
          onClick={() =>
            row.pilot && row.source !== 'web' ? inspectPilot(row.pilot, row.source) : inspectUser(row.userId)
          }
          aria-label={'查看用户 ' + name}
        >
          {mini ? (
            <PilotAvatar url={row.avatarUrl} />
          ) : (
            <span className="ops-initial" data-color={index % 4}>
              {Array.from(name)[0]}
            </span>
          )}
          <span className={mini ? 'ops-flight__pilot' : undefined}>
            <b title={name}>
              {mini && <em className="ops-flight__wx">{platform}</em>}
              {name}
            </b>
            <time dateTime={row.startedAt}>{fmt(row.startedAt)}</time>
          </span>
        </button>
        <span className="ops-flight__track">{TRACKS[row.track]?.name ?? '未知赛道'}</span>
        <span className="ops-flight__state" data-state={row.state}>
          {row.cargo?.extracted || (mini && row.state === 'exit') ? '已撤离' : states[row.state]}
        </span>
        <span className="ops-flight__stat">
          <small>时长</small>
          {duration(row.ticks)}
        </span>
        <span className="ops-flight__stat">
          <small>距离</small>
          {row.meters == null ? '—' : count(row.meters) + ' m'}
        </span>
        <span className="ops-flight__stat">
          <small>金币</small>
          {amounts(row.coins)}
        </span>
        <span className="ops-flight__stat" data-won={!!row.award}>
          <small>{mini ? '宝箱' : '抽奖'}</small>
          {drawResult(row)}
        </span>
        <span className="ops-flight__stat ops-flight__paid">
          <small>到账火花</small>
          {amounts(paid)}
        </span>
        <button
          type="button"
          className="ops-flight__toggle"
          aria-label={(open ? '收起' : '展开') + '对局详情'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown size={16} />
        </button>
      </div>
      {open && (
        <div className="ops-flight__detail">
          <dl>
            <div>
              <dt>骑乘次数</dt>
              <dd>{amounts(row.rides)}</dd>
            </div>
            {mini ? (
              <>
                <div>
                  <dt>来源</dt>
                  <dd>{platform}小游戏</dd>
                </div>
                <div>
                  <dt>宝箱奖励</dt>
                  <dd>{drawResult(row)}</dd>
                </div>
              </>
            ) : (
              <>
                <div>
                  <dt>扣减前火花</dt>
                  <dd>{precision(row.gross)}</dd>
                </div>
                <div>
                  <dt>扣减火花（5%）</dt>
                  <dd>{precision(row.share)}</dd>
                </div>
              </>
            )}
            <div>
              <dt>跑酷到账</dt>
              <dd>{amounts(row.sparks)}</dd>
            </div>
            <div>
              <dt>{pending ? '存档时间' : '结算时间'}</dt>
              <dd>{fmt(row.savedAt)}</dd>
            </div>
            <div>
              <dt>{mini ? '开箱时间' : '抽奖时间'}</dt>
              <dd>{fmt(row.drawnAt)}</dd>
            </div>
          </dl>
          {row.cargo && (
            <p>
              {row.cargo.extracted ? '带回' : '遗失'} {row.cargo.items.length} 件宝物 ·{' '}
              {row.cargo.items.map((id) => treasure(id).name).join('、')}
            </p>
          )}
          <p>
            {pending
              ? row.state === 'launched'
                ? '仅收到起飞记录，暂无已验证成绩。'
                : '本局未结算，数据截至最后一次存档。'
              : mini
                ? '到账火花为飞行收益和宝箱奖励之和。'
                : '跑酷扣减 5% 后直接到账，保留四位小数。到账火花含跑酷和本局抽奖。'}
            {row.partial && ' 旧存档补录，未保存的明细显示为「—」。'}
          </p>
          <div className="ops-flight__ids">
            <span>对局 ID　{row.id}</span>
            <span>{row.pilot ? '飞行员编号　#' + row.pilot : '用户 ID　' + row.userId}</span>
          </div>
        </div>
      )}
    </article>
  )
}

export function GameLogs({
  data,
  pending,
  filters,
  apply,
  inspectUser,
  inspectPilot,
}: {
  data?: AdminGamePage
  pending: boolean
  filters: Filters
  apply: (f: Filters) => void
  inspectUser: (id: string) => void
  inspectPilot: (pilot: string, source: 'wechat' | 'douyin') => void
}) {
  const page = data?.page ?? 1
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1
  const update = (form: HTMLFormElement) =>
    apply({ userId: filters.userId, source: filters.source, ...Object.fromEntries(new FormData(form)) })
  const reset = () => apply({})
  const metrics = [
    ['开局数', data?.total, '按实际起飞统计'],
    ['玩家人数', data?.players, '同一玩家只算一次'],
    ['最远距离', data?.best, '米 · 已验证成绩'],
    ['到账火花', data?.paid, '飞行与奖励合计'],
  ] as const
  return (
    <div className="ops-pets ops-games" aria-busy={pending}>
      <div className="ops-metrics ops-pets__numbers">
        {metrics.map(([label, value, caption]) => (
          <div className="ops-panel" key={label}>
            <span>{label}</span>
            <strong>{amounts(value)}</strong>
            <small>{caption}</small>
          </div>
        ))}
      </div>
      <section className="ops-panel ops-directory">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            update(e.currentTarget)
          }}
        >
          <header>
            <h2>
              <Gamepad2 size={18} />
              小喷友跑酷
            </h2>
            <div className="ops-period" role="group" aria-label="对局来源">
              {[
                ['', '全部'],
                ['web', '主站'],
                ['wechat', '微信'],
                ['douyin', '抖音'],
              ].map(([source, label]) => (
                <button
                  key={source}
                  type="button"
                  aria-pressed={(filters.source || '') === source}
                  onClick={() => apply({ ...filters, source, userId: undefined, page: undefined })}
                >
                  {label}
                </button>
              ))}
            </div>
            <span>北京时间 · 保留 90 天</span>
          </header>
          {filters.userId && (
            <button
              className="ops-games__scope"
              type="button"
              onClick={() => apply({ ...filters, userId: undefined, page: undefined })}
              aria-label="取消指定用户筛选"
            >
              <span>仅看此用户　{data?.rows[0]?.name || filters.userId.replace(/^wx:/, '#')}</span>
              <X size={14} />
            </button>
          )}
          <div className="ops-segments">
            <div className="ops-input">
              <Search size={16} />
              <input
                type="search"
                name="q"
                maxLength={80}
                aria-label="查找对局"
                placeholder={'昵称、飞行员编号、用户或对局 ID'}
                defaultValue={filters.q}
              />
            </div>
            <select
              className="ops-field"
              name="period"
              aria-label="开局时间"
              value={filters.period || '7d'}
              onChange={(e) => update(e.target.form!)}
            >
              {rangeOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <select
              className="ops-field"
              name="track"
              aria-label="赛道"
              value={filters.track ?? ''}
              onChange={(e) => update(e.target.form!)}
            >
              <option value="">全部赛道</option>
              {TRACKS.map((track, i) => (
                <option key={i} value={i}>
                  {track.name}
                </option>
              ))}
            </select>
            <select
              className="ops-field"
              name="status"
              aria-label="结果"
              value={filters.status || ''}
              onChange={(e) => update(e.target.form!)}
            >
              {resultOptions.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <button type="submit" className="ops-btn ops-btn--primary" disabled={pending}>
              搜索
            </button>
            <button
              type="button"
              className="ops-link"
              onClick={(e) => {
                e.currentTarget.form?.reset()
                reset()
              }}
            >
              重置
            </button>
          </div>
        </form>
        <div className="ops-flight__row ops-directory__head">
          {['玩家 / 开局时间', '赛道', '状态', '时长', '距离', '金币', '奖励', '到账火花'].map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
        {data?.rows.map((row, index) => (
          <FlightRow
            key={row.id}
            row={row}
            index={index}
            inspectUser={inspectUser}
            inspectPilot={inspectPilot}
          />
        ))}
        {!data?.rows.length && (data || pending) && (
          <div className="ops-empty" role="status">
            {pending ? (
              '正在加载对局…'
            ) : (
              <>
                <SearchX size={22} />
                暂无符合条件的对局
                <small>仅统计主站、微信和抖音登录后的对局，本机试玩不记录。</small>
                <button type="button" className="ops-link" onClick={reset}>
                  重置筛选
                </button>
              </>
            )}
          </div>
        )}
        {data && (data.total > 0 || page > 1) && (
          <footer className="ops-pager">
            <span>共 {count(data.total)} 局</span>
            <button
              type="button"
              className="ops-btn"
              disabled={pending || page <= 1}
              aria-label="上一页"
              onClick={() => apply({ ...filters, page: String(page - 1) })}
            >
              <ChevronLeft size={16} />
            </button>
            <span aria-live="polite">
              {page} / {pages}
            </span>
            <button
              type="button"
              className="ops-btn"
              disabled={pending || page >= pages}
              aria-label="下一页"
              onClick={() => apply({ ...filters, page: String(page + 1) })}
            >
              <ChevronRight size={16} />
            </button>
          </footer>
        )}
      </section>
    </div>
  )
}
