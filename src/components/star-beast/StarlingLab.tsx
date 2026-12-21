'use client'

import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Rank } from './Rank'
import { PixelIcon } from './PixelIcon'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { api } from '@/api/http'
import { EmptyState } from '../EmptyState'
import { PageShell } from '../social/PageShell'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { petGrowth } from '@/lib/pixelPet'
import {
  CARDS,
  THEMES,
  themeLooks,
  themeName,
  FREE_CARDS,
  SLOT_NAME,
  SLOTS,
  STARTER,
  DRAW_PRICE,
  drawPrice,
  cardById,
  drawPool,
  drawCards,
  type DrawCount,
  partName,
  INVENTORY,
  wear,
  type Slot,
  type BeastState,
  type BeastLook,
  type Card,
} from '@/lib/starBeast'
import { SparkPanel } from './SparkPanel'
import { BeastArt, Scenery } from './BeastArt'
import { JETS, jetPaths } from './jets'
import { Flight } from './Flight'
import { EXHIBIT } from './pixelArt'
import { JetRun } from './JetRun'
import { PackOpening } from './PackOpening'
import './StarlingLab.css'

function Coins({ amount }: { amount: number }) {
  return (
    <span className="sb-coins">
      <PixelIcon name="star" />
      {amount} 火花
    </span>
  )
}

// One low-rate clock for the visible shelf, independent of the flight stage.
function CardShelf({ children, paused }: { children: ReactNode; paused: boolean }) {
  const shelf = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = shelf.current!
    if (paused) return
    const noMotion = matchMedia('(prefers-reduced-motion: reduce)')
    const previews = Array.from(el.querySelectorAll<HTMLElement>('[data-card]')).flatMap((node) => {
      const item = cardById(node.dataset.card)
      if (item?.slot !== 'back') return []
      const paths = node.querySelectorAll<SVGPathElement>('.sb-plume path')
      const frames = Array.from({ length: 16 }, (_, i) => jetPaths(item.skin, i, 0.46))
      return [{ paths, frames }]
    })
    if (!previews.length) return
    let visible = false,
      tick = 0,
      timer: number | undefined
    function sync() {
      window.clearInterval(timer)
      if (!visible || document.hidden || noMotion.matches) return
      timer = window.setInterval(() => {
        tick = (tick + 1) % 16
        for (const { paths, frames } of previews) paths.forEach((p, i) => p.setAttribute('d', frames[tick][i]))
      }, 110)
    }
    const io = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting
      sync()
    })
    io.observe(el)
    document.addEventListener('visibilitychange', sync)
    noMotion.addEventListener('change', sync)
    return () => {
      io.disconnect()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', sync)
      noMotion.removeEventListener('change', sync)
    }
  }, [paused])
  return (
    <div className="sb-cards" ref={shelf}>
      {children}
    </div>
  )
}
const path = '/api/pet/beast'
const sample: BeastState = {
  userId: '',
  active: true,
  look: STARTER,
  owned: FREE_CARDS,
  available: 1 + (CARDS.length - FREE_CARDS.length - 1) * DRAW_PRICE,
  influence: 160,
  revision: 0,
}

function AccountLab({ userId }: { userId: string }) {
  const params = useSearchParams()
  const play = params.get('play') === 'run'
  const tasks = !play && params.get('tab') === 'tasks'
  return (
    <StarlingLab
      key={userId + (play ? ':run' : '')}
      userId={userId}
      openRun={play}
      openTasks={tasks}
      welcome={tasks && params.get('welcome') === '1'}
    />
  )
}

export function MyStarlingPage() {
  const { user, loading, requestSignIn } = useAuth()
  return (
    <PageShell title="我的小喷友" backFallback="/me" paper>
      {loading ? (
        <p className="s-empty">正在加载…</p>
      ) : user ? (
        <Suspense fallback={<p className="s-empty">正在加载…</p>}>
          <AccountLab userId={user.id} />
        </Suspense>
      ) : (
        <EmptyState description="登录后可保存小喷友和部件卡">
          <button className="s-btn s-btn--primary" onClick={() => requestSignIn()}>
            登录
          </button>
          <Link className="s-btn" href="/pet-preview">
            体验抽卡
          </Link>
        </EmptyState>
      )}
    </PageShell>
  )
}

function Habitat({ look }: { look: BeastLook }) {
  const [reaction, setReaction] = useState(0)
  return (
    <button className="sb-habitat" aria-label="和小喷友互动" type="button" onClick={() => setReaction((n) => n + 1)}>
      <Scenery skin={look.scene} />
      <span className="sb-motes" aria-hidden="true">
        {Array.from({ length: 13 }, (_, i) => (
          <i
            key={i}
            style={{
              left: 7 + ((i * 37) % 90) + '%',
              top: 23 + ((i * 17) % 55) + '%',
              animationDelay: -i * 0.71 + 's',
            }}
          />
        ))}
      </span>
      <Flight look={look} stage reaction={reaction} />
    </button>
  )
}

function ConfirmDraw({
  state,
  busy,
  draw,
  preview,
  close,
}: {
  state: BeastState
  busy: boolean
  draw: (count: DrawCount) => void
  preview?: () => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  const pool = drawPool(state.owned)
  const [count, setCount] = useState<DrawCount>(1)
  const price = drawPrice(state.owned, count)
  const short = price > state.available
  return (
    <dialog
      className="sb-rules"
      ref={ref}
      aria-label="确认抽卡"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      <div>
        <header>
          <strong>小喷友神秘包</strong>
          <button type="button" aria-label="关闭" disabled={busy} onClick={close}>
            <PixelIcon name="close" />
          </button>
        </header>
        <div className="sb-count" role="group" aria-label="抽取数量">
          {([1, 10] as const).map((n) => (
            <button
              key={n}
              type="button"
              disabled={busy || pool.cards.length < n}
              aria-pressed={count === n}
              onClick={() => setCount(n)}
            >
              <b>{n === 1 ? '单抽' : '十连'}</b>
              {pool.cards.length < n ? '剩余不足 10 张' : <Coins amount={drawPrice(state.owned, n)} />}
            </button>
          ))}
        </div>
        <p>
          {pool.slots.map((s) => SLOT_NAME[s]).join('、')}
          {pool.slots.length === 1 ? '为最后一类' : '等概率掉落'}。剩余 {pool.cards.length} 张，本次抽 {count}{' '}
          张，不会重复。{count === 10 && '以下为首张概率，每张抽取后重新计算。'}
        </p>
        <div className="sb-odds">
          {pool.odds.map(({ tier, pct }) => (
            <span className={'sb-' + tier} key={tier}>
              <Rank tier={tier} />
              {pct}%
            </span>
          ))}
        </div>
        <p>
          首抽 1 火花，之后每抽 {DRAW_PRICE} 火花。
          {short
            ? '还差 ' + (price - state.available) + ' 火花。'
            : '本次抽取后剩余 ' + (state.available - price) + ' 火花，卡片自动入册。'}
        </p>
        <button type="button" className="sb-main" disabled={busy || short} onClick={() => draw(count)}>
          {busy ? (
            '正在抽取…'
          ) : (
            <>
              {count === 10 ? '确认十连' : '确认开包'} <Coins amount={price} />
            </>
          )}
        </button>
        {preview && (
          <button type="button" className="sb-demo" onClick={preview} disabled={busy}>
            <PixelIcon name="star" />
            预览 SSR 特效 · 不扣火花
          </button>
        )}
      </div>
    </dialog>
  )
}

export function StarlingLab({
  userId = '',
  onLook,
  openRun = false,
  openTasks = false,
  welcome = false,
}: {
  userId?: string
  onLook?: (value: BeastLook) => void
  openRun?: boolean
  openTasks?: boolean
  welcome?: boolean
}) {
  const [state, setState] = useState<BeastState | null>(userId ? null : sample)
  const [attempt, setAttempt] = useState(0)
  const [onlyOwned, setOnlyOwned] = useState(false)
  const [bookPage, setBookPage] = useState(0)
  const [slot, setSlot] = useState<Slot>('head')
  const [trial, setTrial] = useState<BeastLook>()
  const [themes, setThemes] = useState(true)
  const [gallery, setGallery] = useState(false)
  const [running, setRunning] = useState(openRun)
  const [demoRun, setDemoRun] = useState({ best: 0, claimed: false })
  const [tasks, setTasks] = useState<'tasks' | 'wallet' | null>(null)
  function closeTasks() {
    setTasks(null)
    if (openTasks) window.history.replaceState(null, '', '/me/pet')
    if (userId) setAttempt((n) => n + 1)
  }
  const [confirm, setConfirm] = useState(false)
  const [demo, setDemo] = useState(false)
  const [batch, setBatch] = useState<Card[]>([])
  const [prize, setPrize] = useState<Card>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)

  useEffect(() => {
    if (!userId) return
    let latest = 0
    async function load() {
      if (lock.current) return
      const rev = ++latest
      try {
        const result = await api<BeastState>(path)
        if (result.userId !== userId) throw new Error('账号已切换')
        if (latest === rev && !lock.current)
          setState((prev) => (!prev || result.revision >= prev.revision ? result : prev))
      } catch {
        if (latest === rev) setError('小喷友加载失败，请重试')
      }
    }
    function visible() {
      if (!document.hidden) void load()
    }
    void load()
    document.addEventListener('visibilitychange', visible)
    return () => {
      latest++
      document.removeEventListener('visibilitychange', visible)
    }
  }, [userId, attempt])

  useEffect(() => {
    if (state) onLook?.(trial ?? state.look)
  }, [state, trial, onLook])

  if (!state)
    return error ? (
      <button
        className="s-btn"
        onClick={() => {
          setError('')
          setAttempt((n) => n + 1)
        }}
      >
        {error}
      </button>
    ) : (
      <p className="s-empty" role="status">
        正在加载小喷友…
      </p>
    )

  const account = state
  const pool = drawPool(account.owned)
  const price = drawPrice(account.owned)
  const look = trial ?? account.look
  const theme = themeName(look)
  const all = INVENTORY.filter((item) => item.slot === slot)
  const collected = all.filter((item) => account.owned.includes(item.id))
  const visible = onlyOwned ? collected : all
  const pages = Math.ceil(visible.length / 8)
  const page = Math.min(pages - 1, bookPage)
  const pageCards = visible.slice(page * 8, page * 8 + 8)
  const pageOf = (item: Card) =>
    Math.max(
      0,
      Math.floor(
        INVENTORY.filter((c) => c.slot === item.slot && (!onlyOwned || account.owned.includes(c.id))).findIndex(
          (c) => c.id === item.id,
        ) / 8,
      ),
    )
  const growth = petGrowth(account.influence)
  const stage = growth.current.nameZh

  async function submit(card?: Card, count: DrawCount = 1) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      let next: BeastState
      if (userId) {
        const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
          n.toString(16).padStart(8, '0'),
        ).join('')
        const body = {
          userId,
          revision: account.revision,
          ...(card ? { card: card.id } : { expectedPrice: drawPrice(account.owned, count), requestId: id, count }),
        }
        next = await api<BeastState>(path, { method: card ? 'PUT' : 'POST', body })
        if (next.userId !== userId) throw new Error('账号已切换')
      } else if (card) {
        next = { ...account, drawn: undefined, batch: undefined, look: wear(account.look, card) }
      } else {
        const ids = drawCards(account.owned, count, (total) => Math.floor(Math.random() * total))
        next = {
          ...account,
          available: account.available - drawPrice(account.owned, count),
          owned: [...account.owned, ...ids],
          drawn: ids[0],
          batch: ids,
        }
      }
      if (card) {
        setSlot(card.slot)
        setBookPage(pageOf(card))
      }
      setGallery(false)
      setState(next)
      const picked = next.batch?.map((id) => cardById(id)!) ?? []
      const sorted = picked.sort((a, b) => INVENTORY.indexOf(a) - INVENTORY.indexOf(b))
      setBatch(sorted)
      setPrize(sorted[0] ?? cardById(next.drawn))
      setTrial(undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试')
      setAttempt((n) => n + 1)
    } finally {
      setConfirm(false)
      setBusy(false)
      lock.current = false
    }
  }

  function choose(item: Card) {
    if (busy) return
    setGallery(false)
    if (account.owned.includes(item.id)) {
      const same = account.look[item.slot] === item.skin
      if (!same || !account.active) void submit(item)
      else setTrial(undefined)
    } else {
      const same = trial?.[item.slot] === item.skin
      setTrial(same ? undefined : wear(account.look, item))
    }
  }

  return (
    <div className={'sb-lab' + (gallery ? ' sb-showroom' : '')}>
      <div className="sb-status">
        {userId ? (
          <button type="button" aria-haspopup="dialog" onClick={() => setTasks('wallet')}>
            <Coins amount={account.available} />
            <PixelIcon name="arrow" />
          </button>
        ) : (
          <button
            aria-label="重置试玩进度"
            onClick={() => {
              setState(sample)
              setDemoRun({ best: 0, claimed: false })
              setBookPage(0)
              setOnlyOwned(false)
              setSlot('head')
              setGallery(false)
              setTrial(undefined)
              setError('')
            }}
            disabled={busy}
          >
            <Coins amount={account.available} />
            <PixelIcon name="refresh" />
          </button>
        )}
        <button type="button" aria-haspopup="dialog" onClick={() => setTasks('tasks')}>
          <PixelIcon name="task" />
          任务赚火花
        </button>
      </div>
      <div className={'sb-scene' + (gallery ? ' sb-collection' : '')}>
        {gallery ? (
          <div className={'sb-gallery' + (themes ? ' sb-themes' : '')} aria-label="搭配图鉴">
            {(themes ? themeLooks : EXHIBIT).map((example, i) => (
              <button
                key={i}
                type="button"
                aria-label={'试穿' + (themes ? THEMES[themeLooks[i].head] : partName(example, 'head')) + '搭配'}
                onClick={() => {
                  setOnlyOwned(false)
                  setBookPage(
                    Math.floor(
                      INVENTORY.filter((c) => c.slot === 'head').findIndex((c) => c.skin === example.head) / 8,
                    ),
                  )
                  setTrial(themes ? example : { ...example, scene: account.look.scene })
                  setSlot('head')
                  setGallery(false)
                }}
              >
                {themes && <Scenery skin={example.scene} />}
                <BeastArt look={example} />
                {themes && <b>{THEMES[themeLooks[i].head]}</b>}
              </button>
            ))}
          </div>
        ) : (
          <Habitat look={look} />
        )}
        <div className="sb-caption">
          {gallery ? (
            <div className="sb-views">
              <button type="button" aria-pressed={themes} onClick={() => setThemes(true)}>
                主题套装
              </button>
              <button type="button" aria-pressed={!themes} onClick={() => setThemes(false)}>
                自由混搭
              </button>
            </div>
          ) : (
            <span>
              {trial
                ? '试穿 · ' + (theme ? THEMES[theme] : partName(look, slot))
                : slot === 'back'
                  ? '已装备 · ' + partName(look, slot)
                  : stage + ' · ' + partName(look, 'head')}
            </span>
          )}
          <button type="button" aria-pressed={gallery} onClick={() => setGallery(!gallery)}>
            {gallery ? <PixelIcon name="close" /> : <PixelIcon name="grid" />}
            {gallery ? '返回' : '搭配图鉴'}
          </button>
        </div>
        {!gallery && (
          <>
            <span className="sb-counter">
              <PixelIcon name="bag" />
              {account.owned.length} / {CARDS.length}
            </span>
            {!account.active && !trial && (
              <button className="sb-reset" disabled={busy} onClick={() => void submit(cardById('head-polar')!)}>
                免费带上博客 <PixelIcon name="arrow" />
              </button>
            )}
            {trial && (
              <button className="sb-reset" onClick={() => setTrial(undefined)}>
                <PixelIcon name="close" />
                结束试穿
              </button>
            )}
          </>
        )}
      </div>
      <div className="sb-cta">
        <button
          type="button"
          className="sb-main sb-run"
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => setRunning(true)}
        >
          <PixelIcon name="game" /> 喷气跑酷
        </button>
        {!pool.total ? (
          <span className="sb-complete">
            <PixelIcon name="check" />
            卡册已集齐
          </span>
        ) : price > account.available ? (
          <button type="button" onClick={() => setTasks('tasks')} className="sb-main sb-short">
            差 {price - account.available} 火花 · 去赚取 <PixelIcon name="arrow" />
          </button>
        ) : (
          <button
            type="button"
            className="sb-main"
            disabled={busy}
            onClick={() => {
              setConfirm(true)
              if (!matchMedia('(prefers-reduced-motion: reduce)').matches) void import('./foil3d').catch(() => {})
            }}
          >
            <PixelIcon name="bag" />
            {pool.cards.length >= 10 ? '单抽 / 十连' : '打开神秘包'}
            <Coins amount={price} />
            {pool.cards.length >= 10 && '起'}
          </button>
        )}
      </div>
      <div className="sb-tabs" role="group" aria-label="浏览卡册">
        {SLOTS.map((key) => (
          <button
            type="button"
            key={key}
            disabled={busy}
            aria-pressed={slot === key}
            onClick={() => {
              setSlot(key)
              setBookPage(0)
              setGallery(false)
              setTrial(undefined)
              setError('')
            }}
          >
            <PixelIcon name={key} />
            {SLOT_NAME[key]}
          </button>
        ))}
      </div>
      <div className="sb-bookbar">
        <button
          type="button"
          aria-pressed={onlyOwned}
          onClick={() => {
            setOnlyOwned(!onlyOwned)
            setBookPage(0)
            setTrial(undefined)
            setGallery(false)
          }}
        >
          <span>{onlyOwned && <PixelIcon name="check" />}</span>已拥有 {collected.length}/{all.length}
        </button>
        <div>
          <span className="sb-order">稀有度 ↓</span>
          {pages > 1 && (
            <>
              <button type="button" disabled={!page} aria-label="上一页" onClick={() => setBookPage(page - 1)}>
                <PixelIcon name="arrow" />
              </button>
              <span aria-live="polite">
                {page + 1} / {pages}
              </span>
              <button
                type="button"
                disabled={page + 1 >= pages}
                aria-label="下一页"
                onClick={() => setBookPage(page + 1)}
              >
                <PixelIcon name="arrow" />
              </button>
            </>
          )}
        </div>
      </div>
      <CardShelf
        key={pageCards.map((item) => item.id).join()}
        paused={running || slot !== 'back' || !!tasks || openTasks || !!prize || confirm}
      >
        {pageCards.map((item) => {
          const owned = account.owned.includes(item.id)
          const wearing = account.look[slot] === item.skin
          const trying = trial?.[slot] === item.skin
          const display = trying ? look : wearing ? account.look : wear(STARTER, item)
          const name = item.name
          return (
            <button
              type="button"
              key={item.id}
              disabled={busy}
              onClick={() => choose(item)}
              className={'sb-card sb-' + item.tier + (wearing ? ' equipped' : '') + (trying ? ' trying' : '')}
              aria-pressed={trial ? trying : wearing}
              data-card={item.id}
              aria-label={name + ' · ' + item.tier + (wearing ? ' · 已装备' : owned ? ' · 点击装备' : ' · 试穿')}
            >
              <span>
                <Rank tier={item.tier} />
                {wearing ? <PixelIcon name="check" /> : !owned ? <PixelIcon name="lock" /> : null}
              </span>
              <div>
                <BeastArt part={slot} look={display} />
              </div>
              <strong>{name}</strong>
            </button>
          )
        })}
      </CardShelf>
      {error && !prize && (
        <p className="sb-error" role="alert">
          {error}
        </p>
      )}
      <p className="sb-tip">
        {slot === 'back'
          ? partName(look, 'back') + ' · ' + JETS[look.back].name + ' · 点击场景加速'
          : trial
            ? '试穿不影响抽取结果，每一款都是独立卡'
            : !userId
              ? '试玩余额，刷新重置 · 全池随机，不重复'
              : '头部、身体、喷射器、背景随机掉落 · 不重复'}
      </p>
      {running && (
        <JetRun
          userId={userId}
          look={look}
          demo={demoRun}
          onResult={(r) => {
            if (userId) {
              if (r.award) setAttempt((n) => n + 1)
            } else {
              setDemoRun({ best: r.best, claimed: r.claimed })
              if (r.award) setState((prev) => prev && { ...prev, available: prev.available + (r.award ?? 0) })
            }
          }}
          close={() => {
            setRunning(false)
            if (userId) setAttempt((n) => n + 1)
          }}
        />
      )}
      {(tasks || openTasks) && (
        <SparkPanel
          key={tasks}
          initial={tasks ?? 'tasks'}
          preview={!userId}
          welcome={welcome}
          look={look}
          price={pool.total ? price : null}
          close={closeTasks}
          play={() => {
            closeTasks()
            setRunning(true)
          }}
          draw={() => {
            closeTasks()
            setConfirm(true)
          }}
        />
      )}
      {confirm && (
        <ConfirmDraw
          state={account}
          busy={busy}
          close={() => setConfirm(false)}
          preview={
            userId
              ? undefined
              : () => {
                  setConfirm(false)
                  setBatch([])
                  setDemo(true)
                  setPrize(cardById('scene-eclipse'))
                }
          }
          draw={(count) => void submit(undefined, count)}
        />
      )}
      {prize && (
        <PackOpening
          card={prize}
          cards={batch}
          error={error}
          busy={busy}
          demo={demo}
          close={() => {
            setPrize(undefined)
            setDemo(false)
          }}
          equip={(choice) => {
            if (!demo) return void submit(choice)
            setOnlyOwned(false)
            setBookPage(0)
            setSlot(prize.slot)
            setTrial(wear(account.look, prize))
            setGallery(false)
            setPrize(undefined)
            setDemo(false)
          }}
        />
      )}
    </div>
  )
}
