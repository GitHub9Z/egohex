'use client'

import { BriefcaseBusiness, Check, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { industryNode } from '@/data/industryTaxonomy'
import { useBodyScrollLock } from '@/hooks/useBodyScrollLock'
import { useEscapeKey } from '@/hooks/useEscapeKey'
import { fuseIndustryHits, searchIndustries } from './industrySearch'
import './IndustryPickerSheet.css'

export type IndustryPickerOption = {
  industryId: string
  parentId: string | null
  name: string
  path: string[]
  replacementPct: number
  /** 行业树中的原始顺序 */
  order: number
}

type Props = {
  open: boolean
  options: IndustryPickerOption[]
  value: string
  mine: string
  title?: string
  onSelect: (industryId: string) => void
  onClose: () => void
}

const EXIT_MS = 180
const SEMANTIC_DEBOUNCE_MS = 250

const keywordsOf = (industryId: string) => industryNode(industryId)?.keywords ?? []

function highlight(name: string, query: string): ReactNode {
  const lower = name.toLowerCase()
  for (const token of query.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    const at = lower.indexOf(token)
    if (at >= 0) return <>{name.slice(0, at)}<mark>{name.slice(at, at + token.length)}</mark>{name.slice(at + token.length)}</>
  }
  return name
}

export function IndustryPickerSheet({ open, options, value, mine, title = '切换行业', onSelect, onClose }: Props) {
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const [level, setLevel] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [semanticByQuery, setSemanticByQuery] = useState<Record<string, string[]>>({})
  const [semanticEnabled, setSemanticEnabled] = useState(true)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const byId = useMemo(() => new Map(options.map((o) => [o.industryId, o])), [options])
  const children = useMemo(() => {
    const map = new Map<string | null, IndustryPickerOption[]>()
    for (const o of [...options].sort((a, b) => a.order - b.order)) {
      const key = o.parentId && byId.has(o.parentId) ? o.parentId : null
      map.set(key, [...(map.get(key) ?? []), o])
    }
    return map
  }, [options, byId])
  const ancestorsOf = (id: string | null) => {
    const out: string[] = []
    for (let cur = id ? byId.get(id) : undefined; cur?.parentId && byId.has(cur.parentId); cur = byId.get(cur.parentId)) {
      out.unshift(cur.parentId)
    }
    return out
  }

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      setLevel(byId.get(value)?.parentId ?? null)
      setQuery('')
      return
    }
    if (!mounted) return
    setClosing(true)
    const timer = window.setTimeout(() => { setMounted(false); setClosing(false) }, EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [open])

  const trimmed = query.trim()
  const searching = trimmed.length > 0
  const semanticIds = semanticByQuery[trimmed]
  const lexical = useMemo(() => searchIndustries(trimmed, options, keywordsOf), [trimmed, options])
  const results = useMemo(
    () => (semanticIds ? fuseIndustryHits(lexical, semanticIds, (id) => byId.get(id)) : lexical),
    [lexical, semanticIds, byId],
  )
  const pending = searching && semanticEnabled && !semanticIds

  useEffect(() => {
    if (!open || !trimmed || !semanticEnabled || semanticByQuery[trimmed]) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/career/industries/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        const data = (await res.json()) as { mode?: string; hits?: { industryId: string }[] }
        if (res.ok && data.mode !== 'semantic') {
          setSemanticEnabled(false)
          return
        }
        setSemanticByQuery((prev) => ({ ...prev, [trimmed]: (data.hits ?? []).map((hit) => hit.industryId) }))
      } catch {
        if (!controller.signal.aborted) setSemanticByQuery((prev) => ({ ...prev, [trimmed]: [] }))
      }
    }, SEMANTIC_DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, trimmed, semanticEnabled, semanticByQuery])

  useEffect(() => { listRef.current?.scrollTo({ top: 0 }) }, [level, query])

  useBodyScrollLock(open)
  useEscapeKey(open, onClose)

  if (!mounted) return null

  const pick = (id: string) => { onSelect(id); onClose() }
  const currentTrail = new Set([...ancestorsOf(value), value])
  const crumbs = level ? [...ancestorsOf(level), level] : []
  const levelNode = level ? byId.get(level) : undefined
  const rows = children.get(level) ?? []
  const mineNode = byId.get(mine)
  const fallback = byId.get('other')

  return createPortal(
    <div className={`industry-picker${closing ? ' is-closing' : ''}`} onClick={onClose}>
      <div
        className="industry-picker__sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="industry-picker-title"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="industry-picker__grip" aria-hidden />
        <div className="industry-picker__head">
          {level && !searching ? (
            <button type="button" className="industry-picker__icon-btn" onClick={() => setLevel(levelNode?.parentId ?? null)} aria-label="返回上一级">
              <ChevronLeft size={20} aria-hidden />
            </button>
          ) : <span className="industry-picker__icon-btn" aria-hidden />}
          <h2 id="industry-picker-title">{title}</h2>
          <button type="button" className="industry-picker__icon-btn" onClick={onClose} aria-label="关闭">
            <X size={18} aria-hidden />
          </button>
        </div>

        <label className="industry-picker__search">
          <Search size={16} aria-hidden />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter' && results[0]) {
                e.preventDefault()
                pick(results[0].option.industryId)
              } else if (e.key === 'Escape' && query) {
                e.preventDefault()
                setQuery('')
              }
            }}
            placeholder="搜索行业或职位，如 前端、公务员"
            enterKeyHint="search"
            autoComplete="off"
            aria-label="搜索行业"
          />
          {query ? (
            <button
              type="button"
              className="industry-picker__search-clear"
              onClick={() => { setQuery(''); inputRef.current?.focus() }}
              aria-label="清空搜索"
            >
              <X size={14} aria-hidden />
            </button>
          ) : null}
        </label>

        {mineNode && !searching ? (
          <button
            type="button"
            className={`industry-picker__mine${value === mine ? ' is-active' : ''}`}
            onClick={() => pick(mine)}
          >
            <span className="industry-picker__mine-icon"><BriefcaseBusiness size={18} strokeWidth={2} aria-hidden /></span>
            <span className="industry-picker__mine-text">
              <small>我的行业</small>
              <strong>{mineNode.name}</strong>
            </span>
            {value === mine ? <Check size={18} strokeWidth={2.4} aria-label="当前" /> : <span className="industry-picker__mine-go">切换</span>}
          </button>
        ) : null}

        {searching ? (
          <p className="industry-picker__crumbs industry-picker__count" aria-live="polite">
            {results.length >= 30 ? '结果较多，显示前 30 个' : results.length ? `${results.length} 个结果` : pending ? '' : '没有结果'}
            {pending ? <span className="industry-picker__thinking">{results.length ? ' · ' : ''}语义理解中…</span> : null}
          </p>
        ) : (
          <nav className="industry-picker__crumbs" aria-label="行业层级">
            <button type="button" onClick={() => setLevel(null)} aria-current={level === null ? 'page' : undefined}>全部行业</button>
            {crumbs.map((id) => (
              <span key={id}>
                <ChevronRight size={12} aria-hidden />
                <button type="button" onClick={() => setLevel(id)} aria-current={id === level ? 'page' : undefined}>
                  {byId.get(id)?.name}
                </button>
              </span>
            ))}
          </nav>
        )}

        <div className="industry-picker__list" ref={listRef} key={searching ? 'search' : level ?? 'root'}>
          {searching ? (
            results.length ? results.map(({ option, keyword }) => {
              const selected = value === option.industryId
              const detail = [option.path.slice(0, -1).join(' / '), keyword ? `匹配「${keyword}」` : ''].filter(Boolean).join(' · ')
              return (
                <button
                  key={option.industryId}
                  type="button"
                  className={`industry-picker__row${selected ? ' is-selected' : ''}`}
                  onClick={() => pick(option.industryId)}
                  aria-label={option.path.join(' / ')}
                >
                  <span className="industry-picker__hit">
                    <span className="industry-picker__name">
                      {highlight(option.name, query)}
                      {option.industryId === mine ? <em>我的</em> : null}
                    </span>
                    {detail ? <small>{detail}</small> : null}
                  </span>
                  <span className="industry-picker__meta">AI 可替代 {option.replacementPct}%</span>
                  {selected ? <Check size={17} strokeWidth={2.4} className="industry-picker__check" aria-hidden /> : <span className="industry-picker__chevron" aria-hidden />}
                </button>
              )
            }) : pending ? (
              <div className="industry-picker__empty">
                <p>正在理解「{trimmed}」…</p>
              </div>
            ) : (
              <div className="industry-picker__empty">
                <p>没有找到「{trimmed}」，换个说法试试</p>
                {fallback ? (
                  <button type="button" onClick={() => pick(fallback.industryId)}>先归到「{fallback.name}」</button>
                ) : null}
              </div>
            )
          ) : levelNode ? (
            <button
              type="button"
              className={`industry-picker__row industry-picker__row--all${value === levelNode.industryId ? ' is-selected' : ''}`}
              onClick={() => pick(levelNode.industryId)}
            >
              <span className="industry-picker__name">全部「{levelNode.name}」</span>
              <span className="industry-picker__meta">AI 可替代 {levelNode.replacementPct}%</span>
              {value === levelNode.industryId ? <Check size={17} strokeWidth={2.4} className="industry-picker__check" aria-hidden /> : null}
            </button>
          ) : null}
          {searching ? null : rows.map((row) => {
            const sub = children.get(row.industryId)?.length ?? 0
            const selected = value === row.industryId
            const onTrail = !selected && currentTrail.has(row.industryId)
            return (
              <button
                key={row.industryId}
                type="button"
                className={`industry-picker__row${selected ? ' is-selected' : ''}${onTrail ? ' is-trail' : ''}`}
                onClick={() => (sub ? setLevel(row.industryId) : pick(row.industryId))}
                aria-label={sub ? `${row.name}，${sub} 个细分行业` : row.name}
              >
                <span className="industry-picker__name">
                  {row.name}
                  {row.industryId === mine ? <em>我的</em> : null}
                </span>
                <span className="industry-picker__meta">{sub ? `${sub} 个细分` : `AI 可替代 ${row.replacementPct}%`}</span>
                {sub ? (
                  <ChevronRight size={17} className="industry-picker__chevron" aria-hidden />
                ) : selected ? (
                  <Check size={17} strokeWidth={2.4} className="industry-picker__check" aria-hidden />
                ) : <span className="industry-picker__chevron" aria-hidden />}
              </button>
            )
          })}
        </div>
      </div>
    </div>,
    document.body,
  )
}
