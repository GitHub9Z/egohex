import { useEffect, useState } from 'react'
import { api } from '@/api/http'
import type { AtlasData } from '@/types/industryAtlas'

/** 只在本机保存展示顺序和上次读过的行业，不缓存名片或关系。 */
function storageKey(user: string, kind: 'seen' | 'pins') {
  return 'egohex.atlas.' + kind + '.' + user
}

export function readAtlasIds(user: string, kind: 'seen' | 'pins'): string[] | null {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(storageKey(user, kind)) ?? 'null')
    return Array.isArray(ids) && ids.every(id => typeof id === 'string') ? ids : null
  } catch { return null }
}

export function saveAtlasIds(user: string, kind: 'seen' | 'pins', ids: string[]) {
  try {
    localStorage.setItem(storageKey(user, kind), JSON.stringify(ids))
  } catch { /* 禁用存储时仍可使用图鉴 */ }
}

export function useIndustryAtlas(userId: string | undefined, summary = false) {
  const [result, setResult] = useState<(AtlasData & { fresh: string[] }) | null>(null)
  const [errorFor, setErrorFor] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!userId) return
    let latest = 0
    async function load() {
      const version = ++latest
      try {
        const data = await api<AtlasData>('/api/me/atlas' + (summary ? '?summary=1' : ''))
        if (latest !== version || document.hidden) return
        if (data.userId !== userId) throw new Error('Account changed')
        const seen = readAtlasIds(data.userId, 'seen')
        const fresh = seen ? data.unlocked.filter(id => !seen.includes(id)) : []
        if (!summary || !seen) saveAtlasIds(data.userId, 'seen', data.unlocked)
        setResult({ ...data, fresh })
        setErrorFor(undefined)
      } catch {
        if (version === latest) {
          setResult(null)
          setErrorFor(userId)
        }
      }
    }
    function onVisible() {
      if (!document.hidden) void load()
    }
    void load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      latest++
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, summary, attempt])

  return {
    data: result?.userId === userId ? result : null,
    failed: !!userId && errorFor === userId,
    retry: () => { setErrorFor(undefined); setAttempt(n => n + 1) },
  }
}
