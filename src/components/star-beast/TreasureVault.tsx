'use client'
import { useEffect, useState, useLayoutEffect, useRef } from 'react'
import { api } from '@/api/http'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import {
  SHELF_SIZE,
  YIELD_CAP,
  TREASURE_IDS,
  TREASURE_TIERS,
  treasure,
  vaultYield,
  updateVault,
  type TreasureId,
  type Vault,
  type VaultAction,
  type VaultView,
} from '@/lib/treasures'
import { DAY_MS, INTEREST_CAP, type Interest, type SparkEntry } from '@/lib/starRewards'
import { PixelIcon } from './PixelIcon'
import { relicPaths } from './treasureArt'
import { showSparkReward } from './rewardEvent'
import './TreasureVault.css'

export function Relic({ id }: { id: TreasureId }) {
  const item = treasure(id)
  return (
    <svg
      viewBox="0 0 18 18"
      role="img"
      aria-label={item.tier + '色 · ' + item.name}
      style={{ color: item.color }}
      className="tv-icon"
      shapeRendering="crispEdges"
    >
      {Array.from(relicPaths(id), ([color, d]) => (
        <path key={color} fill={color} d={d} />
      ))}
    </svg>
  )
}

type Props = {
  userId: string
  influence?: number
  preview: Vault
  close: () => void
  play: () => void
  update: (vault: Vault, entry?: SparkEntry) => void
}
const endpoint = '/api/pet/treasures'
type Response = VaultView & { userId: string; entry?: SparkEntry; interest?: Interest }
export function TreasureVault({ userId, preview, influence = 0, close, play, update }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const [view, setView] = useState<VaultView>()
  const [star, setStar] = useState<Interest & { at: number }>()
  const [clock, setClock] = useState(0)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<TreasureId>()
  const [selling, setSelling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    const timer = window.setInterval(() => setClock(Date.now()), 1000)
    return () => {
      el.close()
      window.clearInterval(timer)
    }
  }, [])
  const accept = (data: Response) => {
    if (data.interest) setStar({ ...data.interest, at: data.now })
    const now = Date.now()
    setOffset(data.now - now)
    setClock(now)
    setView(data)
  }
  useEffect(() => {
    if (!userId) return
    let live = true
    api<Response>(endpoint)
      .then((data) => {
        if (!live || lock.current) return
        if (data.userId !== userId) throw Error('账号已切换')
        accept(data)
        setError('')
      })
      .catch(() => {
        if (live) setError('展示柜同步失败')
      })
    return () => {
      live = false
    }
  }, [userId, revision])

  const vault = userId ? view?.vault : preview
  const owned = TREASURE_IDS.filter((id) => vault?.stock[id]).sort(
    (a, b) => treasure(b).price - treasure(a).price,
  )
  const id = selected && vault?.stock[selected] ? selected : owned[0]
  const item = id && treasure(id)
  const showing = id && vault?.shelf.includes(id)
  const copies = id ? (vault?.stock[id] ?? 0) : 0
  const yieldNow = vault ? vaultYield(vault, clock + offset) : { daily: 0, units: 0 }
  const value = star
    ? Math.min(
        INTEREST_CAP,
        Math.floor(10000 * (star.amount + (Math.max(0, clock + offset - star.at) * star.perDay) / DAY_MS)) /
          10000,
      )
    : 0
  async function collectInterest() {
    if (!userId || !vault || !star || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      const entry = await api<SparkEntry>('/api/pet/tasks', {
        body: { userId, action: 'interest', version: star.version },
      })
      setStar(undefined)
      update(vault, entry)
      showSparkReward(entry.amount, entry.title)
      setRevision((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : '利息领取失败')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  function select(next: TreasureId) {
    setSelected(next)
    setSelling(false)
  }
  async function submit(cmd: VaultAction) {
    if (!vault || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      let next: Vault, entry: SparkEntry | undefined
      if (userId) {
        const data = await api<Response>(endpoint, { body: { ...cmd, userId, version: vault.version } })
        if (data.userId !== userId) throw Error('账号已切换')
        accept(data)
        next = data.vault
        entry = data.entry
      } else {
        const now = Date.now()
        const r = updateVault(vault, cmd, now)
        if (!r.vault) throw Error(r.error)
        next = r.vault
        setClock(now)
        if (r.units) entry = { at: new Date(now).toISOString(), amount: r.units / 10000, title: r.title }
      }
      update(next, entry)
      if (entry) showSparkReward(entry.amount, (userId ? '' : '试玩 · ') + entry.title)
    } catch (e) {
      setError(e instanceof Error ? e.message : '请刷新后重试')
    } finally {
      lock.current = false
      setBusy(false)
      setSelling(false)
    }
  }
  return (
    <dialog
      className="tv"
      ref={dialog}
      aria-label="宝物展示柜"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <h2>宝物展示柜</h2>
        <small>
          {owned.length} / {TREASURE_IDS.length} 种
        </small>
        <button aria-label="关闭展示柜" disabled={busy} onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      {error && (
        <button
          className="tv-error"
          role="alert"
          onClick={() => {
            setError('')
            setRevision((n) => n + 1)
          }}
        >
          {error} · 点此刷新
        </button>
      )}
      {!vault ? (
        !error && <p>正在打开展示柜…</p>
      ) : (
        <>
          <section className="tv-orbit" aria-label="影响力专属展位">
            <svg viewBox="0 0 60 56" aria-hidden shapeRendering="crispEdges">
              <path fill="#110e2f" d="M6 47h6v-4h36v4h6v6H6z" />
              <path fill="#7366cc" d="M9 47h42v3H9z" />
              <path fill="#68f9ff" d="M15 44h30v3H15zM25 50h10v2H25z" />
              <g className="tv-nova">
                <path fill="#8456eb" d="M19 7h22v4h5v5h4v15h-4v5h-5v4H19v-4h-5v-5h-4V16h4v-5h5z" />
                <path fill="#321e6c" d="M20 10h20v4h5v5h2v10h-3v5h-6v3H22v-3h-6v-5h-3V19h3v-5h4z" />
                <path fill="#ffa347" d="M28 8h4v7h4v4h8v6h-8v5h-4v7h-4v-7h-4v-5h-8v-6h8v-4h4z" />
                <path fill="#fff685" d="M29 9h2v8h4v4h8v2h-8v4h-4v7h-2v-7h-4v-4h-8v-2h8v-4h4z" />
                <path
                  fill="white"
                  d="M28 17h4v3h4v4h-4v3h-4v-3h-4v-4h4zM9 5h2v3h3v2h-3v3H9v-3H6V8h3zM49 34h3v3h-3z"
                />
                <path
                  fill="#75fff4"
                  d="M4 32h3v3h12v-2h9v-2h7v-3h7v-3h6v-3h5v-4h-3v-3h6v8h-4v3h-6v3h-6v3h-7v3h-9v2h-8v2H4z"
                />
              </g>
            </svg>
            <div>
              <b>
                影响力 <strong>{star?.influence ?? influence}</strong>
              </b>
              <small>专属展位 · 不占格</small>
              <small>
                {star ? '每日 +' + star.perDay + ' · 上限 ' + INTEREST_CAP : '影响力持续产生火花'}
              </small>
            </div>
            <button disabled={busy || !value || !userId} onClick={collectInterest}>
              <b>{userId ? value.toFixed(4) + ' 火花' : '试玩展示'}</b>
              {userId && <small>{value ? '领取利息' : '积攒中'}</small>}
            </button>
          </section>
          <section className="tv-case" aria-label="展示中的宝物">
            {Array.from({ length: SHELF_SIZE }, (_, i) => {
              const key = vault.shelf[i]
              return key ? (
                <button key={key} aria-pressed={id === key} onClick={() => select(key)} disabled={busy}>
                  <Relic id={key} />
                  <b style={{ color: treasure(key).color }}>{treasure(key).name}</b>
                </button>
              ) : (
                <div key={i}>
                  <span>+</span>
                  <small>空展位</small>
                </div>
              )
            })}
          </section>
          <div className="tv-profit">
            <div>
              <strong>
                <PixelIcon name="star" /> {(yieldNow.units / 10000).toFixed(4)}
              </strong>
              <small>
                每日 +{yieldNow.daily / 10000} · 攒满 {YIELD_CAP / 10000} 火花暂停
              </small>
            </div>
            <button
              className="sb-main"
              disabled={!yieldNow.units || busy}
              onClick={() => submit({ action: 'claim' })}
            >
              领取利息
            </button>
          </div>
          <div className="tv-bag-head">
            <b>带回的宝物</b>
            <small className="tv-rarity">
              水花等级
              {Object.entries(TREASURE_TIERS).map(([tier, value]) => (
                <b key={tier} style={{ color: value.color }}>
                  {tier}
                </b>
              ))}
            </small>
          </div>
          <div className="tv-grid">
            {[...owned, ...TREASURE_IDS.filter((key) => !vault.stock[key])].map((key) => {
              const value = treasure(key)
              const count = vault.stock[key] ?? 0
              return (
                <button
                  key={key}
                  disabled={!count || busy}
                  aria-label={value.tier + '色 · ' + value.name + ' · ' + count + ' 件'}
                  aria-pressed={id === key}
                  data-empty={!count}
                  onClick={() => select(key)}
                >
                  <Relic id={key} />
                  {count ? (
                    <>
                      <small style={{ color: value.color }}>{value.tier}</small>
                      <b>×{count}</b>
                    </>
                  ) : (
                    <PixelIcon name="lock" />
                  )}
                </button>
              )
            })}
          </div>
          {id && item ? (
            <section className="tv-detail">
              <div>
                <strong style={{ color: item.color }}>
                  {item.tier}色 · {item.name}
                </strong>
                <small>每日 +{item.daily / 10000} 火花 · 同款限展 1 件</small>
              </div>
              {selling ? (
                <div className="tv-actions">
                  <button disabled={busy} onClick={() => setSelling(false)}>
                    取消
                  </button>
                  <button className="sb-main" disabled={busy} onClick={() => submit({ action: 'sell', id })}>
                    确认出售 1 件 · +{item.price / 10000}
                  </button>
                </div>
              ) : (
                <div className="tv-actions">
                  <button
                    disabled={busy || (!showing && vault.shelf.length >= SHELF_SIZE)}
                    onClick={() => submit({ action: showing ? 'remove' : 'display', id })}
                  >
                    {showing ? '取下' : vault.shelf.length === SHELF_SIZE ? '展位已满' : '放入展示柜'}
                  </button>
                  <button
                    className="sb-main"
                    disabled={busy || (showing && copies === 1)}
                    onClick={() => setSelling(true)}
                  >
                    {showing && copies === 1 ? '取下后可卖' : '出售 · +' + item.price / 10000 + ' 火花'}
                  </button>
                </div>
              )}
            </section>
          ) : (
            <div className="tv-empty">
              <b>在无尽跑酷中带回第一件宝物</b>
              <p>
                碰到宝物即可拾取，飞到守卫同一高度会自动开火。绿色撤离口开启时选择撤离，才能带回背包里的宝物。
              </p>
              <button className="sb-main" onClick={play}>
                去跑酷 <PixelIcon name="arrow" />
              </button>
            </div>
          )}
          {!userId && <small className="tv-demo">试玩进度仅在当前页面保留</small>}
        </>
      )}
    </dialog>
  )
}
