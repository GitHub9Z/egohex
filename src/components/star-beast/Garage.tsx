'use client'
import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react'
import { SKILLS } from '@/lib/jetSkills'
import { roundSparks } from '@/lib/starRewards'
import { RIDES, RIDE_CHANCE, handling, type Ride, type RideId, FAMILIES, type Chassis } from '@/lib/jetMounts'
import type { BeastState } from '@/lib/jetSets'
import { mountFrame, dragonWidth, MH } from './mountArt'
import { PixelIcon } from './PixelIcon'

function RideArt({ ride, animate = false }: { ride: Ride; animate?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = canvas.current!.getContext('2d')!
    const paint = () => {
      c.clearRect(0, 0, c.canvas.width, MH)
      c.drawImage(mountFrame(ride, animate ? performance.now() * 0.052 : 5), 0, 0)
    }
    paint()
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      let frame = 0
      const loop = () => {
        paint()
        frame = requestAnimationFrame(loop)
      }
      frame = requestAnimationFrame(loop)
      return () => cancelAnimationFrame(frame)
    }
  }, [ride, animate])
  return <canvas width={dragonWidth(ride)} height={MH} ref={canvas} aria-hidden="true" />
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
  const [id, setId] = useState<RideId>(initialRide ?? account.ride)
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
  async function buy() {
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
      aria-label="龙骑商店"
    >
      <header>
        <strong>龙骑商店</strong>
        <small>
          已收集 {RIDES.filter(owned).length} / {RIDES.length}
        </small>
        <span />
        <b>{account.available} 火花</b>
        <button type="button" aria-label="返回赛道" disabled={busy} onClick={() => close()}>
          <PixelIcon name="close" />
        </button>
      </header>
      <nav aria-label="龙种图鉴">
        {(Object.keys(FAMILIES) as Chassis[]).map((model) => {
          const ride = RIDES.find((r) => r.model === model)!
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
          <p>
            {error || (
              <>
                {handling[chosen.model].hint} · {SKILLS[chosen.model].name}（{SKILLS[chosen.model].hint}）
              </>
            )}
          </p>
          <div className="jr-actions">
            <button type="button" className="jr-try" disabled={busy} onClick={() => tryRide(chosen)}>
              试飞
            </button>
            <button
              className="sb-main"
              type="button"
              disabled={busy || cost > account.available}
              onClick={() => {
                if (!cost) close()
                else if (!confirm) setConfirm(true)
                else void buy()
              }}
            >
              {busy
                ? '保存中…'
                : !cost
                  ? '已拥有 · 返回'
                  : cost > account.available
                    ? '还差 ' + roundSparks(cost - account.available) + ' 火花'
                    : (confirm ? '确认支付 ' : '购买 · ') + cost + ' 火花'}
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
              <em>{['基础', '稀有', '典藏', '稀有', '史诗', '典藏'][index]}</em>
              <RideArt ride={r} />
              <span>{r.name}</span>
              <small>{owned(r) ? '已拥有' : r.price + ' 火花'}</small>
            </button>
          ))}
        </div>
      </div>
      <p>问号骰子随机召唤龙，自动穿戴已收集皮肤 · 抽卡有 {RIDE_CHANCE}% 概率掉落新皮肤</p>
    </section>
  )
}
