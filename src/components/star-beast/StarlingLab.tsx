'use client'

import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Relic, TreasureVault } from './TreasureVault'
import { deposit, emptyVault } from '@/lib/treasures'
import { SparkReward } from './SparkReward'
import { showSparkReward } from './rewardEvent'
import { Redeem } from './Redeem'
import { Rank } from './Rank'
import { PixelIcon } from './PixelIcon'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useAuth } from '@/context/AuthContext'
import { api } from '@/api/http'
import { EmptyState } from '../EmptyState'
import { PageShell } from '../social/PageShell'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { DAILY, ACHIEVEMENTS, achievementTask } from '@/lib/starRewards'
import { RIDE_CHANCE, RIDES } from '@/lib/jetMounts'
import {
  reward,
  roundSparks,
  CHESTS,
  type TaskReward,
  type SparkEntry,
  weekOf,
  STAR_STAGES,
} from '@/lib/starRewards'
import {
  THEMES,
  wear,
  themeLooks,
  themeName,
  DRAW_PRICE,
  partName,
  type DrawCount,
  type BeastLook,
} from '@/lib/starBeast'
import {
  drawPrice,
  compareSets,
  SET_ODDS,
  setLook,
  makeSet,
  type JetSet,
  type BeastState,
} from '@/lib/jetSets'
import { sample, simulate, type LabState, type LabAction } from './previewSets'
import { CollectionBook } from './CollectionBook'
import { SparkPanel } from './SparkPanel'
import { BeastArt, Scenery } from './BeastArt'
import { Flight } from './Flight'
import { EXHIBIT } from './pixelArt'
import { PartRanks } from './PartRanks'
import { CareerBook } from './CareerBook'
import { CAREER_DROPS, careerPool } from '@/lib/careerDrops'
import { TRACKS, type RunStats } from '@/lib/jetRun'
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

const path = '/api/pet/beast'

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
      openAtlas={!play && params.get('tab') === 'atlas'}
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
        <EmptyState description="登录后可保存小喷友和套装藏品">
          <button
            className="s-btn s-btn--primary"
            onClick={() => {
              const params = new URLSearchParams(window.location.search)
              requestSignIn({ deferWelcome: params.has('play') || params.has('tab') })
            }}
          >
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
    <button
      className="sb-habitat"
      aria-label="和小喷友互动"
      type="button"
      onClick={() => setReaction((n) => n + 1)}
    >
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
      <Flight look={look} reaction={reaction} />
    </button>
  )
}

function GameSettings({
  userId,
  visible,
  demo,
  busy,
  error,
  change,
  close,
}: {
  userId: string
  visible: boolean
  demo: boolean
  busy: boolean
  error: string
  change: (on: boolean) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [audio, setAudio] = useState(() => {
    try {
      return localStorage.getItem('egohex.run.audio') !== 'off'
    } catch {
      return true
    }
  })
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      className="sb-rules sb-settings"
      aria-label="游戏设置"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        游戏设置
        <button type="button" aria-label="关闭" onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      <button
        type="button"
        role="switch"
        aria-checked={visible}
        disabled={busy}
        onClick={() => change(!visible)}
      >
        在我的博客展示小喷友
        <i />
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={audio}
        onClick={() => {
          try {
            localStorage.setItem('egohex.run.audio', audio ? 'off' : 'on')
          } catch {}
          setAudio(!audio)
        }}
      >
        跑酷音效
        <i />
      </button>
      {userId ? <Redeem userId={userId} /> : <small>登录后可兑换 CDK</small>}
      {demo && <small>试玩设置不会更改账号展示。</small>}
      {error && (
        <p className="sb-error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  )
}

function ConfirmDraw({
  state,
  busy,
  draw,
  preview,
  atlas,
  close,
}: {
  state: BeastState
  busy: boolean
  draw: (count: DrawCount) => void
  preview?: () => void
  atlas: () => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  const [count, setCount] = useState<DrawCount>(1)
  const price = drawPrice(state.firstDraw, count)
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
              disabled={busy}
              aria-pressed={count === n}
              onClick={() => setCount(n)}
            >
              <b>{n === 1 ? '单抽' : '十连'}</b>
              <Coins amount={drawPrice(state.firstDraw, n)} />
            </button>
          ))}
        </div>
        <p>
          头部、身体、喷射器按最高等级定级。每种组合全服仅一套，不含背景。以下为初始概率，售罄的等级按剩余权重重分。
        </p>
        <button className="cb-rule" type="button" disabled={busy} onClick={atlas}>
          职业限定部件 · 已入池 {CAREER_DROPS.length - careerPool(state.careers).size}/{CAREER_DROPS.length}
          <PixelIcon name="arrow" />
        </button>
        <div className="sb-odds">
          {SET_ODDS.map(({ tier, pct }) => (
            <span className={'sb-' + tier} key={tier}>
              <Rank tier={tier} />
              {pct}%
            </span>
          ))}
        </div>
        <p>
          {state.skins.length < RIDES.filter((r) => r.price).length
            ? '每抽另有 ' + RIDE_CHANCE + '% 概率获得未拥有的坐骑皮肤。'
            : '坐骑皮肤已集齐。'}
          首抽 1 火花，之后每抽 {DRAW_PRICE} 火花。
          {short
            ? '还差 ' + roundSparks(price - state.available) + ' 火花。'
            : '本次抽取后剩余 ' + roundSparks(state.available - price) + ' 火花，套装自动入藏。'}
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
  openRun = false,
  openGarage = false,
  openAtlas = false,
  openTasks = false,
  welcome = false,
}: {
  userId?: string
  openRun?: boolean
  openGarage?: boolean
  openAtlas?: boolean
  openTasks?: boolean
  welcome?: boolean
}) {
  const [state, setState] = useState<LabState | null>(userId ? null : sample)
  const [attempt, setAttempt] = useState(0)
  const [bookKey, setBookKey] = useState(0)
  const [trial, setTrial] = useState<BeastLook>()
  const [themes, setThemes] = useState(true)
  const [gallery, setGallery] = useState(false)
  const [garageOnEntry, setGarageOnEntry] = useState(openGarage)
  const [ranks, setRanks] = useState(false)
  const [showAtlas, setShowAtlas] = useState(false)
  const closeAtlas = () => {
    setShowAtlas(false)
    if (openAtlas) window.history.replaceState(null, '', location.pathname)
  }
  const [vaultOpen, setVaultOpen] = useState(false)
  const [demoVault, setDemoVault] = useState(emptyVault)
  const [running, setRunning] = useState(openRun)
  const [date] = useState(() => new Date(Date.now() + 28800000).toISOString().slice(0, 10))
  const [demoRun, setDemoRun] = useState<RunStats>({
    best: 0,
    claimed: false,
    dailyUnits: 0,
    dailyBonus: 0,
    runDate: date,
  })
  const [demoPending, setDemoPending] = useState<TaskReward[]>([])
  const [history, setHistory] = useState<SparkEntry[]>([])
  const [tasks, setTasks] = useState<'tasks' | 'wallet' | null>(null)
  function closeTasks() {
    setTasks(null)
    if (openTasks) window.history.replaceState(null, '', location.pathname)
    if (userId) setAttempt((n) => n + 1)
  }
  const [settings, setSettings] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [demo, setDemo] = useState(false)
  const [batch, setBatch] = useState<JetSet[]>([])
  const [prize, setPrize] = useState<JetSet>()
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
    window.addEventListener('egohex:tasks-updated', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      latest++
      window.removeEventListener('egohex:tasks-updated', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [userId, attempt])

  // Only signal newly received passive income, never a player's starting balance.
  const income = state?.mapIncome
  useEffect(() => {
    if (!userId || income == null || running) return
    try {
      const key = 'egohex.record-income.' + userId
      const prev = localStorage.getItem(key)
      if (prev !== null && income > Number(prev))
        showSparkReward(roundSparks(income - Number(prev)), '赛道纪录分成')
      localStorage.setItem(key, String(income))
    } catch {}
  }, [userId, income, running])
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
  const price = drawPrice(account.firstDraw)
  const look = trial ?? account.look
  const theme = themeName(look)

  const equipped = account.sets.find((item) => item.id === account.equipped)

  async function submit(command: LabAction): Promise<boolean> {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    setError('')
    const isDraw = 'count' in command
    try {
      let next: LabState
      if (userId) {
        const trade = 'action' in command
        const body = {
          userId,
          revision: account.revision,
          ...command,
          ...(isDraw
            ? {
                expectedPrice: drawPrice(account.firstDraw, command.count),
                requestId: Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
                  n.toString(16).padStart(8, '0'),
                ).join(''),
              }
            : {}),
        }
        next = await api<BeastState>(trade ? '/api/pet/market' : path, {
          method: isDraw || trade ? 'POST' : 'PUT',
          body,
        })
        if (next.userId !== userId) throw Error('账号已切换')
      } else {
        next = simulate(account, command)
        const amount = roundSparks(next.available - account.available)
        next.available = roundSparks(next.available)
        if (amount)
          setHistory((prev) => [
            {
              title: isDraw
                ? '开包'
                : 'ride' in command
                  ? '坐骑皮肤'
                  : 'scene' in command
                    ? '背景'
                    : '交易市场',
              amount,
              at: new Date().toISOString(),
            },
            ...prev,
          ])
      }
      setGallery(false)
      setTrial(undefined)
      setState(next)
      const sorted = [...(next.batch ?? [])].sort(compareSets)
      setBatch(sorted)
      setPrize(sorted[0])
      if (isDraw) setBookKey((n) => n + 1)
      return true
    } catch (err) {
      setAttempt((n) => n + 1)
      if (!isDraw && !prize) throw err
      setError(err instanceof Error ? err.message : '操作失败，请重试')
      return false
    } finally {
      setConfirm(false)
      setBusy(false)
      lock.current = false
    }
  }
  function setDisplay(showOnBlog: boolean) {
    void submit({ showOnBlog }).catch((err) => setError(err instanceof Error ? err.message : '请重试'))
  }

  return (
    <div className={'sb-lab' + (gallery ? ' sb-showroom' : '')}>
      <SparkReward />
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
              setDemoPending([])
              setDemoVault(emptyVault())
              setHistory([])
              setDemoRun({ best: 0, claimed: false, dailyUnits: 0, dailyBonus: 0, runDate: date })
              setBookKey((n) => n + 1)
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
        <button type="button" className="cb-start" aria-haspopup="dialog" onClick={() => setShowAtlas(true)}>
          <PixelIcon name="grid" />
          职业图鉴
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setTasks('tasks')}>
          <PixelIcon name="task" />
          任务中心{(userId ? account.unclaimed : demoPending.length) ? <i className="sp-dot" /> : null}
        </button>
        <button
          type="button"
          className="sb-settings-btn"
          aria-haspopup="dialog"
          title="游戏设置"
          aria-label="游戏设置"
          onClick={() => setSettings(true)}
        >
          <PixelIcon name="settings" />
        </button>
      </div>
      {settings && (
        <GameSettings
          userId={userId}
          visible={account.active}
          demo={!userId}
          busy={busy}
          error={error}
          change={setDisplay}
          close={() => setSettings(false)}
        />
      )}
      <div className={'sb-scene' + (gallery ? ' sb-collection' : '')}>
        {gallery ? (
          <div className={'sb-gallery' + (themes ? ' sb-themes' : '')} aria-label="搭配图鉴">
            {(themes ? themeLooks : EXHIBIT).map((example, i) => (
              <button
                key={i}
                type="button"
                aria-label={
                  '试穿' + (themes ? THEMES[themeLooks[i].head] : partName(example, 'head')) + '搭配'
                }
                onClick={() => {
                  setTrial(themes ? example : { ...example, scene: account.look.scene })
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
                组合示例
              </button>
            </div>
          ) : (
            <span>
              {trial ? (
                theme ? (
                  '试穿 · ' + THEMES[theme]
                ) : (
                  '试穿中'
                )
              ) : equipped ? (
                <>
                  <Rank tier={equipped.tier} /> #{equipped.id}
                </>
              ) : (
                '小喷友'
              )}
            </span>
          )}
          <div className="sb-catalog">
            {!gallery && (
              <button type="button" aria-haspopup="dialog" onClick={() => setRanks(true)}>
                <PixelIcon name="head" />
                部位排行
              </button>
            )}
            <button type="button" aria-pressed={gallery} onClick={() => setGallery(!gallery)}>
              {gallery ? <PixelIcon name="close" /> : <PixelIcon name="grid" />}
              {gallery ? '返回' : '搭配图鉴'}
            </button>
          </div>
        </div>
        {!gallery && (
          <>
            <span className="sb-counter">
              <PixelIcon name="bag" />
              {account.sets.length} 套
            </span>
            {!account.active && !trial && (
              <button className="sb-reset" disabled={busy} onClick={() => setDisplay(true)}>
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
        {price > account.available ? (
          <button type="button" onClick={() => setTasks('tasks')} className="sb-main sb-short">
            差 {roundSparks(price - account.available)} 火花 · 去赚取 <PixelIcon name="arrow" />
          </button>
        ) : (
          <button
            type="button"
            className="sb-main"
            disabled={busy}
            onClick={() => {
              setConfirm(true)
              if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
                void import('./foil3d').catch(() => {})
            }}
          >
            <PixelIcon name="bag" />
            单抽 / 十连
            <Coins amount={price} />起
          </button>
        )}
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        className="tv-enter"
        disabled={busy}
        onClick={() => setVaultOpen(true)}
      >
        <b>
          <Relic id="crown" />
          宝物展示柜
        </b>
        <small>
          撤离带回 · 展示生息 <PixelIcon name="arrow" />
        </small>
      </button>
      {vaultOpen && (
        <TreasureVault
          userId={userId}
          preview={demoVault}
          influence={account.influence}
          close={() => setVaultOpen(false)}
          play={() => {
            setVaultOpen(false)
            setRunning(true)
          }}
          update={(vault, entry) => {
            if (userId) {
              if (entry) setAttempt((n) => n + 1)
              return
            }
            setDemoVault(vault)
            if (entry) {
              setHistory((prev) => [entry, ...prev])
              setState((prev) => prev && { ...prev, available: roundSparks(prev.available + entry.amount) })
            }
          }}
        />
      )}
      {error && !prize && (
        <p role="alert" className="sb-error">
          {error}
        </p>
      )}
      <CollectionBook
        key={bookKey}
        state={account}
        busy={busy}
        submit={submit}
        refresh={() => setAttempt((n) => n + 1)}
        openGarage={() => {
          setGarageOnEntry(true)
          setRunning(true)
        }}
        openDraw={() => (price > account.available ? setTasks('tasks') : setConfirm(true))}
      />
      {running && (
        <JetRun
          openVault={() => {
            setRunning(false)
            setGarageOnEntry(false)
            setVaultOpen(true)
          }}
          tasks={() => {
            setRunning(false)
            setGarageOnEntry(false)
            setTasks('tasks')
          }}
          openGarage={garageOnEntry}
          userId={userId}
          look={look}
          demo={demoRun}
          account={account}
          busy={busy}
          equipRide={(ride, expectedPrice) => submit({ ride, expectedPrice })}
          onResult={(r) => {
            showSparkReward(
              r.award ?? r.sparks,
              (userId ? '' : '试玩 · ') + (r.award != null ? '跑酷开奖' : '跑酷结算'),
            )
            if (userId) {
              setAttempt((n) => n + 1)
            } else {
              if (r.cargo?.extracted && r.award == null) {
                const items = r.cargo.items
                setDemoVault((v) => deposit(v, items))
              }
              setDemoRun({
                records: TRACKS.map((_, i) => {
                  const best = demoRun.records?.[i]
                  return i === r.track && r.meters > (best?.meters ?? 0)
                    ? { name: '我', mine: true, meters: r.meters }
                    : (best ?? null)
                }),
                best: r.best,
                claimed: false,
                dailyUnits: r.dailyUnits,
                dailyBonus: r.dailyBonus,
                runDate: r.runDate,
              })
              const earned = ACHIEVEMENTS.filter(
                (a) => a.metric === 'best' && demoRun.best < a.goal && r.best >= a.goal,
              ).map(achievementTask)
              if (earned.length) setDemoPending((prev) => [...prev, ...earned])
              if (r.dailyFlight && r.award == null)
                setDemoPending((prev) => [
                  ...prev,
                  reward('flight', r.dailyFlight!, date),
                  reward('chest', CHESTS[0], date, '1'),
                ])
              const amount = r.award ?? r.sparks
              if (amount)
                setHistory((prev) => [
                  {
                    title: r.award
                      ? '跑酷抽奖'
                      : '无尽跑酷 · ' + r.meters + ' 米' + (r.bonus ? ' · 含里程奖 ' + r.bonus : ''),
                    amount,
                    at: new Date().toISOString(),
                  },
                  ...prev,
                ])
              setState(
                (prev) =>
                  prev && {
                    ...prev,
                    available: roundSparks(prev.available + (r.award ?? r.sparks)),
                  },
              )
            }
          }}
          close={() => {
            setRunning(false)
            setGarageOnEntry(false)
            if (userId) setAttempt((n) => n + 1)
          }}
        />
      )}
      {ranks && (
        <PartRanks
          account={account}
          close={() => setRanks(false)}
          tryOn={(card) => {
            setTrial(wear(look, card))
            setRanks(false)
          }}
          atlas={() => {
            setRanks(false)
            setShowAtlas(true)
          }}
        />
      )}
      {(showAtlas || openAtlas) && (
        <CareerBook
          lit={account.careers}
          close={closeAtlas}
          draw={() => {
            closeAtlas()
            if (price > account.available) setTasks('tasks')
            else setConfirm(true)
          }}
          unlockDemo={
            userId
              ? undefined
              : (id) => {
                  if (account.careers.includes(id)) return
                  const stage = STAR_STAGES.find((s) => s.count === account.careers.length + 1)
                  const items = [
                    reward('career', 1, '', id),
                    ...(stage ? [reward('stage', stage.reward, '', String(stage.count))] : []),
                  ]
                  setDemoPending((prev) => [...prev, ...items])
                  setState((prev) => prev && { ...prev, careers: [...prev.careers, id] })
                  window.dispatchEvent(new CustomEvent('egohex:demo-tasks', { detail: items }))
                }
          }
        />
      )}
      {(tasks || openTasks) && (
        <SparkPanel
          key={tasks}
          atlas={() => {
            closeTasks()
            setShowAtlas(true)
          }}
          initial={tasks ?? 'tasks'}
          userId={userId}
          welcome={welcome}
          sample={{
            available: account.available,
            entries: history,
            items: [],
            spent: 0,
            topicInfluence: 0,
            dividend: 0,
            progress: {
              pending: demoPending,
              chests: demoRun.best >= 100 ? [1] : [],
              chestTotal: 0,
              week: weekOf(date),
              date,
              industries: account.careers.length,
              milestones: 0,
              daily: 0,
              grants: demoRun.best >= 100 ? { flight: DAILY.flight } : {},
              intro: {},
              weekly: { amount: 1, earned: false, total: 0 },
              achievements: { best: demoRun.best, posts: 0, comments: 0, invites: 0 },
              runTotal: 0,
              runToday: null,
              today: null,
              comments: 0,
            },
          }}
          update={(data) =>
            setState(
              (prev) =>
                prev && { ...prev, available: data.available, unclaimed: data.progress?.pending.length },
            )
          }
          claimDemo={(item) => {
            if (!demoPending.some((r) => r.key === item.key)) return
            setDemoPending((prev) => prev.filter((r) => r.key !== item.key))
            setHistory((prev) => [
              { title: item.title, amount: item.amount, at: new Date().toISOString() },
              ...prev,
            ])
            setState((prev) => prev && { ...prev, available: roundSparks(prev.available + item.amount) })
          }}
          price={price}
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
          atlas={() => {
            setConfirm(false)
            setShowAtlas(true)
          }}
          close={() => setConfirm(false)}
          preview={
            userId
              ? undefined
              : () => {
                  setConfirm(false)
                  setBatch([])
                  setDemo(true)
                  setPrize(makeSet('DEMO', { head: 'eclipse', body: 'eclipse', back: 'eclipse' }, ''))
                }
          }
          draw={(count) => void submit({ count })}
        />
      )}
      {prize && (
        <PackOpening
          key={prize.id}
          price={price}
          available={account.available}
          again={() => void submit({ count: 1 })}
          card={prize}
          cards={batch}
          bonus={demo ? undefined : account.bonus}
          error={error}
          busy={busy}
          demo={demo}
          close={() => {
            setPrize(undefined)
            setDemo(false)
          }}
          equip={(choice) => {
            if (!demo) return void submit({ setId: choice.id })
            setTrial(setLook(prize, account.look.scene))
            setGallery(false)
            setPrize(undefined)
            setDemo(false)
          }}
        />
      )}
    </div>
  )
}
