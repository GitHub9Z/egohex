'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '@/api/http'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { INVENTORY, RARITIES, STARTER, SLOT_NAME, cardById, wear, type Card } from '@/lib/starBeast'
import {
  compareSets,
  MAX_PRICE,
  PAGE_SIZE,
  PARTS,
  SCENE_PRICES,
  setLook,
  type MarketPage,
  type JetSet,
  type Offer,
  type Trade,
} from '@/lib/jetSets'
import { type LabAction, type LabState } from './previewSets'
import { BeastArt, Scenery } from './BeastArt'
import { Rank } from './Rank'
import { AvatarExport } from './AvatarExport'
import { PixelIcon } from './PixelIcon'
import './CollectionBook.css'

const market = '/api/pet/market'
const tabs = { bag: '我的藏品', market: '交易市场', scene: '背景', body: '旧卡' }
type Tab = keyof typeof tabs
type Do = (cmd: LabAction) => Promise<boolean>
type Props = { state: LabState; busy: boolean; submit: Do; refresh: () => void; openDraw: () => void }
function Panel({
  title,
  close,
  busy,
  children,
}: {
  title: string
  busy: boolean
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      className="sb-rules sb-detail"
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <strong>{title}</strong>
        <button aria-label="关闭" disabled={busy} onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  )
}
function History({ item, state }: { item: JetSet; state: LabState }) {
  const [trades, setTrades] = useState<Trade[]>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!item.transfers || state.demo) return
    let current = true
    void api<Trade[]>(market + '?history=' + item.id)
      .then((rows) => {
        if (current) setTrades(rows)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [item.id, item.transfers, state.demo])
  if (!item.transfers) return null
  const rows = state.demo?.history[item.id] ?? trades
  return (
    <details className="sb-history">
      <summary>已转手 {item.transfers} 次 · 最近成交</summary>
      {rows
        ? rows.map((t) => (
            <div key={t.transfer}>
              <span>第 {t.transfer} 次</span>
              <time>{t.createdAt.slice(0, 10)}</time>
              <b>{t.price} 火花</b>
            </div>
          ))
        : failed
          ? '暂时无法读取'
          : '读取中…'}
    </details>
  )
}

function Detail({
  item,
  state,
  submit,
  busy,
  close,
  error,
}: { item: JetSet; close: () => void; error: string } & Pick<Props, 'state' | 'submit' | 'busy'>) {
  const [price, setPrice] = useState('')
  const [selling, setSelling] = useState(false)
  const owner = state.sets.some((x) => x.id === item.id)
  const worn = state.equipped === item.id
  const listing = item.listing
  const amount = Number(price)
  const valid = /^[1-9]\d{0,3}$/.test(price) && amount <= MAX_PRICE
  return (
    <Panel title={'藏品 #' + item.id} close={close} busy={busy}>
      <div className={'sb-specimen sb-' + item.tier}>
        <div>
          <BeastArt look={setLook(item)} animate />
        </div>
        <section>
          <h3>
            套装等级
            <Rank tier={item.tier} />
          </h3>
          {PARTS.map((slot) => {
            const card = cardById(slot + '-' + item.parts[slot])!
            return (
              <div key={slot}>
                <PixelIcon name={slot} />
                {card.name}
                <Rank tier={card.tier} />
              </div>
            )
          })}
        </section>
      </div>
      <p className="sb-serial">诞生于 {item.mintedAt.slice(0, 10)} · 固定三件套 · 不含背景</p>
      <History item={item} state={state} />
      {owner && !selling && <AvatarExport item={item} scene={state.look.scene} />}
      {error && (
        <p role="alert" className="sb-error">
          {error}
        </p>
      )}
      {listing ? (
        owner ? (
          <>
            <p>已上架 · {listing.price} 火花。撤下后可重新装备或定价。</p>
            <button
              className="sb-main"
              disabled={busy}
              onClick={() =>
                void submit({ action: 'cancel', setId: item.id, listingId: listing.id, expectedPrice: listing.price })
              }
            >
              撤下挂单
            </button>
          </>
        ) : (
          <>
            <p>
              余额 {state.available} 火花。
              {state.available >= listing.price
                ? '购买后剩余 ' + (state.available - listing.price) + ' 火花，可再次出售。'
                : '还差 ' + (listing.price - state.available) + ' 火花。'}
            </p>
            <button
              className="sb-main"
              disabled={busy || listing.price > state.available}
              onClick={() =>
                void submit({ action: 'buy', setId: item.id, listingId: listing.id, expectedPrice: listing.price })
              }
            >
              确认购买 · {listing.price} 火花
            </button>
          </>
        )
      ) : selling ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (valid && !busy) void submit({ action: 'list', setId: item.id, expectedPrice: amount })
          }}
        >
          <label>
            售价
            <input
              required
              autoFocus
              value={price}
              inputMode="numeric"
              placeholder={'1 – ' + MAX_PRICE}
              maxLength={4}
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
            />
            火花
          </label>
          <p>
            {worn ? '上架时自动换回初始装扮，背景保留。' : '上架期间暂时不能装备。'}
            {valid ? '成交后到账 ' + amount + ' 火花。' : '成交后全额到账。'}
          </p>
          <button type="submit" className="sb-main" disabled={!valid || busy}>
            确认上架{valid ? ' · ' + amount + ' 火花' : ''}
          </button>
        </form>
      ) : (
        <div className="sb-pair">
          <button disabled={busy} onClick={() => setSelling(true)}>
            <PixelIcon name="market" /> 上架出售
          </button>
          <button disabled={busy} className="sb-main" onClick={() => void submit({ setId: worn ? null : item.id })}>
            {worn ? '换回初始' : '装备整套'}
          </button>
        </div>
      )}
    </Panel>
  )
}

function SetTile({ item, worn, mine, open }: { item: JetSet; worn: boolean; mine: boolean; open: () => void }) {
  return (
    <button
      className={'sb-card sb-set sb-' + item.tier + (worn ? ' equipped' : '')}
      onClick={open}
      aria-label={item.tier + ' #' + item.id + (item.listing ? ' ' + item.listing.price + ' 火花' : '')}
    >
      <span>
        <Rank tier={item.tier} />
        {worn ? <PixelIcon name="check" /> : item.listing && mine ? <PixelIcon name="market" /> : null}
      </span>
      <div>
        <BeastArt look={setLook(item)} />
      </div>
      <strong>#{item.id}</strong>
      {item.listing && (
        <b>
          <PixelIcon name="star" />
          {item.listing.price}
        </b>
      )}
    </button>
  )
}

export function CollectionBook({ state, busy, submit, refresh, openDraw }: Props) {
  const [tab, setTab] = useState<Tab>('bag')
  const [page, setPage] = useState(0)
  const [tier, setTier] = useState('')
  const [tick, setTick] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: MarketPage }>()
  const queryKey = [page, tier, tick, state.revision].join('/')
  const marketPage = response?.key === queryKey ? response.data : undefined
  const failed = response?.key === queryKey && !response.data
  const [detail, setDetail] = useState<JetSet>()
  const [scene, setScene] = useState<Card>()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const legacy = INVENTORY.filter((card) => card.slot !== 'scene' && state.owned.includes(card.id))
  const scenes = INVENTORY.filter((c) => c.slot === 'scene')
  const showLegacy = legacy.length > 3
  const matching = (item: JetSet) => !tier || item.tier === tier
  const mine = state.sets.filter(matching).sort(compareSets)
  const localOffers = state.demo
    ? [
        ...mine.flatMap((i) => (i.listing ? [{ ...i, listing: i.listing, mine: true }] : [])),
        ...state.demo.offers.filter(matching),
      ]
    : null
  const total =
    tab === 'market'
      ? (localOffers?.length ?? marketPage?.total ?? 0)
      : tab === 'bag'
        ? mine.length
        : tab === 'scene'
          ? scenes.length
          : legacy.length
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const current = Math.min(pages - 1, page)
  const start = current * PAGE_SIZE
  const items =
    tab === 'bag'
      ? mine.slice(start, start + PAGE_SIZE)
      : (localOffers?.slice(start, start + PAGE_SIZE) ?? marketPage?.items ?? [])
  useEffect(() => {
    if (tab !== 'market' || state.demo) return
    let live = true
    void api<MarketPage>(market + '?page=' + page + '&tier=' + tier)
      .then((result) => {
        if (!live) return
        if (page && !result.items.length) setPage(0)
        else setResponse({ key: queryKey, data: result })
      })
      .catch(() => {
        if (live) setResponse({ key: queryKey })
      })
    return () => {
      live = false
    }
  }, [tab, page, tier, queryKey, state.demo])
  function close() {
    setDetail(undefined)
    setScene(undefined)
    setError('')
  }
  function select(key: Tab) {
    setPage(0)
    setTier('')
    setTab(key)
    setStatus('')
    setError('')
    if (key === 'market') setTick((n) => n + 1)
  }
  async function act(command: LabAction) {
    setError('')
    try {
      const ok = await submit(command)
      if (!ok) return false
      close()
      if ('action' in command) {
        if (command.action === 'buy') {
          select('bag')
          if (detail) {
            const sorted = [...state.sets, detail].sort(compareSets)
            setPage(Math.floor(sorted.findIndex((item) => item.id === command.setId) / PAGE_SIZE))
          }
        }
        setStatus(
          '#' +
            command.setId +
            ' · ' +
            { buy: '已购入，可装备或再次出售', list: '已上架', cancel: '已撤下' }[command.action],
        )
      } else setStatus('scene' in command ? '背景已解锁并使用' : '装扮已保存')
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : '请重试')
      setTick((n) => n + 1)
      return false
    }
  }
  const loading = tab === 'market' && !state.demo && !marketPage
  const sets = tab === 'bag' || tab === 'market'
  const cost = scene ? SCENE_PRICES[scene.tier] : 0
  const unlocked = scene && state.owned.includes(scene.id)
  return (
    <>
      <div className="sb-tabs sb-collection-tabs" role="group" aria-label="藏品与市场">
        {(Object.keys(tabs) as Tab[])
          .filter((key) => key !== 'body' || showLegacy)
          .map((key) => (
            <button key={key} disabled={busy} aria-pressed={key === tab} onClick={() => select(key)}>
              <PixelIcon name={key} />
              {tabs[key]}
            </button>
          ))}
      </div>
      <div className="sb-bookbar">
        {sets ? (
          <div className="sb-filters">
            {['', ...RARITIES.slice().reverse()].map((key) => (
              <button
                key={key}
                aria-pressed={tier === key}
                onClick={() => {
                  setTier(key)
                  setPage(0)
                  setStatus('')
                }}
              >
                {key || '全部'}
              </button>
            ))}
            <button
              aria-label="刷新藏品和挂单"
              disabled={busy}
              onClick={() => {
                refresh()
                setTick((n) => n + 1)
                setStatus('')
              }}
            >
              <PixelIcon name="refresh" />
            </button>
          </div>
        ) : (
          <span>
            {tab === 'scene'
              ? '已解锁 ' + scenes.filter((c) => state.owned.includes(c.id)).length + ' / ' + scenes.length
              : '旧卡保留 · 不可交易'}
          </span>
        )}
        <div>
          {!loading &&
            (pages > 1 ? (
              <>
                <button disabled={!current} aria-label="上一页" onClick={() => setPage(current - 1)}>
                  <PixelIcon name="arrow" />
                </button>
                <span>
                  {current + 1} / {pages}
                </span>
                <button disabled={current + 1 === pages} aria-label="下一页" onClick={() => setPage(current + 1)}>
                  <PixelIcon name="arrow" />
                </button>
              </>
            ) : sets ? (
              <span>
                {tab === 'market' ? '在售 ' : '共 '}
                {total} 套
              </span>
            ) : null)}
        </div>
      </div>
      {status && (
        <div className="sb-notice" role="status">
          {status}
        </div>
      )}
      {error && !detail && !scene && (
        <p className="sb-error" role="alert">
          {error}
        </p>
      )}
      {sets ? (
        loading ? (
          <p className="sb-tip">{failed ? '挂单读取失败，请刷新' : '正在读取挂单…'}</p>
        ) : items.length ? (
          <div className="sb-cards sb-sets">
            {items.map((item) => (
              <SetTile
                key={item.id}
                item={item}
                worn={item.id === state.equipped}
                mine={tab === 'bag' || (item as Offer).mine}
                open={() => {
                  setError('')
                  setDetail(item)
                }}
              />
            ))}
          </div>
        ) : (
          <div className="sb-empty">
            <BeastArt look={state.look} animate />
            <div>
              <strong>
                {tier ? '暂无 ' + tier + ' 套装' : tab === 'market' ? '还没有挂单' : '收藏第一套小喷友'}
              </strong>
              <p>
                {tier
                  ? '换个等级看看。'
                  : tab === 'market'
                    ? '从我的藏品中选择套装出售。'
                    : '每套都有永久编号，可在市场转手。'}
              </p>
              <button onClick={() => (tier ? setTier('') : tab === 'market' ? select('bag') : openDraw())}>
                {tier ? '查看全部' : tab === 'market' ? '我的藏品' : '去开包'} <PixelIcon name="arrow" />
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="sb-cards">
          {(tab === 'scene' ? scenes : legacy).slice(start, start + PAGE_SIZE).map((card) => {
            const wearing = (card.slot === 'scene' || !state.equipped) && state.look[card.slot] === card.skin
            const owned = state.owned.includes(card.id)
            return (
              <button
                key={card.id}
                disabled={busy || (tab === 'body' && !!state.equipped)}
                className={'sb-card sb-' + card.tier + (wearing ? ' equipped' : '')}
                onClick={() => {
                  setError('')
                  if (card.slot === 'scene') setScene(card)
                  else void act({ card: card.id })
                }}
              >
                <span>
                  <Rank tier={card.tier} />
                  {wearing ? <PixelIcon name="check" /> : !owned ? <PixelIcon name="lock" /> : null}
                </span>
                <div>
                  <BeastArt look={wear(STARTER, card)} part={card.slot} />
                </div>
                <strong>{card.name}</strong>
                <small>
                  {card.slot === 'scene'
                    ? owned
                      ? '已拥有'
                      : SCENE_PRICES[card.tier] + ' 火花'
                    : SLOT_NAME[card.slot]}
                </small>
              </button>
            )
          })}
        </div>
      )}
      {tab === 'body' && state.equipped ? (
        <button className="sb-main" disabled={busy} onClick={() => void act({ setId: null })}>
          换回初始装扮后使用旧卡
        </button>
      ) : (
        <p className="sb-tip">
          {tab === 'scene'
            ? '背景独立使用，不参与套装评级和交易'
            : tab === 'market'
              ? state.demo
                ? '模拟市场 · 试玩交易刷新后重置'
                : '新上架优先 · 成交后可再次出售'
              : tab === 'body'
                ? '仅支持搭配旧版已拥有的部件'
                : state.demo
                  ? '试玩藏品 · 刷新重置'
                  : '等级从高到低 · 点击藏品装备或出售'}
        </p>
      )}
      {detail && <Detail item={detail} state={state} busy={busy} close={close} submit={act} error={error} />}
      {scene && (
        <Panel title={scene.name} close={close} busy={busy}>
          <div className="sb-scene-trial">
            <Scenery skin={wear(STARTER, scene).scene} />
            <BeastArt look={state.look} animate />
          </div>
          <p>
            {unlocked
              ? '可以随时切换，不改变当前套装。'
              : '独立背景，永久保留。当前余额 ' + state.available + ' 火花。'}
          </p>
          {error && (
            <p role="alert" className="sb-error">
              {error}
            </p>
          )}
          <button
            className="sb-main"
            disabled={busy || (!unlocked && state.available < cost)}
            onClick={() => void act(unlocked ? { card: scene.id } : { scene: scene.id, expectedPrice: cost })}
          >
            {unlocked
              ? '使用背景'
              : state.available < cost
                ? '还差 ' + (cost - state.available) + ' 火花'
                : '解锁并使用 · ' + cost + ' 火花'}
          </button>
        </Panel>
      )}
    </>
  )
}
