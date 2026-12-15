const TOKEN_KEY = 'egohex.auth.token'
const EXPIRES_KEY = 'egohex.auth.expires'

export function loadStoredToken(): string | null {
  try {
    const token = localStorage.getItem(TOKEN_KEY)
    const exp = localStorage.getItem(EXPIRES_KEY)
    if (!token || !exp) return null
    if (new Date(exp).getTime() < Date.now()) {
      clearStoredToken()
      return null
    }
    return token
  } catch {
    // 禁用网站存储时仍允许匿名浏览。
    return null
  }
}

/** 发送短信前确认浏览器允许读写，避免收码后才发现无法保存登录状态。 */
export function canStoreLogin(): boolean {
  const key = 'egohex.auth.storageCheck'
  try {
    localStorage.setItem(key, '1')
    const readable = localStorage.getItem(key) === '1'
    localStorage.removeItem(key)
    return readable
  } catch {
    return false
  }
}

export function saveStoredToken(token: string, expiresAt: string) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(EXPIRES_KEY, expiresAt)
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(EXPIRES_KEY)
  } catch {
    // 网站存储不可用时仍需完成界面登出。
  }
}