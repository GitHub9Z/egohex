import { ChevronLeft, ChevronRight, PawPrint, Plus, Search, SearchX } from 'lucide-react'
import { UserBadgePills } from '@/components/UserBadgePills'
import { getPetBreed, PET_BREEDS } from '@/lib/pixelPet'
import type { AdminUsersPage } from '@/types/admin'
import { USER_BADGE_PRESETS } from '@/types/userBadge'
import { activityTitle, count, fmt, relativeTime, type Filters, type Selection, type UserPanel } from './consoleData'

const ranges = [
  ['', '全部时间'], ['today', '今日活跃'], ['24h', '近 24 小时'], ['7d', '近 7 天'], ['30d', '近 30 天'],
  ['inactive', '30 天未活跃'], ['never', '从未活跃'],
]

export function Audience({ data, pending, filters, apply, inspect }: {
  data?: AdminUsersPage
  pending: boolean
  filters: Filters
  apply: (filters: Filters) => void
  inspect: (s: Selection) => void
}) {
  if (!data && !pending) return null
  const page = data?.page ?? Number(filters.page || 1)
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1
  const registered = filters.sort === 'registered'
  const update = (form: HTMLFormElement, patch: Filters = {}) => {
    const fields = Object.fromEntries(new FormData(form))
    apply({ sort: filters.sort, ...fields, ...patch })
  }
  return (
    <section className="ops-panel ops-directory" aria-busy={pending}>
      <form role="search" onSubmit={e => { e.preventDefault(); update(e.currentTarget) }}>
        <header>
          <div className="ops-period" role="group" aria-label="用户排序">
            {(['active', 'registered'] as const).map(sort =>
              <button key={sort} type="button" aria-pressed={registered === (sort === 'registered')}
                onClick={e => update(e.currentTarget.form!, { sort })}>{sort === 'active' ? '最近活跃' : '最新注册'}</button>
            )}
          </div>
          <span role="status">{data ? '共 ' + count(data.total) + ' 人' : pending ? '查询中…' : '—'}</span>
        </header>
        <div className="ops-segments">
          <div className="ops-input"><Search size={16} />
            <input name="q" type="search" placeholder="昵称、脱敏手机号或完整 ID" defaultValue={filters.q} maxLength={80} aria-label="关键词" />
          </div>
          <select className="ops-field" name="period" aria-label="活跃时间" value={filters.period || ''}
            onChange={e => update(e.target.form!)}>
            {ranges.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
          <select className="ops-field" name="badge" aria-label="身份标签" value={filters.badge || ''}
            onChange={e => update(e.target.form!)}>
            <option value="">全部身份</option>
            {USER_BADGE_PRESETS.map(b => <option key={b.text}>{b.text}</option>)}
            <option value="custom">自定义标签</option><option value="none">无标签</option>
          </select>
          <select className="ops-field" name="pet" aria-label="宠物筛选" value={filters.pet || ''}
            onChange={e => update(e.target.form!)}>
            <option value="">全部宠物</option><option value="owned">已认领</option><option value="none">未认领</option>
            <option value="paid">消费过火花</option>
            <option value="starling">小喷友</option>
            <optgroup label="历史品种">{PET_BREEDS.map(b => <option key={b.id} value={b.id}>{b.nameZh}</option>)}</optgroup>
          </select>
          <button type="submit" className="ops-btn ops-btn--primary" disabled={pending}>搜索</button>
          <button className="ops-link" type="button" onClick={e => { e.currentTarget.form?.reset(); apply({}) }}>重置</button>
        </div>
      </form>

      <div className="ops-directory__grid ops-directory__head">
        <span>用户</span><span>身份标签</span><span>最近活跃</span><span>当前宠物</span>
        <span>发布 / 人脉 / 粉丝</span><span>注册时间</span>
      </div>
      {data?.users.map((u, i) => {
        const name = u.displayName || '未命名用户'
        const open = (panel: UserPanel = 'overview') => inspect({ kind: 'user', id: u.id, panel })
        return <article className="ops-directory__grid ops-member" key={u.id}>
          <button className="ops-member__name" onClick={() => open()} aria-label={name + '的用户详情'}>
            <span className="ops-initial" data-color={i % 4}>{Array.from(name)[0]}</span>
            <span><b title={name}>{name}</b><small>{u.phoneMasked || '—'}</small></span>
          </button>
          <button className="ops-member__badges" onClick={() => open('badges')} aria-label={'管理' + name + '的标签'}>
            {u.badges.length ? <UserBadgePills badges={u.badges} /> : <span><Plus size={13} />标签</span>}
          </button>
          <button className="ops-member__activity" onClick={() => open('activity')} title={fmt(u.lastActiveAt)}>
            <time>{relativeTime(u.lastActiveAt, data.generatedAt)}</time>
            {u.action && <small>{activityTitle(u.action)}</small>}
          </button>
          <button className="ops-member__pet" onClick={() => open('pet')}>
            {u.petBreed ? <><PawPrint size={14} />{u.petBreed === 'starling' ? '小喷友' : getPetBreed(u.petBreed).nameZh}</> : <small>未认领</small>}
          </button>
          <span className="ops-member__stats">
            <span>发布 </span>{u.posts}<i /><span>人脉 </span>{u.connections}<i /><span>粉丝 </span>{u.followers}
          </span>
          <time className="ops-member__joined"><span>注册 </span>{fmt(u.createdAt)}</time>
          <button className="ops-open" onClick={() => open()} aria-label={'打开' + name + '的详情'}><ChevronRight size={16} /></button>
        </article>
      })}
      {!data?.users.length && <div className="ops-empty" role="status">
        {pending ? '正在查找用户…' : <><SearchX size={22} />没有匹配的用户
          <button className="ops-link" type="button" onClick={() => apply({})}>查看全部用户</button></>}
      </div>}
      {data && (data.total > 0 || page > 1) && <footer className="ops-pager">
        <span>共 {count(data.total)} 人</span>
        <button type="button" className="ops-btn" disabled={pending || page <= 1}
          onClick={() => apply({ ...filters, page: String(page - 1) })} aria-label="上一页"><ChevronLeft size={16} /></button>
        <span aria-live="polite">{page} / {pages}</span>
        <button type="button" className="ops-btn" disabled={pending || page >= pages}
          onClick={() => apply({ ...filters, page: String(page + 1) })} aria-label="下一页"><ChevronRight size={16} /></button>
      </footer>}
    </section>
  )
}
