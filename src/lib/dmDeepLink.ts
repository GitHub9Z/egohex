import { isH5Viewport } from '@/lib/h5Nav'
import type { HubTab } from '@/types/profileHub'

const DEEP_LINK_KEY = 'egohex.dm.deepLink'
const AFTER_SETUP_KEY = 'egohex.dm.afterSetup'
const AUTH_REQUEST_KEY = 'egohex.auth.request'
const DRAFT_PREFIX = 'egohex.dm.draft.'

const HUB_TABS: HubTab[] = ['card', 'network', 'messages', 'settings']

const PROFILE_SETUP_KEY = 'egohex.profile.setupRequired'

function preferHubRoutes(): boolean {
  return isH5Viewport()
}

export function queueProfileSetup(): void {
  if (typeof window === 'undefined') return
  sessionStorage.setItem(PROFILE_SETUP_KEY, '1')
}

export function consumeProfileSetup(): boolean {
  if (typeof window === 'undefined') return false
  const v = sessionStorage.getItem(PROFILE_SETUP_KEY) === '1'
  sessionStorage.removeItem(PROFILE_SETUP_KEY)
  return v
}

export function peekProfileSetup(): boolean {
  if (typeof window === 'undefined') return false
  return sessionStorage.getItem(PROFILE_SETUP_KEY) === '1'
}

export function hubPath(tab: HubTab, opts: { edit?: boolean; peer?: string } = {}): string {
  if (tab === 'network') return '/network'
  if (tab === 'messages') {
    const q = new URLSearchParams()
    if (opts.peer) q.set('peer', opts.peer)
    const s = q.toString()
    return s ? `/messages?${s}` : '/messages'
  }
  if (tab === 'settings') return '/me?tab=settings'
  if (opts.edit) return '/me?edit=1'
  return '/me'
}

/** 独立页面（主页、动态、博客）跳回首页时，用 ?hub=xxx 打开「我的身份」对应分页 */
export type DmDeepLink = { hub: HubTab; peer: string | null; edit?: boolean }

export const HUB_DEEPLINK_EVENT = 'egohex-hub-deeplink'

/** H5 底栏高亮：首页 Hub 打开时对应 Tab 选中 */
export const H5_HUB_STATE_EVENT = 'egohex-h5-hub-state'

export function emitH5HubState(state: { open: boolean; tab: HubTab }): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(H5_HUB_STATE_EVENT, { detail: state }))
}

export function captureDmDeepLinkFromUrl(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  const hub = params.get('hub') as HubTab | null
  const wantsAuth = params.get('auth') === '1'
  if (!hub && !wantsAuth) return false
  let captured = false
  const peer = params.get('peer')?.trim() || null
  const edit = params.get('edit') === '1'

  if (hub && HUB_TABS.includes(hub)) {
    if (preferHubRoutes()) {
      const next = hubPath(hub, { peer: peer ?? undefined, edit })
      if (wantsAuth) sessionStorage.setItem(AUTH_REQUEST_KEY, '1')
      window.history.replaceState({}, '', next)
      if (wantsAuth) window.dispatchEvent(new Event(HUB_DEEPLINK_EVENT))
      return true
    }
    const payload: DmDeepLink = {
      hub,
      peer,
      ...(edit ? { edit: true } : {}),
    }
    sessionStorage.setItem(DEEP_LINK_KEY, JSON.stringify(payload))
    captured = true
  }
  if (wantsAuth) {
    sessionStorage.setItem(AUTH_REQUEST_KEY, '1')
    captured = true
  }
  window.history.replaceState({}, '', window.location.pathname)
  if (captured) window.dispatchEvent(new Event(HUB_DEEPLINK_EVENT))
  return captured
}

export function readDmDeepLink(): DmDeepLink | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(DEEP_LINK_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DmDeepLink
    if (!HUB_TABS.includes(parsed?.hub)) return null
    return { hub: parsed.hub, peer: parsed.peer ?? null, edit: Boolean(parsed.edit) }
  } catch {
    return null
  }
}

export function clearDmDeepLink(): void {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(DEEP_LINK_KEY)
}

export function consumeAuthRequest(): boolean {
  if (typeof window === 'undefined') return false
  const v = sessionStorage.getItem(AUTH_REQUEST_KEY) === '1'
  sessionStorage.removeItem(AUTH_REQUEST_KEY)
  return v
}

export function queueMessagesAfterSetup(peerId: string | null): void {
  if (typeof window === 'undefined') return
  if (!peerId) return
  sessionStorage.setItem(AFTER_SETUP_KEY, peerId)
}

export function consumeMessagesAfterSetup(): string | null {
  if (typeof window === 'undefined') return null
  const peer = sessionStorage.getItem(AFTER_SETUP_KEY)
  sessionStorage.removeItem(AFTER_SETUP_KEY)
  return peer?.trim() || null
}

/** 从博客「咨询/应征」等入口打开私信，可带一段预填文字 */
export function openDmWith(peerId: string, draft?: string): void {
  if (typeof window === 'undefined') return
  if (draft) sessionStorage.setItem(DRAFT_PREFIX + peerId, draft)
  window.location.assign(
    preferHubRoutes()
      ? hubPath('messages', { peer: peerId })
      : `/app?hub=messages&peer=${encodeURIComponent(peerId)}`,
  )
}

export function consumeDmDraft(peerId: string): string | null {
  if (typeof window === 'undefined') return null
  const key = DRAFT_PREFIX + peerId
  const v = sessionStorage.getItem(key)
  sessionStorage.removeItem(key)
  return v
}

/** 桌面首页仍可用 ?hub= 打开抽屉；H5 与各独立页用 hubPath */
export function hubHref(tab: HubTab, opts: { edit?: boolean; peer?: string } = {}): string {
  if (preferHubRoutes()) return hubPath(tab, opts)
  const q = new URLSearchParams({ hub: tab })
  if (opts.edit) q.set('edit', '1')
  if (opts.peer) q.set('peer', opts.peer)
  return `/app?${q}`
}
