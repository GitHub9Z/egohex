'use client'
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { RIDES, RIDE_CHANCE, handling, type Ride, type RideId, FAMILIES, type Chassis } from '@/lib/jetMounts'
import type { BeastState } from '@/lib/jetSets'
import { mountFrame, MW, MH } from './mountArt'
import { PixelIcon } from './PixelIcon'

function RideArt({ ride, animate = false }: { ride: Ride; animate?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = canvas.current!.getContext('2d')!
    const paint = () => {
      c.clearRect(0, 0, MW, MH)
      c.drawImage(mountFrame(ride, animate ? performance.now() * 0.06 : 0), 0, 0)
    }
    paint()
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = window.setInterval(paint, 50)
      return () => window.clearInterval(timer)
    }
  }, [ride, animate])
  return <canvas width={MW} height={MH} ref={canvas} aria-hidden="true" />
}

export type GarageProps = {
  account: BeastState
  busy: boolean
  equipRide: (ride: RideId, expectedPrice: number) => Promise<boolean>
}
export function Garage({
  account,
  busy,
  equipRide,
  close,
  tryRide,
  initialRide,
}: { initialRide?: RideId; close: (changed?: boolean) => void; tryRide: (r: Ride) => void } & GarageProps) {
  const [id, setId] = useState<RideId>(initialRide ?? (account.ride === 'pulse' ? 'atlas' : account.ride))
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const chosen = RIDES.find((r) => r.id === id)!
  const cost = account.skins.includes(id) ? 0 : chosen.price
  const owned = (r: Ride) => !r.price || account.skins.includes(r.id)
  function choose(id: RideId) {
    setId(id)
    setError('')
    setConfirm(false)
  }
  async function equip() {
    setConfirm(false)
    try {
      if (await equipRide(id, cost)) close(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : '请重试')
    }
  }
  return (
    <section
      className="jr-garage"
      style={{ '--glow': chosen.paint[3], '--core': chosen.paint[1] } as CSSProperties}
      aria-label="坐骑车库"
    >
      <header>
        <strong>坐骑车库</strong>
        <small>
          已收集 {RIDES.filter(owned).length} / {RIDES.length}
        </small>
        <span />
        <b>{account.available} 火花</b>
        <button type="button" aria-label="返回赛道" disabled={busy} onClick={() => close()}>
          <PixelIcon name="close" />
        </button>
      </header>
      <nav aria-label="坐骑类型">
        {(Object.keys(FAMILIES) as Chassis[]).map((model) => {
          const ride =
            RIDES.find((r) => r.model === model && r.id === account.ride) ?? RIDES.find((r) => r.model === model)!
          return (
            <button
              key={model}
              type="button"
              aria-pressed={chosen.model === model}
              disabled={busy}
              onClick={() => choose(ride.id)}
            >
              <RideArt ride={ride} />
              {FAMILIES[model]}
              {account.ride === ride.id && <i />}
            </button>
          )
        })}
      </nav>
      <div className="jr-shop">
        <div className="jr-show">
          <div className="jr-stage" key={id}>
            <i />
            <RideArt ride={chosen} animate />
            <b />
          </div>
          <strong>{chosen.name}</strong>
          {!owned(chosen) && (
            <div className="jr-unlock">
              <span>
                累计 {account.collectedCoins} / {chosen.goal} 金币免费解锁
              </span>
              <i style={{ width: (100 * account.collectedCoins) / chosen.goal + '%' }} />
            </div>
          )}
          <p>{error || handling[chosen.model].hint}</p>
          <div className="jr-actions">
            <button type="button" className="jr-try" disabled={busy} onClick={() => tryRide(chosen)}>
              试驾
            </button>
            <button
              className="sb-main"
              type="button"
              disabled={busy || cost > account.available}
              onClick={() => {
                if (id === account.ride) close()
                else if (cost && !confirm) setConfirm(true)
                else void equip()
              }}
            >
              {busy
                ? '保存中…'
                : id === account.ride
                  ? '已装备 · 返回'
                  : !cost
                    ? '装备坐骑'
                    : cost > account.available
                      ? '还差 ' + (cost - account.available) + ' 火花'
                      : (confirm ? '确认支付 ' : '提前解锁 · ') + cost + ' 火花'}
            </button>
          </div>
        </div>
        <div className="jr-rides">
          {RIDES.filter((r) => r.model === chosen.model).map((r, index) => (
            <button
              key={r.id}
              style={{ '--paint': r.paint[1], '--shine': r.paint[3] } as CSSProperties}
              type="button"
              aria-pressed={id === r.id}
              disabled={busy}
              onClick={() => choose(r.id)}
            >
              <em>{['基础', '稀有', '典藏'][index]}</em>
              <RideArt ride={r} />
              <span>{r.name}</span>
              <small>{account.ride === r.id ? '使用中' : owned(r) ? '已拥有' : r.price + ' 火花'}</small>
            </button>
          ))}
        </div>
      </div>
      <p>
        累计收集 {account.collectedCoins} 金币 · 自动解锁不扣除 · 抽卡另有 {RIDE_CHANCE}% 概率掉落新皮肤
      </p>
    </section>
  )
}
