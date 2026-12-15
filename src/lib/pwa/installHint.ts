export const INSTALL_HINT_DISMISS_KEY = 'egohex.pwa.hint.dismissed'
const COOKIE = 'egohex_pwa_hint_dismissed'
const stores = ['localStorage', 'sessionStorage'] as const

/** 下月同日同一时间，遇到短月则取月末。 */
export function nextInstallHintAt(now: number): number {
  const date = new Date(now)
  const day = date.getDate()
  date.setMonth(date.getMonth() + 2, 0)
  date.setDate(Math.min(day, date.getDate()))
  return date.getTime()
}

export function dismissInstallHint(now = Date.now()) {
  const until = nextInstallHintAt(now)
  for (const store of stores) {
    try {
      window[store].setItem(INSTALL_HINT_DISMISS_KEY, String(until))
    } catch { /* 隐私模式下仍尝试其他存储 */ }
  }
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${COOKIE}=${until}; Max-Age=${Math.ceil((until - now) / 1000)}; Path=/; SameSite=Lax${secure}`
  } catch { /* 浏览器可能禁用 Cookie */ }
}

export function isInstallHintDismissed(now = Date.now()): boolean {
  const values: (string | null)[] = []
  for (const store of stores) {
    try {
      values.push(window[store].getItem(INSTALL_HINT_DISMISS_KEY))
    } catch { /* 存储不可用 */ }
  }
  try {
    const cookie = document.cookie.split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`))
    if (cookie) values.push(cookie.slice(COOKIE.length + 1))
  } catch { /* Cookie 不可用 */ }

  const until = Math.max(0, ...values.map(Number).filter(Number.isFinite))
  // 旧版只有永久标记。仅在首次迁移时补上期限，刷新页面不会顺延。
  if (until === 1) {
    dismissInstallHint(now)
    return true
  }
  return until > now
}
