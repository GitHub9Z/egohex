'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, ListFilter } from 'lucide-react'
import { getFeedPreferences, updateFeedPreferences, type FeedPreferences } from '@/api/social'
import { industryLabel, industryNode } from '@/data/industryTaxonomy'
import { useToast } from '@/components/Toast'

export function FeedBlacklist() {
  const [open, setOpen] = useState(false)
  const [prefs, setPrefs] = useState<FeedPreferences>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { toast } = useToast()
  useEffect(() => {
    if (!open) return
    let live = true
    void getFeedPreferences()
      .then((result) => {
        if (live) setPrefs(result)
      })
      .catch((e) => {
        if (live) setError(e instanceof Error ? e.message : '加载失败')
      })
    return () => {
      live = false
    }
  }, [open])
  async function restore(id: string, post = false) {
    setBusy(true)
    try {
      setPrefs(await updateFeedPreferences(post ? [] : [id], true, post ? id : undefined))
      window.dispatchEvent(new Event('egohex:restore-feed'))
      toast('已恢复推荐')
    } catch (e) {
      toast(e instanceof Error ? e.message : '恢复失败')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        type="button"
        className="me-app-home__row"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          setOpen(!open)
          setError('')
          setPrefs(undefined)
        }}
      >
        <span className="me-app-home__row-icon">
          <ListFilter size={20} strokeWidth={1.6} />
        </span>
        <span className="me-app-home__row-label">行业黑名单</span>
        <ChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : undefined }} />
      </button>
      {open && (
        <div className="compact-settings__blacklist">
          <p>仅影响博客「全部」中的推荐。</p>
          {error ||
            (!prefs
              ? '加载中…'
              : !prefs.industries.length && !prefs.hiddenPosts.length
                ? '暂无屏蔽内容'
                : null)}
          {prefs?.industries.map((id) => (
            <div key={id}>
              <span>{industryNode(id) ? industryLabel(id) : id}</span>
              <button type="button" disabled={busy} onClick={() => void restore(id)}>
                恢复推荐
              </button>
            </div>
          ))}
          {prefs?.hiddenPosts.map((id) => (
            <div key={id}>
              <a href={'/p/' + encodeURIComponent(id)}>已隐藏的博客 · {id.slice(-6)}</a>
              <button type="button" disabled={busy} onClick={() => void restore(id, true)}>
                恢复推荐
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
