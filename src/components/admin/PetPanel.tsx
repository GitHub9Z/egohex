import { cardById, partName, type BeastLook } from '@/lib/starBeast'
import { BeastArt } from '@/components/star-beast/BeastArt'
import { ArrowUpRight, Gamepad2 } from 'lucide-react'
import { StarMark } from '@/components/StarMark'
import type { AdminUserDetail, PetMetrics } from '@/types/admin'
import { count, fmt, type Filters, type Selection } from './consoleData'

const percent = (n: number, total: number) => total ? Number((n / total * 100).toFixed(1)) + '%' : '—'
function outfit(beast: BeastLook) {
  return [partName(beast, 'head'), partName(beast, 'body'), partName(beast, 'back'), partName(beast, 'scene')].join(' · ')
}

export function PetPanel({ data, pending, users, inspect, games }: {
  data?: PetMetrics
  pending: boolean
  users: (f: Filters) => void
  inspect: (s: Selection) => void
  games: () => void
}) {
  if (!data) return pending ? <div className="ops-empty" role="status">正在加载小喷友数据…</div> : null
  const { accounts, owners, buyers, drawSpend, rideSpend, marketSpend, recent } = data
  return <div className="ops-pets">
    <div className="ops-metrics ops-pets__numbers">
      <button className="ops-panel" type="button" onClick={() => users({ pet: 'owned' })}>
        <span>拥有小喷友 <ArrowUpRight size={15} /></span><strong>{count(owners)}</strong>
        <small>占注册用户 {percent(owners, accounts)}</small>
      </button>
      <button className="ops-panel" type="button" onClick={() => users({ pet: 'paid' })}>
        <span>消费人数 <ArrowUpRight size={15} /></span><strong>{count(buyers)}</strong>
        <small>占拥有人数 {percent(buyers, owners)}</small>
      </button>
      <div className="ops-panel">
        <span>抽卡与背景</span><strong>{count(drawSpend)}</strong><small>累计消耗火花</small>
      </div>
      <div className="ops-panel">
        <span>累计消耗火花</span><strong>{count(drawSpend + rideSpend + marketSpend)}</strong>
        <small>含坐骑 {count(rideSpend)} · 市场购入 {count(marketSpend)}</small>
      </div>
    </div>
    <section className="ops-panel ops-pets__recent">
      <header><div><h2>最近更新的小喷友</h2><p>按造型更新时间排序</p></div>
        <button type="button" className="ops-link" onClick={games}><Gamepad2 size={16} />游戏日志 <ArrowUpRight size={15} /></button>
      </header>
      <div className="ops-pet-grid">
        {recent.map(({ userId, displayName, beast, updatedAt, spent }) =>
          <button type="button" key={userId} onClick={() => inspect({ kind: 'user', id: userId, panel: 'pet' })}>
            <span className="ops-sprite"><BeastArt look={beast} /></span>
            <span><b>{displayName || '未命名用户'}</b>
              <span>消费 {count(spent)} 火花</span>
              <small title={outfit(beast)}>{outfit(beast)}</small>
            </span>
            <time>{fmt(updatedAt)}</time>
          </button>)}
      </div>
      {!recent.length && <div className="ops-empty">暂无小喷友造型</div>}
    </section>
  </div>
}

export function Companion({ user }: { user: AdminUserDetail }) {
  const { beast, wallet, influence } = user
  return <section className="ops-companion">
    {beast ? <div className="ops-companion__hero">
      <span style={{width:126}}><BeastArt look={beast} /></span>
      <div><h3>小喷友</h3>
        <p>{outfit(beast)}</p><small>影响力 {count(influence)}</small></div>
    </div> : <p>这位用户尚未拥有小喷友。</p>}
    <dl className="ops-stats">
      <div><dt>可用火花</dt><dd><StarMark amount={wallet.available} /></dd></div>
      <div><dt>累计获得</dt><dd>{count(wallet.earned)}</dd></div>
      <div><dt>小喷友消费</dt><dd>{count(wallet.spent)}</dd></div>
    </dl>
    <p className="ops-wallet-note">可用和累计获得按账户统计。小喷友消费仅含抽卡、背景、坐骑和市场购入。</p>
    <h3>小喷友消费明细</h3>
    {user.purchases.length ? <ul>{user.purchases.map((row,i) => {
      const label = 'label' in row ? row.label : '抽卡 · ' + (cardById(row.card)?.name ?? row.card)
      return <li key={row.createdAt+i}><span>{label}</span><time>{fmt(row.createdAt)}</time><b>−{count(row.price)}</b></li>
    })}</ul> : <p>暂无消费</p>}
  </section>
}
