'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { SLOT_NAME, STARTER, wear, type Card } from '@/lib/starBeast'
import { type BeastState, PARTS, rankedParts } from '@/lib/jetSets'
import { CAREER_DROPS, careerPool } from '@/lib/careerDrops'
import { atlasIndustries } from '@/lib/industryAtlas'
import { BeastArt } from './BeastArt'
import { Rank } from './Rank'
import { PixelIcon } from './PixelIcon'
import './PartRanks.css'

type Tab = 'all' | (typeof PARTS)[number]
const tabs: Tab[] = ['all', ...PARTS]
const labels = new Map(atlasIndustries.map((i) => [i.industryId, i.name]))
const all = rankedParts()
const pageSize = 18
function matches(tab: Tab, query: string) {
  const term = query.trim().toUpperCase()
  return all.filter(
    ({ card }) =>
      (tab === 'all' || card.slot === tab) && (card.name.toUpperCase().includes(term) || card.tier === term),
  )
}

export function PartRanks({
  account,
  close,
  tryOn,
  atlas,
}: {
  account: BeastState
  close: () => void
  tryOn: (part: Card) => void
  atlas: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [tab, setTab] = useState<Tab>('all')
  const [limit, setLimit] = useState(pageSize)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(all[0])
  const locked = careerPool(account.careers)
  const owned = new Set(account.sets.flatMap((set) => PARTS.map((k) => k + '-' + set.parts[k])))
  const items = matches(tab, query)
  const rule = CAREER_DROPS.find((r) => r.part === selected.card.id)
  const missing = rule?.ids.filter((id) => !account.careers.includes(id)) ?? []
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  function filter(next: Tab, value: string) {
    setTab(next)
    setQuery(value)
    setLimit(pageSize)
    if (list.current) list.current.scrollTop = 0
    const item = matches(next, value)[0]
    if (item) setSelected(item)
  }
  return (
    <dialog ref={dialog} className="part-ranks" aria-label="部位稀有度排行" onCancel={close}>
      <section>
        <header>
          <b>部位稀有度排行</b>
          <small>共 {all.length} 件</small>
          <button type="button" onClick={close} aria-label="关闭部位排行">
            <PixelIcon name="close" />
          </button>
        </header>
        <nav aria-label="部位筛选">
          {tabs.map((t) => (
            <button key={t} type="button" aria-pressed={tab === t} onClick={() => filter(t, query)}>
              {t === 'all' ? '全部' : SLOT_NAME[t]}
            </button>
          ))}
        </nav>
        <div className="pr-search">
          <input
            type="search"
            placeholder="搜索名称或等级"
            aria-label="搜索名称或等级"
            value={query}
            onChange={(e) => filter(tab, e.target.value)}
          />
          <span>
            全解锁初始概率
            <br />
            同等级同概率并列
          </span>
        </div>
        <div className="pr-scroll" ref={list}>
          {items.length === 0 && <p>没有匹配的部位</p>}
          <div className="pr-cards">
            {items.slice(0, limit).map((item) => {
              const { card, rank, chance } = item
              const have = owned.has(card.id) || card.tier === 'N'
              return (
                <button
                  type="button"
                  key={card.id}
                  data-tier={card.tier}
                  aria-pressed={selected === item}
                  onClick={() => setSelected(item)}
                >
                  <span className="pr-top">
                    <b>{chance ? '#' + rank : '初始'}</b>
                    {card.tier !== 'N' && <Rank tier={card.tier} />}
                  </span>
                  <BeastArt look={wear(STARTER, card)} part={card.slot} />
                  <strong>{card.name}</strong>
                  <small>
                    {SLOT_NAME[card.slot]} · {chance ? chance.toFixed(3) + '%' : '自带'}
                  </small>
                  {locked.has(card.id) && (
                    <i aria-label="未解锁">
                      <PixelIcon name="lock" />
                    </i>
                  )}
                  {have && (
                    <i className="pr-have" aria-label="已拥有">
                      <PixelIcon name="check" />
                    </i>
                  )}
                </button>
              )
            })}
          </div>
          {limit < items.length && (
            <button type="button" className="pr-more" onClick={() => setLimit((n) => n + pageSize)}>
              继续查看 · {limit}/{items.length}
            </button>
          )}
        </div>
        {items.length > 0 && (
          <footer>
            <div>
              <b>
                {selected.card.name} · {SLOT_NAME[selected.card.slot]}
              </b>
              {missing.length ? (
                <button type="button" onClick={atlas}>
                  还需点亮 {missing.map((id) => labels.get(id) ?? id).join('、')} ›
                </button>
              ) : (
                <span>
                  {selected.card.tier === 'N'
                    ? '初始部件，不参与抽取'
                    : rule
                      ? '职业限定 · 已解锁'
                      : '常规部件 · 随套装抽取'}
                </span>
              )}
            </div>
            <button type="button" className="sb-main" onClick={() => tryOn(selected.card)}>
              试穿
            </button>
          </footer>
        )}
      </section>
    </dialog>
  )
}
