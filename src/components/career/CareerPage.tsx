'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Clock3, Loader2, Pencil, RefreshCw } from 'lucide-react'
import { api } from '@/api/http'
import { PageShell } from '@/components/social/PageShell'
import { AvatarImage } from '@/components/AvatarImage'
import { useToast } from '@/components/Toast'
import { emitInfluenceGain } from '@/components/InfluenceBurst'
import { industryOptions } from '@/data/industryTaxonomy'
import type { CareerView, IndustryOverview, IndustryTask, IndustryTasksResponse } from '@/types/career'
import './CareerPage.css'

const OPTIONS = industryOptions()

function duration(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years <= 0) return `${Math.max(1, rest)} 个月`
  return rest ? `${years} 年 ${rest} 个月` : `${years} 年`
}

export function CareerPage() {
  const [career, setCareer] = useState<CareerView | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [overview, setOverview] = useState<IndustryOverview | null>(null)
  const [tasks, setTasks] = useState<IndustryTask[]>([])
  const [streak, setStreak] = useState(0)
  const [claiming, setClaiming] = useState<string | null>(null)
  const [editingIndustry, setEditingIndustry] = useState(false)
  const rankingRef = useRef<HTMLDivElement>(null)
  const { toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [data, industryData, taskData] = await Promise.all([
        api<{ career: CareerView }>('/api/career/me'),
        api<{ overview: IndustryOverview | null }>('/api/career/industry-overview').catch(() => ({ overview: null })),
        api<IndustryTasksResponse>('/api/career/tasks').catch(() => null),
      ])
      setCareer(data.career)
      setOverview(industryData.overview)
      if (taskData) {
        setTasks(taskData.tasks)
        setStreak(taskData.streak)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '读取失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // 默认把榜单滚到自己的行业，页面位置不变
  useEffect(() => {
    if (!overview || !rankingRef.current) return
    const viewport = rankingRef.current
    const mine = viewport.querySelector<HTMLElement>('.career-ranking__row.is-mine')
    if (!mine) return
    const frame = window.requestAnimationFrame(() => {
      viewport.scrollTop = Math.max(0, mine.offsetTop - viewport.clientHeight / 2 + mine.offsetHeight / 2)
    })
    return () => window.cancelAnimationFrame(frame)
  }, [overview])

  const changeIndustry = async (industryId: string) => {
    if (!career || industryId === career.industryId || saving) return
    setSaving(true)
    setError(null)
    try {
      const data = await api<{ career: CareerView }>('/api/career/industry', {
        method: 'POST',
        body: { industryId },
      })
      setCareer(data.career)
      setEditingIndustry(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const claimTask = async (task: IndustryTask) => {
    if (claiming) return
    setClaiming(task.id)
    try {
      const next = await api<IndustryTasksResponse>('/api/career/tasks/claim', {
        method: 'POST',
        body: { taskId: task.id },
      })
      setTasks(next.tasks)
      setStreak(next.streak)
      if (next.career) setCareer(next.career)
      emitInfluenceGain(task.reward, '行业影响力')
      toast(`已领取 +${task.reward} 行业影响力 · 连续 ${next.streak} 天`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '领取失败')
    } finally {
      setClaiming(null)
    }
  }

  return (
    <PageShell
      title="职业体检"
      actions={
        <button
          type="button"
          className="page-shell__icon-btn"
          aria-label="重新生成职业体检"
          title="重新生成体检"
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? <Loader2 size={18} className="feed-pull__spin" aria-hidden /> : <RefreshCw size={18} strokeWidth={1.6} aria-hidden />}
        </button>
      }
    >
      <div className="career-page">
        {loading ? (
          <div className="career-page__loading">
            <Loader2 size={20} className="feed-pull__spin" aria-hidden />
            正在计算你的行业与续航…
          </div>
        ) : error && !career ? (
          <div className="career-page__error">
            <p>{error}</p>
            <button type="button" className="s-btn s-btn--primary" onClick={() => void load()}>
              <RefreshCw size={15} aria-hidden /> 重试
            </button>
          </div>
        ) : career ? (
          <>
            <section className="career-report s-card">
            <section className="career-hero">
              <div className="career-hero__brand">
                <span className="career-hero__logo">EgoHex</span>
                <span>职业体检报告</span>
                <span className="career-hero__badge">AI 模拟</span>
              </div>
              <div className="career-hero__identity">
                <AvatarImage src={career.image} alt="" className="career-hero__avatar" />
                <div>
                  <strong>{career.displayName}</strong>
                  <span>{career.role || career.industryPath.join(' / ')}</span>
                </div>
              </div>
              <div className="career-hero__eyebrow">
                <Clock3 size={14} aria-hidden />
                预计职业续航
              </div>
              <div className="career-hero__duration">
                {duration(career.months)}
              </div>
              <div className="career-hero__chips">
                <span>AI 可替代任务 {career.replacementPct}%</span>
                <span>{career.industryPath[career.industryPath.length - 1]}</span>
                <span>行业影响力 {career.authority}</span>
              </div>
              <p className="career-hero__hint">
                这是基于行业、岗位任务和平台学习行为的模型估算，不是企业裁员决定；完整结果仅你自己可见。
              </p>
            </section>

            <section className="career-summary career-report__section">
              <div className="career-summary__item career-summary__industry">
                <span>细分行业</span>
                <strong>{career.industryPath[career.industryPath.length - 1]}</strong>
                <small title={career.industryPath.join(' / ')}>{career.industryPath.join(' / ')}</small>
                <button
                  type="button"
                  className="career-summary__edit"
                  aria-label="修正行业判断"
                  title="行业判断不准？点击修正"
                  onClick={() => setEditingIndustry((v) => !v)}
                >
                  <Pencil size={12} aria-hidden />
                </button>
              </div>
              <div className="career-summary__item">
                <span>AI 可替代任务</span>
                <strong>{career.replacementPct}%</strong>
                <small>模型校准值</small>
              </div>
              <div className="career-summary__item">
                <span>行业影响力</span>
                <strong>{career.authority}</strong>
                <small>同行前 {Math.max(1, 101 - career.percentile)}%</small>
              </div>
            </section>
            {editingIndustry ? (
              <div className="career-industry__editor career-report__editor">
                <span>选择更准确的细分行业</span>
                <select
                  value={career.industryId}
                  disabled={saving}
                  onChange={(e) => void changeIndustry(e.target.value)}
                >
                  {OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>{option.label}</option>
                  ))}
                </select>
              </div>
            ) : null}

            <section className="career-replacement career-report__section">
              <div className="career-replacement__head">
                <div>
                  <p className="career-section-label">AI 可替代任务比例</p>
                  <strong>{career.replacementPct}%</strong>
                </div>
              </div>
              <div className="career-replacement__bar" aria-hidden>
                <span style={{ width: `${career.replacementPct}%` }} />
              </div>
              <p className="career-replacement__desc">
                行业里的重复分析、标准化内容和基础执行任务，正在被 AI 压缩。比例越高，越需要把时间转移到判断、关系和原创输出上。
              </p>
            </section>

            <section className="career-ranking career-report__section">
              <div className="career-ranking__head">
                <div>
                  <p className="career-section-label">行业影响力排名</p>
                  <h2>{overview?.industryName ?? career.industryPath[career.industryPath.length - 1]}</h2>
                </div>
                <span>{overview?.userCount ?? 0} 位同行</span>
              </div>
              <div className="career-ranking__viewport" ref={rankingRef}>
                {overview?.topUsers.length ? overview.topUsers.map((item) => (
                  <div
                    key={item.id}
                    className={`career-ranking__row${item.isViewer ? ' is-mine' : ''}`}
                    aria-current={item.isViewer ? 'true' : undefined}
                  >
                    <span className="career-ranking__rank">{item.rank}</span>
                    <AvatarImage src={item.image} alt="" className="career-ranking__avatar" />
                    <span className="career-ranking__name">{item.name}</span>
                    <span className="career-ranking__authority">{item.authority}</span>
                  </div>
                )) : <p className="career-ranking__empty">还没有同行完成体检</p>}
                {overview?.viewerRank && overview.viewerAuthority != null && !overview.topUsers.some((item) => item.isViewer) ? (
                  <div className="career-ranking__row is-mine">
                    <span className="career-ranking__rank">{overview.viewerRank}</span>
                    <AvatarImage src={career.image} alt="" className="career-ranking__avatar" />
                    <span className="career-ranking__name">{career.displayName}（你）</span>
                    <span className="career-ranking__authority">{overview.viewerAuthority}</span>
                  </div>
                ) : null}
              </div>
              <p className="career-ranking__hint">按行业影响力排序 · 仅展示已体检同行</p>
            </section>

            <div className="career-sources career-report__section">
              <span>数据依据</span>
              <p>
                初始基础率由 Felten/Raj/Seamans（2021）AIOE 的 AIIE 行业暴露百分位离线映射，按 EgoHex 产品区间校准；不是官方裁员概率或个人预测。另参考：
                <a href="https://github.com/AIOE-Data/AIOE" target="_blank" rel="noreferrer">AIOE 数据</a>
                、
                <a href="https://reports.weforum.org/docs/WEF_Future_of_Jobs_Report_2025.pdf" target="_blank" rel="noreferrer">WEF Future of Jobs 2025</a>
                、
                <a href="https://www.ilo.org/publications/generative-ai-and-jobs-global-analysis" target="_blank" rel="noreferrer">ILO 生成式 AI 与就业</a>
                、
                <a href="https://www.oecd.org/en/publications/oecd-employment-outlook-2023_ff747b4c-en.html" target="_blank" rel="noreferrer">OECD Employment Outlook 2023</a>
                。
              </p>
            </div>

            </section>

            <section className="career-actions s-card">
              <div className="career-actions__head">
                <div>
                  <p className="career-section-label">提升行业影响力</p>
                  <h2>今日任务</h2>
                </div>
                <span className="career-streak">连续 {streak} 天</span>
              </div>
              {tasks.map((task) => {
                const pct = Math.min(100, Math.round((task.progress / task.target) * 100))
                const action = task.id === 'read' || task.id === 'like' ? '/feed?mode=industry' : task.id === 'post' ? '/feed?compose=note' : null
                return (
                  <div key={task.id} className={`career-task${task.claimed ? ' is-claimed' : ''}`}>
                    <div className="career-task__main">
                      <div className="career-task__title-row">
                        <strong>{task.title}</strong>
                        <span>+{task.reward} 影响力</span>
                      </div>
                      <small>{task.description}</small>
                      <div className="career-task__progress">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    {task.claimed ? (
                      <span className="career-task__done"><Check size={12} aria-hidden /> 已完成</span>
                    ) : task.completed ? (
                      <button type="button" className="s-btn s-btn--primary s-btn--sm career-task__claim" disabled={claiming !== null} onClick={() => void claimTask(task)}>
                        {claiming === task.id ? '领取中' : '领取'}
                      </button>
                    ) : action ? (
                      <Link href={action} className="s-btn s-btn--ghost s-btn--sm career-task__go">去做</Link>
                    ) : null}
                  </div>
                )
              })}
              <p className="career-actions__foot">每天 0 点刷新 · 影响力只增不减，产生长期复利</p>
            </section>

            {error ? <p className="s-error">{error}</p> : null}
          </>
        ) : null}
      </div>
    </PageShell>
  )
}
