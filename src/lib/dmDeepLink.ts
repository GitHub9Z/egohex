const DEEP_LINK_KEY = 'egohex.dm.deepLink'
const AFTER_SETUP_KEY = 'egohex.dm.afterSetup'

export type DmDeepLink = { hub: 'messages'; peer: string | null }

export function captureDmDeepLinkFromUrl(): void {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  if (params.get('hub') !== 'messages') return
  const peer = params.get('peer')
  const payload: DmDeepLink = { hub: 'messages', peer: peer?.trim() || null }
  sessionStorage.setItem(DEEP_LINK_KEY, JSON.stringify(payload))
  window.history.replaceState({}, '', window.location.pathname)
}

export function readDmDeepLink(): DmDeepLink | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(DEEP_LINK_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DmDeepLink
    if (parsed?.hub !== 'messages') return null
    return { hub: 'messages', peer: parsed.peer ?? null }
  } catch {
    return null
  }
}

export function clearDmDeepLink(): void {
  if (typeof window === 'undefined') return
  sessionStorage.removeItem(DEEP_LINK_KEY)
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