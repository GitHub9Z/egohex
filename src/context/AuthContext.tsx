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
import { fetchMe, logoutApi } from '@/api/auth'
import { mockUpdateUserProfile } from '@/lib/mockAuth'
import { clearStoredToken, loadStoredToken, saveStoredToken } from '@/lib/authStorage'
import type { UserProfile, VerifySmsResult } from '@/types/auth'

type ProfilePatch = { displayName?: string }

type AuthContextValue = {
  user: UserProfile | null
  loading: boolean
  login: (result: VerifySmsResult) => void
  logout: () => Promise<void>
  refresh: () => Promise<void>
  updateProfile: (patch: ProfilePatch) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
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

  const login = useCallback((result: VerifySmsResult) => {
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
      setUser((prev) => {
        if (!prev) return prev
        if (process.env.NEXT_PUBLIC_AUTH_MOCK !== 'false') {
          const next = mockUpdateUserProfile(prev.id, patch)
          if (next) return next
        }
        return { ...prev, ...patch }
      })
    },
    [],
  )

  const value = useMemo(
    () => ({ user, loading, login, logout, refresh, updateProfile }),
    [user, loading, login, logout, refresh, updateProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}