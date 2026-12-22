import type { AdminGamePage, AdminEventRow, AdminLog, AdminOverview, AdminUsersPage, PetMetrics, AdminAction } from '@/types/admin'

export type LogSummary = Pick<AdminLog, 'id' | 'purpose' | 'model' | 'createdAt' | 'durationMs' | 'status'> & { summary: string; totalTokens?: number; httpStatus?: number }
export type Results = {
  overview: AdminOverview
  users: AdminUsersPage
  pets: PetMetrics
  games: AdminGamePage
  events: { events: AdminEventRow[] }
  llm: { logs: LogSummary[]; usage: { count: number; withUsage: number; tokens: number; insufficient: number } }
}
export type Tab = keyof Results
export type Filters = {
  source?: string
  track?: string; q?: string; userId?: string; type?: string; purpose?: string; status?: string
  from?: string; until?: string; sort?: string; page?: string; period?: string; badge?: string; pet?: string
}
export type UserPanel = 'overview' | 'activity' | 'badges' | 'pet'
export type Selection = { kind: 'user'; id: string; panel?: UserPanel } | { kind: 'llm'; id: string } | { kind: 'event'; event: AdminEventRow }
export type RequestAdmin = <T>(path: string, options?: RequestInit) => Promise<T>

const endpoints = { overview: 'overview', users: 'users?limit=12', pets: 'pets', games: 'game-logs', events: 'events?limit=150', llm: 'llm-logs?summary=1&limit=10' }
export function listPath(tab: Tab, filters: Filters) {
  const query = new URLSearchParams()
  if (tab === 'users') query.set('sort', filters.sort || 'active')
  for (const [key, value] of Object.entries(filters)) if (value?.trim()) query.set(key, value.trim())
  return endpoints[tab] + (query.size ? (endpoints[tab].includes('?') ? '&' : '?') + query.toString() : '')
}

export class SessionExpired extends Error {}
export async function readAdmin<T>(token: string, path: string, options?: RequestInit): Promise<T> {
  const result = await fetch('/api/admin/' + path, {
    ...options, cache: 'no-store',
    headers: { ...Object.fromEntries(new Headers(options?.headers)), Authorization: 'Bearer ' + token, ...(options?.body ? { 'Content-Type': 'application/json' } : {}) },
  })
  if (result.status === 401) throw new SessionExpired('运维令牌无效，请重新输入')
  const data = await result.json().catch(() => null)
  if (!result.ok || !data) throw new Error(data?.error || '数据加载失败，请稍后重试')
  return data
}

const dateFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})
export function fmt(iso?: string | null) {
  return iso && Number.isFinite(Date.parse(iso)) ? dateFormat.format(new Date(iso)) : '—'
}
export const count = (n: number) => n.toLocaleString('zh-CN')
export const describe = (error: unknown) => error instanceof Error ? error.message : '请求失败，请稍后重试'
export const statuses = { ok: '成功', error: '失败', empty: '空响应', skipped: '已跳过' }

const actions: Record<string, string> = {
  pageview: '页面访问', 'post.create': '发布博客', 'post.like': '点赞博客', 'post.comment': '评论博客',
  'automation.create': '创建任务', 'automation.update': '更新任务', 'automation.delete': '删除任务',
  'auth.register': '用户注册', 'dm.message': '发送私信', follow: '调整关注',
  'automation.run': '运行任务', 'automation.copy_prompt': '复制任务提示词', 'composer.open_ai_task': '打开 AI 任务',
  'search.submit': '发起搜索', 'profile.view': '查看主页', 'auth.login': '用户登录',
}
export const actionTitle = (type: string) => Object.hasOwn(actions, type) ? actions[type]! : type
const paths: Record<string, string> = {
  '/': '首页', '/app': 'AI 找人', '/feed': '动态', '/me': '我的', '/messages': '消息',
  '/network': '人脉', '/notifications': '通知', '/automations': 'AI 任务', '/me/pet': '我的小喷友', '/me/atlas': '行业图鉴',
  '/stars': '我的火花', '/career': '职业体检', '/industry/all': '所有行业', '/admin': '运营工作台',
}
export function pathTitle(path: string) {
  const url = path.split('?')[0] ?? ''
  return Object.hasOwn(paths, url) ? paths[url]! : (url.startsWith('/p/') ? '博客详情' : url.startsWith('/u/') ? '个人主页' :
    url.startsWith('/industry/events/') ? '行业事件' : path)
}

export function activityTitle(action?: AdminAction | null) {
  if (!action) return '暂无记录'
  if (action.type === 'pageview' && action.path) return '浏览' + pathTitle(action.path)
  return actionTitle(action.type)
}

export function relativeTime(date: string | null, asOf: string) {
  if (!date) return '从未活跃'
  const minutes = Math.floor((Date.parse(asOf) - Date.parse(date)) / 60000)
  if (!Number.isFinite(minutes)) return '—'
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return minutes + ' 分钟前'
  if (minutes < 1440) return Math.floor(minutes / 60) + ' 小时前'
  if (minutes < 10080) return Math.floor(minutes / 1440) + ' 天前'
  return fmt(date)
}
