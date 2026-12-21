'use client'

import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Crosshair,
  Loader2,
  Search,
  X,
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '@/api/http'
import { PageShell } from '@/components/social/PageShell'
import { industryNode } from '@/data/industryTaxonomy'
import { WAGE_SOURCE } from '@/data/industryWages'
import { useAuth } from '@/context/AuthContext'
import { searchIndustries } from './industrySearch'
import {
  annualWan,
  comparisonRows,
  duration,
  groupIndustryPoints,
  type ComparisonRow,
  type IndustryRecord,
} from './industryComparisonData'
import { IndustryScatter } from './IndustryScatter'
import './IndustryComparison.css'

type Metric = 'annual' | 'months'
const metrics = [
  ['annual', '年薪（万）'],
  ['months', '行业寿命'],
] as const

function Comparison({ rows, initialIndustryId }: { rows: ComparisonRow[]; initialIndustryId?: string }) {
  const { user } = useAuth()
  const [id, select] = useState(initialIndustryId)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ metric: Metric; desc: boolean } | null>(null)
  const chart = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const mine = rows.find((row) => row.isMine)
  const initial =
    rows.find((row) => row.industryId === initialIndustryId) ??
    mine ??
    rows.find((row) => row.order === 0) ??
    rows[0]!
  const selected = rows.find((row) => row.industryId === id) ?? initial
  const points = useMemo(() => groupIndustryPoints(rows), [rows])
  const group = points.find((p) => p.rows.includes(selected))!
  const results = useMemo(() => {
    if (query.trim())
      return searchIndustries(query, rows, (key) => industryNode(key)?.keywords ?? [], rows.length).map(
        (hit) => hit.option,
      )
    if (!sort) {
      const priority = (row: ComparisonRow) => (row === initial ? 0 : row.parentId ? 2 : 1)
      return [...rows].sort((a, b) => priority(a) - priority(b) || a.order - b.order)
    }
    return [...rows].sort(
      (a, b) => (a[sort.metric] - b[sort.metric]) * (sort.desc ? -1 : 1) || a.order - b.order,
    )
  }, [initial, query, rows, sort])

  const selectOnChart = (row: ComparisonRow) => {
    select(row.industryId)
    setQuery('')
    requestAnimationFrame(() => {
      const panel = list.current
      const active = panel?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (panel && active && panel.scrollHeight > panel.clientHeight) {
        panel.scrollTop = active.offsetTop - (panel.clientHeight - active.offsetHeight) / 2
      }
    })
  }

  const chooseRow = (row: ComparisonRow) => {
    select(row.industryId)
    chart.current?.closest('.page-shell__scroll')?.scrollTo({ top: 0 })
  }

  return (
    <>
      <section className="industry-comparison__visual" ref={chart} aria-label="行业薪资与寿命">
        <div className="industry-comparison__card">
          <div className="industry-comparison__head">
            <h2 title={selected.path.join(' / ')}>{selected.name}</h2>
            {mine &&
              (mine === selected ? (
                <span>我的行业</span>
              ) : (
                <button type="button" onClick={() => selectOnChart(mine)}>
                  <Crosshair size={14} aria-hidden />
                  我的行业
                </button>
              ))}
          </div>
          <div className="industry-comparison__metrics" aria-live="polite">
            <div>
              <span>{selected.industryId === 'other' ? '全国' : '门类'}参考年薪</span>
              <strong>{annualWan(selected.annual)}</strong> 万元
            </div>
            <div>
              <span>预计行业寿命</span>
              <strong>{duration(selected.months)}</strong>
            </div>
          </div>
          <IndustryScatter points={points} selected={selected} onSelect={selectOnChart} />
        </div>
        <div className="industry-comparison__tools">
          {group.rows.length > 1 ? (
            <label>
              同一坐标 · {group.rows.length} 个行业 <ChevronDown size={14} aria-hidden />
              <select
                aria-label="切换同一坐标的行业"
                value={selected.industryId}
                onChange={(e) => selectOnChart(group.rows.find((row) => row.industryId === e.target.value)!)}
              >
                {group.rows.map((row) => (
                  <option key={row.industryId} value={row.industryId}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span>点击图中圆点查看行业</span>
          )}
          {user && (
            <Link href={`/feed?mode=industry&industryId=${encodeURIComponent(selected.industryId)}`}>
              行业博客
              <ArrowUpRight size={15} aria-hidden />
            </Link>
          )}
        </div>
        <div className="industry-comparison__source">
          <p>
            {selected.sector} · 年均 <span>{selected.annual.toLocaleString('zh-CN')} 元</span>
          </p>
          <p>
            <a href={WAGE_SOURCE} target="_blank" rel="noreferrer">
              国家统计局 · 2025 年
            </a>
            全国城镇非私营单位数据，细分行业沿用门类均值。寿命由 EgoHex 结合 AI 暴露度和行业事件估算。
          </p>
        </div>
      </section>
      <section className="industry-comparison__directory" aria-label="行业列表">
        <div className="industry-comparison__search">
          <Search size={17} aria-hidden />
          <input
            type="search"
            aria-label="搜索行业"
            placeholder={`搜索 ${rows.length} 个行业`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (list.current) list.current.scrollTop = 0
            }}
          />
          {query && (
            <button type="button" aria-label="清空搜索" onClick={() => setQuery('')}>
              <X size={16} />
            </button>
          )}
        </div>
        <div className="industry-comparison__columns">
          <button
            type="button"
            title="恢复默认排序"
            disabled={!!query.trim()}
            onClick={() => {
              setSort(null)
              if (list.current) list.current.scrollTop = 0
            }}
          >
            行业 · {results.length}
          </button>
          {metrics.map(([metric, label]) => (
            <button
              key={metric}
              type="button"
              disabled={!!query.trim()}
              data-active={sort?.metric === metric && !query.trim()}
              onClick={() => {
                setSort({ metric, desc: sort?.metric !== metric || !sort.desc })
                if (list.current) list.current.scrollTop = 0
              }}
            >
              {label}
              {!query.trim() &&
                sort?.metric === metric &&
                (sort.desc ? (
                  <ArrowDown size={13} aria-label="降序" />
                ) : (
                  <ArrowUp size={13} aria-label="升序" />
                ))}
            </button>
          ))}
        </div>
        <div className="industry-comparison__rows" ref={list}>
          {results.map((row) => (
            <button
              key={row.industryId}
              type="button"
              title={row.path.join(' / ')}
              aria-pressed={selected === row}
              onClick={() => chooseRow(row)}
            >
              <span>
                {selected === row && <Check size={14} aria-hidden />}
                <b>{row.name}</b>
              </span>
              <span>{annualWan(row.annual)}</span>
              <span>{duration(row.months)}</span>
            </button>
          ))}
          {!results.length && <p role="status">没有找到相关行业，试试其他关键词</p>}
        </div>
      </section>
    </>
  )
}

export function IndustryComparison({ initialIndustryId }: { initialIndustryId?: string }) {
  const [rows, setRows] = useState<ComparisonRow[] | null>(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    api<{ industries: IndustryRecord[] }>('/api/career/industries')
      .then((data) => {
        if (active) setRows(comparisonRows(data.industries))
      })
      .catch(() => {
        if (active) setRows([])
      })
    return () => {
      active = false
    }
  }, [attempt])

  return (
    <PageShell title="所有行业">
      <div className="industry-comparison">
        {rows?.length ? (
          <Comparison key={initialIndustryId} rows={rows} initialIndustryId={initialIndustryId} />
        ) : (
          <div className="industry-comparison__status" role="status">
            {rows ? (
              <>
                暂时无法加载行业数据
                <button
                  type="button"
                  className="s-btn"
                  onClick={() => {
                    setRows(null)
                    retry((n) => n + 1)
                  }}
                >
                  重试
                </button>
              </>
            ) : (
              <>
                <Loader2 size={18} className="feed-pull__spin" aria-hidden />
                正在加载行业数据…
              </>
            )}
          </div>
        )}
      </div>
    </PageShell>
  )
}
