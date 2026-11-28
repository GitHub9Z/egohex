const TOKEN_KEY = 'egohex.auth.token'
const EXPIRES_KEY = 'egohex.auth.expires'

export function loadStoredToken(): string | null {
  const token = localStorage.getItem(TOKEN_KEY)
  const exp = localStorage.getItem(EXPIRES_KEY)
  if (!token || !exp) return null
  if (new Date(exp).getTime() < Date.now()) {
    clearStoredToken()
    return null
  }
  return token
}

export function saveStoredToken(token: string, expiresAt: string) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(EXPIRES_KEY, expiresAt)
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(EXPIRES_KEY)
}