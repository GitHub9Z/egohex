'use client'
import Link from 'next/link'
import { useState } from 'react'
import {
  CHESTS,
  DAILY,
  EVENT_SPARKS,
  INTRO,
  STAR_STAGES,
  reward,
  type TaskReward,
  type StarProgress,
} from '@/lib/starRewards'
import { PixelIcon } from '../star-beast/PixelIcon'
import './StarTasks.css'

type Props = {
  progress: StarProgress
  preview: boolean
  play: () => void
  atlas: () => void
  welcome: boolean
  busy: boolean
  claim: (r: TaskReward) => void
}
const tabs = ['每日任务', '周任务', '主线任务']
function group(r: TaskReward) {
  return r.kind === 'week' ? 1 : r.date ? 0 : 2
}

function Chest({ opened }: { opened: boolean }) {
  return (
    <svg viewBox="0 0 24 20" width="36" height="30" shapeRendering="crispEdges" aria-hidden>
      <path fill="#211e38" d="M3 1h18v2h2v4h1v10h-2v2H2v-2H0V7h1V3h2z" />
      <path fill={opened ? '#6b888c' : '#ca5226'} d="M4 3h16v2h1v3H3V5h1zM2 11h20v5H2z" />
      <path
        fill={opened ? '#9cbab9' : '#ffc532'}
        d="M4 3h3v5H4zm13 0h3v5h-3zM2 8h20v2H2zm2 3h3v6H4zm13 0h3v6h-3z"
      />
      <path fill="#fff4a7" d="M4 3h16v1H4zM2 8h20v1H2z" />
      <path fill="#211e38" d="M8 7h8v7H8z" />
      {opened ? (
        <path fill="none" stroke="#81f6c9" strokeWidth="2" d="m8 10 3 3 5-6" />
      ) : (
        <path fill="#ffe048" fillRule="evenodd" d="M9 8h6v5H9zM11 9h2v3h-2z" />
      )}
    </svg>
  )
}
export function StarTasks({ progress: p, preview, welcome, play, atlas, busy, claim }: Props) {
  const [tab, setTab] = useState(welcome ? 2 : p.pending.length ? Math.min(...p.pending.map(group)) : 0)
  const ready = (t: TaskReward) => p.pending.some((r) => r.key === t.key)
  const daily = Object.keys(p.grants).length
  const past = p.pending.filter((r) => group(r) === tab && r.date && r.date !== (tab === 1 ? p.week : p.date))
  function mission(t: TaskReward, done: boolean, desc: string, go?: string | (() => void)) {
    const amount = p.pending.find((r) => r.key === t.key)?.amount ?? t.amount
    const label = typeof go === 'string' ? '去完成' : go === play ? '去跑酷' : '去查看'
    return (
      <article key={t.key} className="sp-line">
        <div>
          <strong>{t.title}</strong>
          <small>{desc}</small>
          <b>
            <PixelIcon name="star" />
            {amount} 火花
          </b>
        </div>
        {ready(t) ? (
          <button disabled={busy} className="sp-take" onClick={() => claim(t)}>
            领取
          </button>
        ) : done ? (
          <span>
            <PixelIcon name="check" />
            已领取
          </span>
        ) : typeof go === 'string' ? (
          preview ? (
            <span>登录后完成</span>
          ) : (
            <Link href={go}>{label}</Link>
          )
        ) : (
          <button onClick={go}>{label}</button>
        )}
      </article>
    )
  }
  function track(list: { goal: number; task: TaskReward }[], value: number) {
    const count = list.filter((r) => r.goal <= value).length
    const last = list[count - 1]?.goal ?? 0
    const next = list[count]?.goal
    const fraction = next ? (value - last) / (next - last) : 1
    const pct =
      (count === 0 ? fraction * 0.5 : count === list.length ? count : count - 0.5 + fraction) / list.length
    return (
      <div className="sp-track" style={{ gridTemplateColumns: 'repeat(' + list.length + ',minmax(0,1fr))' }}>
        <div
          role="progressbar"
          aria-label="宝箱进度"
          aria-valuemin={0}
          aria-valuemax={list[list.length - 1].goal}
          aria-valuenow={Math.min(value, list[list.length - 1].goal)}
        >
          <i style={{ width: 100 * pct + '%' }} />
        </div>
        {list.map(({ task, goal }) => {
          const can = ready(task)
          const opened = !can && goal <= value
          return (
            <button
              type="button"
              key={goal}
              disabled={!can || busy}
              aria-label={
                task.title + ' · ' + task.amount + ' 火花 · ' + (can ? '领取' : opened ? '已领取' : '未完成')
              }
              onClick={() => claim(task)}
              data-ready={can}
              data-open={opened}
            >
              <small>
                {goal}
                {tab === 0 ? ' 项' : ''}
              </small>
              <Chest opened={opened} />
              <b>
                {opened ? '已领' : can ? '领取' : '+' + task.amount}
                {can && ' ' + task.amount}
              </b>
            </button>
          )
        })}
      </div>
    )
  }
  return (
    <>
      <div className="sp-tabs">
        {tabs.map((name, i) => (
          <button key={i} aria-pressed={i === tab} onClick={() => setTab(i)}>
            {name}
            {p.pending.some((r) => group(r) === i) && <i />}
          </button>
        ))}
      </div>
      <div className="spark-scroll" key={tab}>
        {tab === 0 ? (
          <>
            <h3>
              每日宝箱 <small>已完成 {daily} / 3</small>
            </h3>
            {track(
              CHESTS.map((n, i) => ({ goal: i + 1, task: reward('chest', n, p.date, String(i + 1)) })),
              daily,
            )}
            {mission(
              reward('flight', p.grants.flight ?? DAILY.flight, p.date),
              !!p.grants.flight,
              '无尽跑酷 · 单局完成',
              play,
            )}
            {mission(
              reward('comment', p.grants.comment ?? DAILY.comment, p.date),
              !!p.grants.comment,
              p.comments + '/2 · 在公开博客各评论 20 字以上，内容需不同',
              '/feed',
            )}
            {mission(
              reward('post', DAILY.post, p.date),
              !!p.grants.post,
              '手动发布至少 80 字的原创博客',
              '/feed?compose=note',
            )}
            <p>首发新行业事件，每条自动到账 {EVENT_SPARKS} 火花</p>
            <p>每日零点更新 · 未领火花保留</p>
          </>
        ) : tab === 1 ? (
          <>
            <h3>
              本周活跃 <small>周一零点更新</small>
            </h3>
            {mission(
              reward('week', p.weekly.amount, p.week),
              p.weekly.earned,
              '本周完成一次发文或评论任务',
              '/feed',
            )}
            <p>
              影响力 {p.weekly.influence} · 连续活跃{p.weekly.earned ? '' : '后'} {p.weekly.streak} 周
            </p>
            <p>影响力和连续活跃周数越高，奖励越多。每周最多 5 火花。</p>
          </>
        ) : (
          <>
            <h3>
              新手任务 <small>每项一次</small>
            </h3>
            {mission(
              reward('profile', INTRO.profile),
              !!p.intro.profile,
              '填写昵称、地区和自我介绍',
              '/me?setup=1&from=pet',
            )}
            {mission(
              reward('automation', INTRO.automation),
              !!p.intro.automation,
              '保存任意 Agent 的任务',
              '/automations?create=1&from=pet',
            )}
            <h3>
              职业宝箱 <small>已点亮 {p.industries} 个</small>
            </h3>
            {track(
              STAR_STAGES.map((s) => ({ goal: s.count, task: reward('stage', s.reward, '', String(s.count)) })),
              p.industries,
            )}
            <button className="sp-atlas" onClick={atlas}>
              职业图鉴与限定部件 <PixelIcon name="arrow" />
            </button>
            <p>结识直接好友，每点亮一个新职业可领 1 火花。</p>
            {p.pending.filter((r) => r.kind === 'career').map((t) => mission(t, true, '首次点亮'))}
          </>
        )}
        {past.length > 0 && (
          <>
            <h3>往期待领取</h3>
            {past.map((t) => mission(t, true, t.date!))}
          </>
        )}
      </div>
    </>
  )
}
