'use client'

import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { fetchMyStars, type MyStars } from '@/api/industry'
import { StarTasks } from '../career/StarTasks'
import { PixelIcon } from './PixelIcon'
import { BeastArt } from './BeastArt'
import type { BeastLook } from '@/lib/starBeast'
import { totalGrants } from '@/lib/starRewards'

type Props = {
  initial: 'tasks' | 'wallet'
  preview: boolean
  welcome: boolean
  price: number | null
  look: BeastLook
  close: () => void
  atlas:()=>void
  play: () => void
  draw: () => void
}

export function SparkPanel({ initial, preview, welcome, price, look, close, play, draw,atlas }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState(initial)
  const [data, setData] = useState<MyStars>()
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (preview) return
    let active = true
    void fetchMyStars()
      .then((next) => {
        if (active) {
          setFailed(false)
          setData(next)
        }
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    const refresh = () => {
      if (!document.hidden) setReloadKey((k) => k + 1)
    }
    document.addEventListener('visibilitychange', refresh)
    const offset = 8 * 3600000
    const timer = window.setTimeout(refresh, 86400000 - ((Date.now() + offset) % 86400000) + 1000)
    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reloadKey, preview])
  const canDraw = price != null && data && data.available >= price
  return (
    <dialog ref={ref} className="sb-task-preview" aria-label="任务赚火花" onCancel={close}>
      <header>
        <strong>
          <PixelIcon name="star" />
          {preview ? '任务试玩' : data ? data.available + ' 火花' : '我的火花'}
        </strong>
        <button type="button" aria-label="关闭" onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      {!preview && (
        <nav aria-label="火花">
          <button type="button" aria-pressed={tab === 'tasks'} onClick={() => setTab('tasks')}>
            赚火花
          </button>
          <button type="button" aria-pressed={tab === 'wallet'} onClick={() => setTab('wallet')}>
            收支与首发
          </button>
        </nav>
      )}
      <div key={tab} className="spark-scroll">
        {failed ? (
          <button type="button" className="sb-main" onClick={() => setReloadKey((k) => k + 1)}>
            加载失败，点此重试
          </button>
        ) : !data && !preview ? (
          <p role="status">正在同步火花…</p>
        ) : tab === 'wallet' && data ? (
          <Ledger data={data} />
        ) : (
          <>
            {welcome && (
              <div className="spark-welcome">
                <BeastArt look={look} />
                <div>
                  <b>我是小喷友！</b>
                  <p>
                    {data?.progress?.intro.profile
                      ? '资料奖励已到账。试试首抽，给我换套新装备吧。'
                      : '完善资料就能首抽。也可以先去跑酷，飞满 100 米得 4 火花。'}
                  </p>
                </div>
              </div>
            )}
            <StarTasks atlas={atlas} progress={data?.progress} play={play} welcome={welcome} />
          </>
        )}
      </div>
      <footer>
        <button type="button" className="sb-main" onClick={canDraw ? draw : close}>
          {preview ? '返回试玩' : canDraw ? '去开卡包 · ' + price + ' 火花起' : '回到小喷友'}{' '}
          <PixelIcon name="arrow" />
        </button>
      </footer>
    </dialog>
  )
}

function Ledger({ data }: { data: MyStars }) {
  const p = data.progress
  return (
    <section className="star-tasks spark-ledger">
      <h3>
        火花收支 <span>累计消耗 {data.spent}</span>
      </h3>
      {p && (
        <dl>
          {Object.entries({
            新手任务: totalGrants(p.intro),
            日常任务: p.daily,
            跑酷抽奖: p.runTotal,
            影响力周奖: p.weekly.total,
            图鉴和里程碑: p.industries + p.milestones,
            事件首发: data.items.length,
            市场卖出: data.market?.sold ?? 0,
          }).map(([name, n]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>+{n}</dd>
            </div>
          ))}
        </dl>
      )}
      {data.market && (
        <>
          <p>累计消耗中包含市场购入 {data.market.bought} 火花。</p>
          {data.market.recent?.length ? (
            <details className="sb-history">
              <summary>最近交易</summary>
              {data.market.recent.map((t) => (
                <div key={t.setId + t.createdAt}>
                  <span>
                    {t.delta > 0 ? '卖出' : '买入'} #{t.setId}
                  </span>
                  <time>{t.createdAt.slice(0, 10)}</time>
                  <b>
                    {t.delta > 0 ? '+' : ''}
                    {t.delta}
                  </b>
                </div>
              ))}
            </details>
          ) : null}
        </>
      )}
      <h3>事件首发记录</h3>
      <p>每个有效事件的首发者获得 1 火花和 20% 的影响力分红。消费火花不影响首发归属和分红。</p>
      {!data.items.length ? (
        <Link className="spark-empty" href="/feed?compose=note">
          还没有首发记录，去写博客 <PixelIcon name="arrow" />
        </Link>
      ) : (
        <>
          <div className="star-page__stats">
            <div>
              <span>累计首发</span>
              <strong>{data.items.length}</strong>
            </div>
            <div>
              <span>事件影响力</span>
              <strong>{data.topicInfluence}</strong>
            </div>
            <div>
              <span>分红影响力</span>
              <strong>+{data.dividend}</strong>
            </div>
          </div>

          <ul className="star-page__list">
            {data.items.map((item) => (
              <li key={item.event.id} className="star-item">
                <div className="star-item__head">
                  <span>+1 火花</span>
                  <span className="star-item__industry">
                    {item.event.industryName?.split(' / ').pop() ?? item.event.industryId}
                  </span>
                  <time dateTime={item.event.eventDate}>{item.event.eventDate?.slice(0, 10)}</time>
                </div>
                <Link href={`/industry/events/${encodeURIComponent(item.event.id)}`} className="star-item__title">
                  {item.event.title}
                </Link>
                {item.event.summary ? <p>{item.event.summary}</p> : null}
                {item.quote && item.postId ? (
                  <Link href={`/p/${item.postId}`} className="star-item__quote">
                    “{item.quote}”
                  </Link>
                ) : null}
                <div className="star-item__foot">
                  <span>
                    {item.event.evidenceCount} 篇相关博客 · 事件影响力 {item.event.topicInfluence}
                  </span>
                  <b>分红 +{item.dividend}</b>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
