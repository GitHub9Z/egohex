'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Clock3, Compass, Loader2, RefreshCw, Sparkles } from 'lucide-react'
import { api } from '@/api/http'
import { PageShell } from '@/components/social/PageShell'
import { AvatarImage } from '@/components/AvatarImage'
import { industryOptions } from '@/data/industryTaxonomy'
import type { CareerView, IndustryOverview } from '@/types/career'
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
  const rankingRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [data, industryData] = await Promise.all([
        api<{ career: CareerView }>('/api/career/me'),
        api<{ overview: IndustryOverview | null }>('/api/career/industry-overview').catch(() => ({ overview: null })),
      ])
      setCareer(data.career)
      setOverview(industryData.overview)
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
    } catch (e) {
      setError(e instanceof Error ? e.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageShell title="职业体检">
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
                {duration(career.monthsMin)} – {duration(career.monthsMax)}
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

            <section className="career-industry s-card">
              <div className="career-industry__head">
                <span className="career-industry__icon" aria-hidden>
                  <Compass size={17} />
                </span>
                <div>
                  <p className="career-section-label">你的细分行业</p>
                  <h2>{career.industryPath.join(' / ')}</h2>
                </div>
                <span className="career-confidence">{Math.round(career.confidence * 100)}% 置信</span>
              </div>
              <label className="career-industry__select">
                <span>行业判断不准？可以手动修正</span>
                <select
                  value={career.industryId}
                  disabled={saving}
                  onChange={(e) => void changeIndustry(e.target.value)}
                >
                  {OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </section>

            <section className="career-replacement s-card">
              <div className="career-replacement__head">
                <div>
                  <p className="career-section-label">AI 可替代任务比例</p>
                  <strong>{career.replacementPct}%</strong>
                </div>
                <span className="career-replacement__note">不是裁员比例</span>
              </div>
              <div className="career-replacement__bar" aria-hidden>
                <span style={{ width: `${career.replacementPct}%` }} />
              </div>
              <p className="career-replacement__desc">
                行业里的重复分析、标准化内容和基础执行任务，正在被 AI 压缩。比例越高，越需要把时间转移到判断、关系和原创输出上。
              </p>
            </section>

            <section className="career-stats">
              <div>
                <span>行业影响力</span>
                <strong>{career.authority}</strong>
              </div>
              <div>
                <span>同行位置</span>
                <strong>{career.sampleSize >= 5 ? `前 ${Math.max(1, 101 - career.percentile)}%` : '样本积累中'}</strong>
              </div>
              <div>
                <span>同行业样本</span>
                <strong>{career.sampleSize} 人</strong>
              </div>
              <div>
                <span>最近 90 天输出</span>
                <strong>{career.activity.posts} 篇</strong>
              </div>
            </section>

            <section className="career-ranking s-card">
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

            <section className="career-actions s-card">
              <div className="career-actions__head">
                <div>
                  <p className="career-section-label">提升行业影响力</p>
                  <h2>今日任务</h2>
                </div>
                <Sparkles size={15} aria-hidden />
              </div>
              <Link href="/feed?mode=industry" className="career-action-row">
                <span className="career-action-row__num">01</span>
                <span>
                  <strong>读本行业 AI 资讯</strong>
                  <small>有效阅读、点赞，留下你的判断</small>
                </span>
                <ArrowRight size={15} aria-hidden />
              </Link>
              <Link href="/feed?compose=note" className="career-action-row">
                <span className="career-action-row__num">02</span>
                <span>
                  <strong>发布一条行业见解</strong>
                  <small>原创观点比转发更有价值</small>
                </span>
                <ArrowRight size={15} aria-hidden />
              </Link>
              <Link href="/me/edit" className="career-action-row">
                <span className="career-action-row__num">03</span>
                <span>
                  <strong>补全经历与技能</strong>
                  <small>让行业判断和影响力更准确</small>
                </span>
                <ArrowRight size={15} aria-hidden />
              </Link>
            </section>

            {error ? <p className="s-error">{error}</p> : null}
          </>
        ) : null}
      </div>
    </PageShell>
  )
}
