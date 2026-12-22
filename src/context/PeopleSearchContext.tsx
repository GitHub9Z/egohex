'use client'

import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { PeopleSearchContext, type SearchScroll, type SearchSession } from '@/hooks/usePeopleSearch'
import { findPeopleClient } from '@/api/findPeople'
import { searchPostsClient } from '@/api/searchPosts'
import { useAuth } from '@/context/AuthContext'
import type { FindPeopleResponse, SearchTurn } from '@/types/person'

function answer(users: number, posts: number): SearchTurn {
  const text = users && posts ? `为您找到了以下 ${users} 位用户，相关博客 ${posts} 篇。`
    : users ? `为您找到了以下 ${users} 位用户。`
    : posts ? `未找到相关用户，但为您找到相关博客 ${posts} 篇。`
    : '未找到相关用户或博客。'
  return { role: 'assistant', text }
}

/** 在路由外保留最近几次检索。网址只携带随机编号，关键词与人脉资料只留在本标签页内存。 */
export function PeopleSearchProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const owner = useAuth().user?.id
  const [sessions, setSessions] = useState<SearchSession[]>([])
  if (sessions.length && sessions[0]?.owner !== owner) setSessions([])

  function update(id: string, patch: Partial<Pick<SearchSession, 'result' | 'posts' | 'messages' | 'busy'>>) {
    setSessions(prev => prev.map(item => item.id === id ? { ...item, ...patch } : item))
  }

  function loadRelated(entry: SearchSession) {
    const { result, messages } = entry
    const topic = result.searchText ?? result.query
    if (!topic) return
    void searchPostsClient(topic).then(posts => {
      // 人脉先展示。下一轮追问开始后，旧博客响应不覆盖当前对话。
      const hits = posts.slice(0, 8)
      setSessions(prev => prev.map(item => item === entry ? {
        ...item, posts: hits, messages: [...messages.slice(0, -1), answer(result.matchedIds.length, hits.length)],
      } : item))
    }).catch(() => {})
  }

  function open(result: FindPeopleResponse) {
    if (!owner) return
    const id = Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-')
    const messages: SearchTurn[] = result.query ? [{ role: 'user', text: result.query }] : []
    let scroll: SearchScroll | null = null
    const entry: SearchSession = {
      id, owner, result, busy: false, posts: [],
      messages: [...messages, answer(result.matchedIds.length, 0)],
      readScroll: () => scroll,
      saveScroll: value => { scroll = value },
    }
    setSessions(prev => [...prev.slice(-4), entry])
    const url = new URL(window.location.href)
    url.searchParams.set('search', id)
    if (url.pathname === '/app') window.history.pushState(null, '', url)
    else router.push('/app?search=' + id)
    loadRelated(entry)
  }

  async function refine(session: SearchSession, input: string) {
    const query = input.trim()
    if (!query || session.busy || session.owner !== owner) return false
    const messages: SearchTurn[] = [...session.messages, { role: 'user', text: query }]
    update(session.id, { busy: true, messages })
    try {
      // 只延续成功检索的条件，避免聊天记录截断、助手回复或失败重试污染下一轮。
      const prior = session.result.conditions?.join('，') ?? session.result.query
      const result = await findPeopleClient(query, prior ? [{ role: 'user', text: prior }] : [])
      const response: SearchTurn = result.conditions?.length === 0
        ? { role: 'assistant', text: '条件已清空，可以开始新的搜索。' }
        : answer(result.matchedIds.length, 0)
      const entry: SearchSession = {
        ...session, result, posts: [], busy: false, messages: [...messages, response],
      }
      setSessions(prev => prev.map(item => item.id === entry.id ? entry : item))
      loadRelated(entry)
      return true
    } catch (e) {
      update(session.id, {
        busy: false, messages: [...messages, { role: 'assistant', text: e instanceof Error ? e.message : '检索失败' }],
      })
      return false
    }
  }

  return <PeopleSearchContext.Provider value={{ sessions, open, refine }}>{children}</PeopleSearchContext.Provider>
}
