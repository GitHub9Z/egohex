import type { HubTab } from '@/types/profileHub'

const DEEP_LINK_KEY = 'egohex.dm.deepLink'
const AFTER_SETUP_KEY = 'egohex.dm.afterSetup'
const AUTH_REQUEST_KEY = 'egohex.auth.request'
const DRAFT_PREFIX = 'egohex.dm.draft.'

const HUB_TABS: HubTab[] = ['card', 'network', 'messages', 'settings']

/** 独立页面（主页、动态、博客）跳回首页时，用 ?hub=xxx 打开「我的身份」对应分页 */
export type DmDeepLink = { hub: HubTab; peer: string | null; edit?: boolean }

export const HUB_DEEPLINK_EVENT = 'egohex-hub-deeplink'

export function captureDmDeepLinkFromUrl(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  const hub = params.get('hub') as HubTab | null
  const wantsAuth = params.get('auth') === '1'
  if (!hub && !wantsAuth) return false
  let captured = false
  if (hub && HUB_TABS.includes(hub)) {
    const payload: DmDeepLink = {
      hub,
      peer: params.get('peer')?.trim() || null,
      ...(params.get('edit') === '1' ? { edit: true } : {}),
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
  window.location.assign(`/?hub=messages&peer=${encodeURIComponent(peerId)}`)
}

export function consumeDmDraft(peerId: string): string | null {
  if (typeof window === 'undefined') return null
  const key = DRAFT_PREFIX + peerId
  const v = sessionStorage.getItem(key)
  sessionStorage.removeItem(key)
  return v
}

export function hubHref(tab: HubTab, opts: { edit?: boolean; peer?: string } = {}): string {
  const q = new URLSearchParams({ hub: tab })
  if (opts.edit) q.set('edit', '1')
  if (opts.peer) q.set('peer', opts.peer)
  return `/?${q}`
}
