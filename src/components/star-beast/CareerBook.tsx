'use client'
import { useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { findPeopleClient } from '@/api/findPeople'
import { usePeopleSearch } from '@/hooks/usePeopleSearch'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { CAREER_DROPS, careerPool } from '@/lib/careerDrops'
import { atlasIndustries } from '@/lib/industryAtlas'
import { STAR_STAGES } from '@/lib/starRewards'
import { industrySymbols } from '../home/industrySymbols'
import { initialPartOdds } from '@/lib/jetSets'
import { INVENTORY, cardById, STARTER, wear } from '@/lib/starBeast'
import { PixelIcon } from './PixelIcon'
import { BeastArt } from './BeastArt'
import { Rank } from './Rank'
import './CareerBook.css'

const order = INVENTORY.map((c) => c.id)
const ranked = CAREER_DROPS.map((r) => ({ ...r, chance: initialPartOdds(r.part) })).sort(
  (a, b) => order.indexOf(a.part) - order.indexOf(b.part),
)
const byId = new Map(atlasIndustries.map((i) => [i.industryId, i]))
const label = (id: string) => byId.get(id)?.name ?? id
const short = (id: string) => industrySymbols[id]?.[0] ?? label(id)
type Props = { lit: string[]; close: () => void; unlockDemo?: (id: string) => void; draw: () => void }

export function CareerBook({ lit, close, unlockDemo, draw }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const { open } = usePeopleSearch()
  const [all, setAll] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState(false)
  const [id, setId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const locked = careerPool(lit)
  const have = new Set(lit)
  const next = STAR_STAGES.find((s) => s.count > have.size)
  const target = byId.get(id)
  const eligible = CAREER_DROPS.length - locked.size
  const want = CAREER_DROPS.filter((r) => r.ids.some((key) => key === id))
  const matches = atlasIndustries.filter(
    (i) =>
      (!filter || !have.has(i.industryId)) &&
      [i.name, ...i.keywords, short(i.industryId)].some((key) =>
        key.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  )
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  function choose(key: string) {
    setId(key)
    setError(false)
  }
  async function connect() {
    if (!target || busy) return
    if (unlockDemo) {
      unlockDemo(id)
      return
    }
    setBusy(true)
    setError(false)
    try {
      const result = await findPeopleClient('帮我找从事' + target.name + '的人')
      if (!ref.current?.open) return
      close()
      open(result)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      aria-label="职业图鉴"
      className="cb"
      onCancel={(e) => {
        e.preventDefault()
        if (id) choose('')
        else close()
      }}
    >
      <section>
        <header>
          <b>
            <PixelIcon name="grid" />
            职业图鉴
          </b>
          <small>
            {unlockDemo ? '试玩 · ' : ''}
            {have.size} / {atlasIndustries.length}
          </small>
          <button type="button" aria-label="关闭职业图鉴" onClick={close}>
            <PixelIcon name="close" />
          </button>
        </header>
        <div className="cb-meter">
          <i style={{ width: (100 * have.size) / atlasIndustries.length + '%' }} />
        </div>
        <p>
          结识直接好友，每点亮一个新职业可领 1 火花。
          {next ? '再点亮 ' + (next.count - have.size) + ' 个，额外得 ' + next.reward + ' 火花。' : '全部点亮！'}
        </p>
        <nav>
          {[
            '稀有度排名  ' + eligible + '/' + CAREER_DROPS.length,
            '全部职业  ' + have.size + '/' + atlasIndustries.length,
          ].map((s, i) => (
            <button
              key={i}
              aria-pressed={!!i === all}
              onClick={() => {
                setAll(!!i)
                choose('')
              }}
            >
              {s}
            </button>
          ))}
        </nav>
        {all ? (
          <div className="cb-search">
            <input
              type="search"
              placeholder="按职业、行业或关键词搜索"
              aria-label="搜索职业"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button aria-pressed={filter} onClick={() => setFilter(!filter)}>
              {filter ? '✓ ' : ''}只看未点亮
            </button>
          </div>
        ) : (
          <p>点亮所需职业后入池。下方为全解锁、满库存时的单件抽中率。</p>
        )}
        <div className="cb-scroll" key={String(all)}>
          {all ? (
            <div className="cb-index">
              {matches.map((i) => (
                <button
                  key={i.industryId}
                  aria-label={i.name}
                  title={i.name}
                  data-lit={have.has(i.industryId)}
                  aria-pressed={id === i.industryId}
                  onClick={() => choose(i.industryId)}
                >
                  <PixelIcon name={have.has(i.industryId) ? 'star' : 'lock'} />
                  {short(i.industryId)}
                </button>
              ))}
              {!matches.length && <p>没有匹配的职业</p>}
            </div>
          ) : (
            <div className="cb-drops">
              {ranked.map((r) => {
                const card = cardById(r.part)!
                const missing = r.ids.filter((key) => !have.has(key))
                return (
                  <article key={r.part} data-open={!locked.has(r.part)} className={'cb-' + card.tier}>
                    <div className="cb-spec">
                      <div>
                        <Rank tier={card.tier} />
                        <BeastArt part={card.slot} look={wear(STARTER, card)} />
                      </div>
                      <section>
                        <small>{r.group}</small>
                        <b>{card.name}</b>
                        <small className="cb-chance">{r.chance.toFixed(3)}%</small>
                        <em>
                          {missing.length > 0 && <PixelIcon name="lock" />}
                          {missing.length ? '还差 ' + missing.length + ' 项' : '✓ 已入池'}
                        </em>
                      </section>
                    </div>
                    <div className="cb-tags">
                      {r.ids.map((key) => (
                        <button
                          key={key}
                          aria-label={label(key)}
                          aria-pressed={id === key}
                          onClick={() => choose(key)}
                          data-lit={have.has(key)}
                        >
                          {have.has(key) ? '✓ ' : '+ '}
                          {short(key)}
                        </button>
                      ))}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
        {target ? (
          <footer className="cb-focus" aria-live="polite">
            <div>
              <strong>{target.name}</strong>
              <small>
                {error
                  ? '搜索失败，请重试'
                  : (have.has(id) ? '已点亮' : '待点亮') +
                    (want.length
                      ? ' · 关联' + want.map((x) => cardById(x.part)?.name).join('、')
                      : ' · 计入图鉴里程碑')}
              </small>
            </div>
            {(!unlockDemo || !have.has(id)) && (
              <button disabled={busy} onClick={() => void connect()}>
                {busy ? '查找中…' : unlockDemo ? '模拟点亮' : '去找人'}
              </button>
            )}
            <button aria-label="收起职业" onClick={() => choose('')}>
              <PixelIcon name="close" />
            </button>
          </footer>
        ) : (
          <footer>
            {unlockDemo ? (
              <span>点职业可模拟点亮</span>
            ) : (
              <Link href="/me/atlas" onClick={close}>
                查看当前好友 ›
              </Link>
            )}
            <button onClick={draw}>
              去抽卡 <PixelIcon name="arrow" />
            </button>
          </footer>
        )}
      </section>
    </dialog>
  )
}
