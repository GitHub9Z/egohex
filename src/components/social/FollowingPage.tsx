'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import { fetchFollowList } from '@/api/social'
import { fetchFollowingIndustries, setIndustryFollow } from '@/api/industry'
import { AvatarImage } from '@/components/AvatarImage'
import { PageShell } from './PageShell'
import { useAuth } from '@/context/AuthContext'
import type { Person } from '@/types/person'

type IndustryRow = { industryId: string; name: string; path: string[]; months: number; replacementPct: number }

export function FollowingPage() {
  const { user, loading: authLoading } = useAuth()
  const [people, setPeople] = useState<Person[]>([])
  const [industries, setIndustries] = useState<IndustryRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (authLoading) return
    if (!user) { setPeople([]); setIndustries([]); setLoading(false); return }
    let active = true
    setLoading(true)
    void Promise.all([
      fetchFollowList(user.id, 'following').catch((): Person[] => []),
      fetchFollowingIndustries().catch((): string[] => []),
      api<{ industries: IndustryRow[] }>('/api/career/industries').catch(() => ({ industries: [] })),
    ]).then(([followed, ids, all]) => {
      if (!active) return
      setPeople(followed)
      setIndustries(all.industries.filter((i) => ids.includes(i.industryId)))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user, authLoading])

  const unfollow = async (id: string) => {
    await setIndustryFollow(id, false).catch(() => {})
    setIndustries((list) => list.filter((i) => i.industryId !== id))
  }

  return (
    <PageShell title="关注列表" paper>
      <div className="following-page">
        <section>
          <h2>关注的行业 <span>{industries.length}</span></h2>
          {loading ? <p className="s-empty">加载中…</p> : industries.length === 0 ? (
            <p className="following-page__empty">还没有关注行业，在行业页顶部点击「关注行业」。</p>
          ) : (
            <ul className="following-industries">
              {industries.map((item) => (
                <li key={item.industryId}>
                  <Link href={`/feed?mode=industry&industryId=${encodeURIComponent(item.industryId)}`} className="following-industry__main">
                    <strong>{item.name}</strong>
                    <span>{item.path.join(' / ')}</span>
                    <small>基准续航 {Math.round(item.months / 12 * 10) / 10} 年 · AI 替代 {item.replacementPct}%</small>
                  </Link>
                  <button type="button" onClick={() => void unfollow(item.industryId)}>取消关注</button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2>关注的人 <span>{people.length}</span></h2>
          {loading ? null : people.length === 0 ? (
            <p className="following-page__empty">还没有关注的人。</p>
          ) : (
            <ul className="following-people">
              {people.map((person) => (
                <li key={person.id}>
                  <Link href={`/u/${person.id}`}>
                    <AvatarImage src={person.image} alt="" className="following-people__avatar" />
                    <span><strong>{person.name}</strong><small>{person.role || person.bio || '同行'}</small></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageShell>
  )
}
