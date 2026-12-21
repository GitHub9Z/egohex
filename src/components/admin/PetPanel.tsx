import { cardById, partName } from '@/lib/starBeast'
import { BeastArt } from '@/components/star-beast/BeastArt'
import { useState } from 'react'
import { ArrowUpRight, ChevronRight, PawPrint, Shirt } from 'lucide-react'
import { PixelPet } from '@/components/pixel-pet/PixelPet'
import { StarMark } from '@/components/StarMark'
import { getPetBreed, PET_ACCESSORIES, PET_OUTFITS, PET_STAGES, type PetItemId, type PublicPet } from '@/lib/pixelPet'
import type { AdminUserDetail, PetMetrics } from '@/types/admin'
import { count, fmt, type Filters, type Selection } from './consoleData'

const catalog = [...PET_OUTFITS, ...PET_ACCESSORIES]
const itemName = (id: PetItemId) => catalog.find(item => item.id === id)?.nameZh ?? id
const percent = (n: number, total: number) => total ? Number((n / total * 100).toFixed(1)) + '%' : '—'
const stage = (pet: PublicPet) => PET_STAGES.find(s => s.id === pet.form)?.nameZh
function outfit(pet: PublicPet) {
  if (pet.beast) return [partName(pet.beast, 'head'), partName(pet.beast, 'body'), partName(pet.beast, 'back'), partName(pet.beast, 'scene')].join(' · ')
  return [pet.outfit, pet.accessory].filter(id => id !== 'none').map(itemName).join(' · ') || '原生造型'
}

export function PetPanel({ data, pending, users, inspect }: {
  data?: PetMetrics
  pending: boolean
  users: (f: Filters) => void
  inspect: (s: Selection) => void
}) {
  const [expanded, setExpanded] = useState(false)
  if (!data) return pending ? <div className="ops-empty" role="status">正在加载宠物数据…</div> : null
  const { accounts, owners, buyers, adoptions, adoptionSpend, wardrobeSpend, drawSpend, rideSpend, marketSpend, breeds, items, recent } = data
  const most = Math.max(1, ...breeds.map(b => b.n))
  const peak = Math.max(1, ...items.map(i => i.n))
  return <div className="ops-pets">
    <div className="ops-metrics ops-pets__numbers">
      <button className="ops-panel" type="button" onClick={() => users({ pet: 'owned' })}>
        <span>宠物主人 <ArrowUpRight size={15} /></span><strong>{count(owners)}</strong>
        <small>占注册用户 {percent(owners, accounts)}</small>
      </button>
      <div className="ops-panel">
        <span>累计认领</span><strong>{count(adoptions)}</strong>
        <small>含 {count(adoptions - owners)} 只追加认领</small>
      </div>
      <button className="ops-panel" type="button" onClick={() => users({ pet: 'paid' })}>
        <span>火花消费人数 <ArrowUpRight size={15} /></span><strong>{count(buyers)}</strong>
        <small>占宠物主人 {percent(buyers, owners)}</small>
      </button>
      <div className="ops-panel">
        <span>累计支出火花</span><strong>{count(adoptionSpend + wardrobeSpend + drawSpend + rideSpend + marketSpend)}</strong>
        <small>抽卡和背景 {count(drawSpend)} · 坐骑 {count(rideSpend)} · 市场 {count(marketSpend)} · 认领和服饰 {count(adoptionSpend + wardrobeSpend)}</small>
      </div>
    </div>
    <div className="ops-recent">
      <section className="ops-panel ops-ranking">
        <header><h2><PawPrint size={17} />历史宠物品种</h2><span>主人数量</span></header>
        {breeds.slice(0, expanded ? undefined : 5).map(({ id, n }) =>
          <button key={id} type="button" onClick={() => users({ pet: id })}>
            <span>{getPetBreed(id).nameZh}</span><i><i style={{ width: n / most * 100 + '%' }} /></i>
            <b>{count(n)}</b><ChevronRight size={14} />
          </button>)}
        {!breeds.length && <div className="ops-empty">还没有人认领宠物</div>}
      </section>
      <section className="ops-panel ops-ranking">
        <header><h2><Shirt size={17} />历史服饰排行</h2><span>售出件数 / 火花</span></header>
        {items.slice(0, expanded ? undefined : 5).map(({ id, n, spent }) =>
          <div key={id}>
            <span>{itemName(id)}</span><i><i style={{ width: n / peak * 100 + '%' }} /></i>
            <b>{count(n)} 件</b><span>{count(spent)}</span>
          </div>)}
        {!items.length && <div className="ops-empty">暂无付费服饰记录</div>}
      </section>
    </div>
    {Math.max(items.length, breeds.length) > 5 &&
      <button type="button" className="ops-link ops-pets__expand" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>
        {expanded ? '收起排行' : '展开全部排行'}
      </button>}
    <section className="ops-panel ops-pets__recent">
      <header><div><h2>最近更新的宠物</h2><p>按主人保存造型的时间排序</p></div>
        <button type="button" className="ops-link" onClick={() => users({ pet: 'owned' })}>全部主人 <ArrowUpRight size={15} /></button>
      </header>
      <div className="ops-pet-grid">
        {recent.map(({ userId, displayName, pet, updatedAt }) =>
          <button type="button" key={userId} onClick={() => inspect({ kind: 'user', id: userId, panel: 'pet' })}>
            <span className="ops-sprite">{pet.beast ? <BeastArt look={pet.beast} /> : <PixelPet pet={pet} size={76} still />}</span>
            <span><b>{displayName || '未命名用户'}</b>
              <span>{pet.beast ? '小喷友' : getPetBreed(pet.breed).nameZh+' · '+stage(pet)}</span>
              <small>{outfit(pet)}</small>
            </span>
            <time>{fmt(updatedAt)}</time>
          </button>)}
      </div>
      {!recent.length && <div className="ops-empty">暂无宠物记录</div>}
    </section>
  </div>
}

export function Companion({ user }: { user: AdminUserDetail }) {
  const { pet, wallet, influence } = user
  return <section className="ops-companion">
    {pet ? <div className="ops-companion__hero">
      {pet.beast ? <span style={{width:126}}><BeastArt look={pet.beast} /></span> : <PixelPet pet={pet} size={126} />}
      <div><h3>{pet.beast ? '小喷友' : getPetBreed(pet.breed).nameZh+' · '+stage(pet)}</h3>
        <p>{outfit(pet)}</p><small>影响力 {count(influence)}</small></div>
    </div> : <p>这位用户尚未认领宠物。</p>}
    <dl className="ops-stats">
      <div><dt>可用</dt><dd><StarMark amount={wallet.available} /></dd></div>
      <div><dt>累计获得</dt><dd>{count(wallet.earned)}</dd></div>
      <div><dt>累计消耗</dt><dd>{count(wallet.spent)}</dd></div>
    </dl>
    <p className="ops-wallet-note">含有效首发、首次解锁行业、阶段和日常任务奖励，以及市场卖出收入。</p>
    {pet && <>
      <h3>已认领 · {wallet.breeds.length}</h3>
      <p>{wallet.breeds.map(id => getPetBreed(id).nameZh).join('、')}</p>
      <h3>已解锁服饰 · {wallet.owned.length}</h3>
      <p>{wallet.owned.map(itemName).join('、') || '还没有解锁付费服饰'}</p>
      <h3>火花消费明细</h3>
      {user.purchases.length ? <ul>{user.purchases.map(row => {
        const label = 'label' in row ? row.label : 'card' in row ? '抽卡 · ' + cardById(row.card)?.name : 'breed' in row ? '认领' + getPetBreed(row.breed).nameZh : '购买' + itemName(row.id)
        return <li key={label + row.createdAt}><span>{label}</span><time>{fmt(row.createdAt)}</time><b>−{count(row.price)}</b></li>
      })}</ul> : <p>暂无消费</p>}
    </>}
  </section>
}
