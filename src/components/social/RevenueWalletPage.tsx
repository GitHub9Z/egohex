'use client'

import { useCallback, useEffect, useState } from 'react'
import { CalendarCheck, Gamepad2, Heart, Loader2, PenLine } from 'lucide-react'
import { api } from '@/api/http'
import { claimDailyTask, fetchDailyTasks, type DailyTask } from '@/api/tasks'
import { useToast } from '@/components/Toast'
import { EhcAmount, EhcUnit } from '@/components/EhcAmount'
import { PageShell } from './PageShell'
import './RevenueWalletPage.css'

type Item = { id: string; kind: string; amount: number; createdAt: string }
type Data = { balance: number; items: Item[]; sponsor: { name: string; logo: string } | null }
const TASK_ICON = { checkin: CalendarCheck, publish: PenLine, play: Gamepad2, interact: Heart }

export function RevenueWalletPage() {
  const { toast } = useToast()
  const [data, setData] = useState<Data | null>(null)
  const [tasks, setTasks] = useState<DailyTask[]>([])
  const [busyTask, setBusyTask] = useState<string | null>(null)

  const load = useCallback(() => {
    void Promise.all([api<Data>('/api/revenue'), fetchDailyTasks()])
      .then(([wallet, daily]) => {
        setData(wallet)
        setTasks(daily.tasks)
      })
      .catch((e) => toast(e instanceof Error ? e.message : '加载失败'))
  }, [toast])

  useEffect(() => { load() }, [load])

  const claim = async (task: DailyTask) => {
    if (busyTask) return
    setBusyTask(task.id)
    try {
      const next = await claimDailyTask(task.id)
      setTasks(next.tasks)
      setData((prev) => (prev ? { ...prev, balance: next.balance } : prev))
      toast(`已领取 +${task.reward} EHC`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '领取失败')
    } finally {
      setBusyTask(null)
    }
  }

  const label = (k: string) => k === 'read' ? '博客阅读奖励' : k === 'like' ? '博客点赞奖励' : k

  return (
    <PageShell title="EHC 钱包">
      <div className="revenue">
        <section className="revenue__head">
          <span><EhcUnit /> 余额</span>
          <strong><EhcAmount value={data?.balance ?? 0} /></strong>
          {data?.sponsor ? (
            <p><img src={data.sponsor.logo} alt="" /> 赞助商 · {data.sponsor.name}</p>
          ) : null}
          <p className="revenue__hint">赞助收益实时计入 <EhcUnit />，可用于小游戏门票等站内消费。</p>
        </section>

        <section className="revenue__daily">
          <div className="revenue__daily-head">
            <h2>每日任务</h2>
            <span>每天 0 点刷新</span>
          </div>
          {tasks.map((task) => {
            const Icon = TASK_ICON[task.id]
            return (
              <div key={task.id} className={`revenue__task${task.claimed ? ' is-done' : ''}`}>
                <span className="revenue__task-icon"><Icon size={16} aria-hidden /></span>
                <div className="revenue__task-main">
                  <strong>{task.title}</strong>
                  <small>{task.description}</small>
                  <span className="revenue__task-progress">
                    <i style={{ width: `${Math.min(100, Math.round((task.progress / task.target) * 100))}%` }} />
                  </span>
                </div>
                <div className="revenue__task-reward">
                  <span>+<EhcAmount value={task.reward} /></span>
                  <button
                    type="button"
                    disabled={!task.completed || task.claimed || busyTask !== null}
                    onClick={() => void claim(task)}
                  >
                    {busyTask === task.id ? <Loader2 size={13} className="feed-pull__spin" /> : task.claimed ? '已领' : task.completed ? '领取' : '进行中'}
                  </button>
                </div>
              </div>
            )
          })}
        </section>

        <section className="revenue__list">
          <h2>收益明细</h2>
          {data?.items.length ? data.items.map((it) => (
            <div key={it.id} className="revenue__row">
              <span>{label(it.kind)}<small>{new Date(it.createdAt).toLocaleString()}</small></span>
              <b className={it.amount < 0 ? 'is-out' : ''}>
                {it.amount > 0 ? '+' : ''}<EhcAmount value={it.amount} />
              </b>
            </div>
          )) : <p className="revenue__empty">还没有收益记录</p>}
        </section>
      </div>
    </PageShell>
  )
}
