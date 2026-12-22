'use client'
import { showSparkReward } from './rewardEvent'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '@/api/http'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { fetchMyStars, type MyStars } from '@/api/industry'
import { type TaskReward, type SparkEntry } from '@/lib/starRewards'
import { StarTasks } from '../career/StarTasks'
import { PixelIcon } from './PixelIcon'

type Props = {
  initial: 'tasks' | 'wallet'
  userId: string
  welcome: boolean
  price: number
  close: () => void
  atlas: () => void
  play: () => void
  draw: () => void
  sample: MyStars
  update: (data: MyStars) => void
  claimDemo: (task: TaskReward) => void
}
export function SparkPanel({
  initial,
  userId,
  welcome,
  price,
  close,
  atlas,
  play,
  draw,
  sample,
  update,
  claimDemo,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState(initial)
  const [remote, setRemote] = useState<MyStars>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const data = userId ? remote : sample
  const load = () => setRefresh((n) => n + 1)
  const key = useRef(0)
  useBodyScrollLock(true)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (!userId) return
    let active = true
    const n = ++key.current
    void fetchMyStars()
      .then((next) => {
        if (active && key.current === n) {
          setRemote(next)
          setError('')
        }
      })
      .catch(() => {
        if (active && key.current === n) setError('同步失败，点此重试')
      })
    const visible = () => {
      if (!document.hidden) load()
    }
    window.addEventListener('egohex:tasks-updated', visible)
    document.addEventListener('visibilitychange', visible)
    const timer = setTimeout(load, 86400000 - ((Date.now() + 28800000) % 86400000) + 1000)
    return () => {
      clearTimeout(timer)
      active = false
      window.removeEventListener('egohex:tasks-updated', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [userId, refresh])
  const claiming = useRef(false)
  async function claim(task?: TaskReward) {
    if (claiming.current || busy || (!task && !data?.progress?.interest)) return
    claiming.current = true
    window.dispatchEvent(new Event('egohex:task-claimed'))
    setBusy(true)
    setError('')
    ++key.current
    try {
      if (userId) {
        const item = await api<SparkEntry>('/api/pet/tasks', {
          body: task
            ? { userId, action: 'claim', key: task.key }
            : { userId, action: 'interest', version: data?.progress?.interest?.version },
        })
        showSparkReward(item.amount, item.title || task?.title || '影响力利息')
        const next = await fetchMyStars()
        setRemote(next)
        update(next)
      } else if (task) {
        claimDemo(task)
        showSparkReward(task.amount, '试玩 · ' + task.title)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '领取失败，点此重试')
      load()
    } finally {
      claiming.current = false
      setBusy(false)
    }
  }
  const canDraw = data && data.available >= price
  return (
    <dialog
      ref={ref}
      className="sb-task-preview"
      aria-label="任务赚火花"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <strong>
          <PixelIcon name="star" />
          {data ? data.available + ' 火花' : '我的火花'}
          {!userId && ' · 试玩'}
        </strong>
        <button type="button" disabled={busy} aria-label="关闭" onClick={close}>
          <PixelIcon name="close" />
        </button>
      </header>
      <nav aria-label="火花">
        <button aria-pressed={tab === 'tasks'} onClick={() => setTab('tasks')}>
          任务中心
        </button>
        <button aria-pressed={tab === 'wallet'} onClick={() => setTab('wallet')}>
          收支明细
        </button>
      </nav>
      {error ? (
        <button role="alert" className="sp-message" onClick={load}>
          {error}
        </button>
      ) : null}
      {!data?.progress ? (
        <p role="status">正在同步…</p>
      ) : tab === 'wallet' ? (
        <Ledger entries={data.entries} />
      ) : (
        <StarTasks
          progress={data.progress}
          preview={!userId}
          welcome={welcome}
          play={play}
          atlas={atlas}
          claim={claim}
          busy={busy}
        />
      )}
      <footer>
        <button type="button" disabled={busy} className="sb-main" onClick={canDraw ? draw : close}>
          {canDraw ? '去开包 · ' + price + ' 火花起' : '返回小喷友'}
          <PixelIcon name="arrow" />
        </button>
      </footer>
    </dialog>
  )
}
function Ledger({ entries }: { entries: SparkEntry[] }) {
  const [filter, setFilter] = useState(0)
  const list = entries.filter((it) => !filter || (filter === 1 ? it.amount > 0 : it.amount < 0))
  return (
    <>
      <div className="sp-tabs">
        {['全部', '收入', '支出'].map((title, i) => (
          <button key={i} aria-pressed={filter === i} onClick={() => setFilter(i)}>
            {title}
          </button>
        ))}
      </div>
      <div className="spark-scroll" key={filter}>
        {list.length ? (
          list.map(({ title, amount, at, href }, i) => (
            <article className="sp-entry" key={i}>
              <div>
                <strong>{href ? <Link href={href}>{title}</Link> : title}</strong>
                <small>{at.length > 10 ? new Date(at).toLocaleString('zh-CN', { hour12: false }) : at}</small>
              </div>
              <b className={amount > 0 ? 'income' : ''}>
                {amount > 0 ? '+' : ''}
                {amount}
              </b>
            </article>
          ))
        ) : (
          <p>暂无记录</p>
        )}
      </div>
    </>
  )
}
