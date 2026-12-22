'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { PhoneAuthPanel } from '@/components/PhoneAuthPanel'
import { track } from '@/lib/analytics'
import { fetchMe, logoutApi } from '@/api/auth'
import { clearStoredToken, loadStoredToken, saveStoredToken } from '@/lib/authStorage'
import type { PhoneAuthResult, UserProfile } from '@/types/auth'

type ProfilePatch = { displayName?: string }

type SignInOptions = {
  /** 登录后由当前页面根据用户状态恢复，留在原页。传 onSuccess 时自动优先恢复操作。 */
  deferWelcome?: boolean
  onSuccess?: (result: PhoneAuthResult) => void
  onCancel?: () => void
}

type AuthContextValue = {
  requestSignIn: (options?: SignInOptions) => void
  authOpen: boolean
  user: UserProfile | null
  loading: boolean
  login: (result: PhoneAuthResult) => void
  logout: () => Promise<void>
  refresh: () => Promise<void>
  updateProfile: (patch: ProfilePatch) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [signIn, setSignIn] = useState<SignInOptions | null>(null)
  const requestSignIn = useCallback((options: SignInOptions = {}) => setSignIn(options), [])
  // 离开当前页面时丢弃它的登录回调。
  useEffect(() => () => setSignIn(null), [pathname])

  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const token = loadStoredToken()
    if (!token) {
      setUser(null)
      return
    }
    try {
      const profile = await fetchMe()
      setUser(profile)
    } catch {
      clearStoredToken()
      setUser(null)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      await refresh()
      if (active) setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [refresh])

  const login = useCallback((result: PhoneAuthResult) => {
    saveStoredToken(result.token, result.expiresAt)
    setUser(result.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutApi()
    } catch {
      /* 本地仍清除 */
    }
    clearStoredToken()
    setUser(null)
  }, [])

  const updateProfile = useCallback(
    (patch: ProfilePatch) => {
      setUser((prev) => (prev ? { ...prev, ...patch } : prev))
    },
    [],
  )

  const value = useMemo(
    () => ({ user, loading, login, logout, refresh, updateProfile, requestSignIn, authOpen: !!signIn }),
    [user, loading, login, logout, refresh, updateProfile, requestSignIn, signIn],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
      {signIn && (
        <PhoneAuthPanel
          onCancel={() => {
            setSignIn(null)
            signIn.onCancel?.()
          }}
          onVerified={(result) => {
            login(result)
            track(result.isNewUser ? 'auth.register' : 'auth.login')
            setSignIn(null)
            if (signIn.onSuccess) {
              signIn.onSuccess(result)
            } else if (result.isNewUser && !signIn.deferWelcome) {
              router.push('/me/pet?tab=tasks&welcome=1')
            }
          }}
        />
      )}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
