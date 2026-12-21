'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Activity, ChartScatter, Check, Loader2, LockKeyhole, Pencil, RefreshCw } from 'lucide-react'
import { api } from '@/api/http'
import { PageShell } from '@/components/social/PageShell'
import { AvatarImage } from '@/components/AvatarImage'
import { InfluenceSheet } from '@/components/social/InfluenceSheet'
import { useToast } from '@/components/Toast'
import { INDUSTRIES, industryPath, replacementForIndustry } from '@/data/industryTaxonomy'
import type { CareerView, IndustryOverview, IndustryTask, IndustryTasksResponse } from '@/types/career'
import { CareerDuration, ExposureMeter } from './CareerVisual'
import { IndustryPickerSheet, type IndustryPickerOption } from './IndustryPickerSheet'
import './CareerPage.css'

const OPTIONS: IndustryPickerOption[] = INDUSTRIES.map((node, order) => ({
  industryId: node.id,
  parentId: node.parentId,
  name: node.name,
  path: industryPath(node.id),
  replacementPct: replacementForIndustry(node.id),
  order,
}))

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
  const [influenceOpen, setInfluenceOpen] = useState(false)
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

  const refreshOverview = useCallback(async () => {
    try {
      const data = await api<{ overview: IndustryOverview | null }>(
        `/api/career/industry-overview?t=${Date.now()}`,
      )
      setOverview(data.overview)
    } catch {
      /* 榜单刷新失败保留上一次结果 */
    }
  }, [])

  const refreshCareer = useCallback(async () => {
    try {
      const data = await api<{ career: CareerView }>(`/api/career/me?t=${Date.now()}`)
      setCareer(data.career)
    } catch {
      /* 个人数据刷新失败保留上一次结果 */
    }
  }, [])

  // 个人影响力与榜单在页面可见时保持更新；切到后台暂停，回到页面立即刷新
  useEffect(() => {
    if (!career) return
    const tick = () => {
      if (document.visibilityState === 'visible') void Promise.all([refreshCareer(), refreshOverview()])
    }
    const timer = window.setInterval(tick, 10_000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [career?.industryId, refreshCareer, refreshOverview])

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
      void refreshOverview()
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
      const before = career?.authority ?? 0
      const after = next.career?.authority ?? before
      if (next.career) setCareer(next.career)
      void refreshOverview()
      const gained = after - before
      toast(`${gained > 0 ? `行业影响力 +${gained}` : `积分 +${task.reward}`} · 连续 ${next.streak} 天`)
    } catch (e) {
      toast(e instanceof Error ? e.message : '领取失败')
    } finally {
      setClaiming(null)
    }
  }

  const baselineDelta =
    overview && overview.months > 0 && career
      ? Math.round(((career.months - overview.months) / overview.months) * 100)
      : null
  const influenceRank = overview?.viewerRank ?? career?.rank ?? null
  const influencePeers = overview?.userCount ?? career?.sampleSize ?? 0

  return (
    <PageShell
      title="职业体检"
      actions={
        <div className="career-page__actions">
          <Link href={career ? `/industry/all?industryId=${encodeURIComponent(career.industryId)}` : '/industry/all'}>
            <ChartScatter size={16} aria-hidden /> 所有行业
          </Link>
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
        </div>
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
            <section className="career-hero career-visual" aria-label="职业体检报告">
              <div className="career-hero__brand">
                <Activity size={21} strokeWidth={2.2} aria-hidden />
                <strong>职业体检报告</strong>
                <span>AI 模拟</span>
                <b>EgoHex</b>
              </div>
              <div className="career-hero__main">
                <span className="career-crystal" aria-hidden />
                <div className="career-hero__identity">
                  <AvatarImage src={career.image} alt="" className="career-hero__avatar" />
                  <div>
                    <strong>{career.displayName}</strong>
                    <span>{career.role || career.industryPath.join(' / ')}</span>
                  </div>
                </div>
                <div className="career-hero__eyebrow">预计职业续航</div>
                <CareerDuration months={career.months} />
                {baselineDelta != null && (
                  <p className="career-hero__delta">
                    {baselineDelta === 0 ? '与行业基准持平' : (
                      <>{baselineDelta > 0 ? '高于' : '低于'}行业基准 <b>{Math.abs(baselineDelta)}%</b></>
                    )}
                  </p>
                )}
              </div>
              <div className="career-hero__hint">
                <LockKeyhole size={14} aria-hidden />
                <p>完整报告仅你可见。模型根据行业任务、自动化进度和平台行为估算续航，无法预测企业裁员。</p>
              </div>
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
                  onClick={() => setEditingIndustry(true)}
                >
                  <Pencil size={12} aria-hidden />
                </button>
              </div>
              <button
                type="button"
                className="career-summary__item career-summary__item--action career-summary__influence"
                onClick={() => setInfluenceOpen(true)}
                aria-label={`行业影响力 ${career.authority}${influenceRank ? `，第 ${influenceRank} 名` : ''}，共 ${influencePeers} 位同行，点击查看明细`}
              >
                <span>行业影响力</span>
                <strong className="career-summary__metrics">
                  <b>{career.authority}</b>
                  <span className="career-summary__metrics-hint">
                    <i aria-hidden>/</i>
                    {influenceRank ? `#${influenceRank}` : '—'}
                    <i aria-hidden>/</i>
                    {influencePeers}
                  </span>
                </strong>
                <small>点击查看明细</small>
              </button>
            </section>
            <IndustryPickerSheet
              open={editingIndustry}
              options={OPTIONS}
              value={career.industryId}
              mine=""
              title="修正行业"
              onSelect={(industryId) => void changeIndustry(industryId)}
              onClose={() => setEditingIndustry(false)}
            />

            <section className="career-replacement career-report__section">
              <div className="career-replacement__head">
                <p>AI 可替代任务比例</p>
                <strong>{career.replacementPct}%</strong>
              </div>
              <ExposureMeter percent={career.replacementPct} />
              <p className="career-replacement__desc">
                行业里的重复分析、标准化内容和基础执行任务，正在被 AI 压缩。比例越高，越需要把时间转移到判断、关系和原创输出上。
              </p>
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
                        <span>+{task.reward} 积分</span>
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
              <p className="career-actions__foot">每天 0 点刷新 · 积分长期累计不过期，影响力只增不减</p>
            </section>

            {error ? <p className="s-error">{error}</p> : null}
          </>
        ) : null}
      </div>
      {career ? (
        <InfluenceSheet
          open={influenceOpen}
          influence={{ ...career.influence, authority: career.authority }}
          isSelf
          showCareerLink={false}
          onClose={() => setInfluenceOpen(false)}
        />
      ) : null}
    </PageShell>
  )
}
