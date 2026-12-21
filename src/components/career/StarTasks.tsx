import Link from 'next/link'
import type { ComponentProps } from 'react'
import { PixelIcon } from '../star-beast/PixelIcon'
import {
  DAILY,
  DAILY_TOTAL,
  INTRO,
  STAR_STAGES,
  DAILY_POST,
  DAILY_COMMENT,
  totalGrants,
  weeklyGrant,
  type StarProgress,
} from '@/lib/starRewards'
import { GOAL, runOdds, percent, COIN_STEP, MAX_COIN_BOOST } from '@/lib/jetRun'
import { DRAW_PRICE } from '@/lib/starBeast'
import './StarTasks.css'

function Mission({
  title,
  hint,
  href,
  play,
  amount,
  done,
  icon,
}: {
  title: string
  hint: string
  href?: string
  play?: () => void
  amount: number
  done?: number
  icon: ComponentProps<typeof PixelIcon>['name']
}) {
  const body = (
    <>
      <PixelIcon name={done ? 'check' : icon} />
      <span>
        {title}
        <small>{hint}</small>
      </span>
      <b>
        {done ? '已得 ' : '+'}
        {done ?? amount} <PixelIcon name="star" />
      </b>
      {(!done || play) && (href || play) && <PixelIcon name="arrow" />}
    </>
  )
  const className = 'spark-row' + (done ? ' is-done' : '')
  if (play)
    return (
      <button className={className} type="button" onClick={play}>
        {body}
      </button>
    )
  if (!done && href)
    return (
      <Link className={className} href={href}>
        {body}
      </Link>
    )
  return <div className={className}>{body}</div>
}

export function StarTasks({
  atlas,
  progress: p,
  play,
  welcome,
}: {
  atlas:()=>void
  progress?: StarProgress
  play: () => void
  welcome: boolean
}) {
  const next = p && STAR_STAGES.find((s) => s.count > p.industries)
  const earned = totalGrants(p?.grants ?? {})
  const introDone = !!(p?.intro.profile && p.intro.automation)
  const intro = (
    <div className="spark-group">
      <Mission
        title="完善个人资料"
        hint="填写昵称、地区和自我介绍"
        amount={INTRO.profile}
        done={p?.intro.profile}
        icon="head"
        href={p && '/me?setup=1&from=pet'}
      />
      <Mission
        title="创建 AI 自动化任务"
        hint="EgoHex 或外部 Agent，保存任务即可"
        amount={INTRO.automation}
        done={p?.intro.automation}
        icon="task"
        href={p && '/automations?create=1&from=pet'}
      />
    </div>
  )
  return (
    <section className="star-tasks">
      {(!introDone || welcome) && (
        <>
          <h3>
            新手任务 <span>{introDone ? '已完成' : '每项一次'}</span>
          </h3>
          {intro}
        </>
      )}
      <h3>
        今日任务{' '}
        <span>
          {p ? earned + ' / ' : '共 '}
          {DAILY_TOTAL} 火花
        </span>
      </h3>
      <div
        className="spark-meter"
        role="progressbar"
        aria-label="今日任务火花"
        aria-valuenow={earned}
        aria-valuemin={0}
        aria-valuemax={DAILY_TOTAL}
      >
        <div style={{ width: (100 * earned) / DAILY_TOTAL + '%' }} />
        {[1, 2].map((n) => (
          <i key={n} style={{ left: (100 * n * DRAW_PRICE) / DAILY_TOTAL + '%' }} />
        ))}
      </div>
      <div className="spark-group">
        <Mission
          title={'喷气跑酷飞满 ' + GOAL + ' 米'}
          hint={p?.runToday != null ? '额外抽奖机会今日已用' : '另可抽奖一次，里程和金币都提高中奖率'}
          amount={DAILY.flight}
          done={p?.grants.flight}
          icon="game"
          play={play}
        />
        <Mission
          title="与两位作者交流"
          hint={
            (p ? p.comments + '/2 · ' : '') +
            '在不同作者的公开博客各写一条不同评论，每条至少 ' +
            DAILY_COMMENT +
            ' 字'
          }
          amount={DAILY.comment}
          done={p?.grants.comment}
          icon="body"
          href={p && '/feed'}
        />
        <Mission
          title="写一篇公开博客"
          hint={'原创至少 ' + DAILY_POST + ' 字，自动发布和转发不计'}
          amount={DAILY.post}
          done={p?.grants.post}
          icon="task"
          href={p && '/feed?compose=note'}
        />
      </div>
      <p>
        北京时间零点重置，奖励自动到账。常规每抽 {DRAW_PRICE} 火花，做完可抽 2 次，还能攒{' '}
        {DAILY_TOTAL - 2 * DRAW_PRICE} 火花。
      </p>
      <h3>额外奖励</h3>
      <details>
        <summary>
          跑酷抽奖 <span>{p?.runToday != null ? '今日已抽 · +' + p.runToday : '最高 +5'}</span>
        </summary>
        <p>
          满 {GOAL} 米基础中奖率 {percent(runOdds(GOAL))}，随里程升至 85%。当局每 {COIN_STEP} 金币再加 1 个百分点，最多加 {MAX_COIN_BOOST} 个百分点。金币累计解锁坐骑皮肤，未满 {GOAL} 米也计入。结算后可放弃重跑，确认抽取才会消耗今日机会。与飞行任务分别结算。
        </p>
      </details>
      <details>
        <summary>
          影响力周奖 <span>{p?.weekly ? (p.weekly.earned ? '已得 +' : '本周 +') + p.weekly.amount : '最高 +5'}</span>
        </summary>
        <div className="star-week">
          {p?.weekly && (
            <p>
              影响力 {p.weekly.influence} · {p.weekly.earned ? '已连续活跃' : '完成后连续活跃'} {p.weekly.streak}{' '}
              周。下周保持活跃预计获得 {weeklyGrant(p.weekly.influence, p.weekly.streak + 1).amount} 火花。
            </p>
          )}
          <p>
            每周首次完成发布或评论任务时，按影响力 0、30、150、600 分别奖励 1、2、3、4 火花。连续活跃每周乘
            1.25，向上取整，每周最多 5 火花。周一零点重置，断周回到基础档。
          </p>
        </div>
      </details>
      <details>
        <summary>
          职业图鉴 <span>{p ? '点亮 ' + p.industries + ' 个' : '每个 +1'}</span>
        </summary>
        <p>通过直接好友首次点亮一个行业得 1 火花，解除好友后奖励保留。集齐下列数量再获得里程碑奖励。</p>
        <ol>
          {STAR_STAGES.map((s) => (
            <li
              key={s.count}
              className={p && p.industries >= s.count ? 'is-done' : ''}
              aria-current={next === s ? 'step' : undefined}
            >
              {s.count}
              <b>+{s.reward}</b>
            </li>
          ))}
        </ol>
        <button type="button" onClick={atlas}>查看职业图鉴和限定部件 <PixelIcon name="arrow"/></button>
      </details>
      <details>
        <summary>
          事件首发 <span>每个 +1</span>
        </summary>
        <p>首发有效行业事件，获得 1 火花和 20% 的影响力分红。可在「收支与首发」查看记录。</p>
        {p && (
          <Link href="/feed?compose=note">
            去写博客 <PixelIcon name="arrow" />
          </Link>
        )}
      </details>
      {introDone && !welcome && (
        <details>
          <summary>
            新手任务 <span>已完成</span>
          </summary>
          {intro}
        </details>
      )}
    </section>
  )
}
