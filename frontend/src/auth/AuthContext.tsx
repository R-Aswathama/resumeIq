import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { clearOtherAccountsJobContexts } from '../analysisJdStorage'
import type { ReactNode } from 'react'
import {
  beginSignIn,
  deleteAccount,
  getAuthStatus,
  getCurrentUser,
  signOut,
} from '../api/client'
import type { AuthStatus, AuthenticatedUser } from '../api/client'

interface AuthContextValue {
  user: AuthenticatedUser | null
  status: AuthStatus | null
  sessionCheckFailed: boolean
  loading: boolean
  refresh: () => Promise<void>
  signIn: (nextPath: string) => void
  logout: () => Promise<void>
  deleteAccount: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null)
  const [status, setStatus] = useState<AuthStatus | null>(null)
  const [sessionCheckFailed, setSessionCheckFailed] = useState(false)
  const [loading, setLoading] = useState(true)

  const authGeneration = useRef(0)

  async function refresh() {
    const generation = ++authGeneration.current
    if (!status) setLoading(true)
    else setSessionCheckFailed(false)
    try {
      const nextStatus = await getAuthStatus()
      const nextUser = nextStatus.sign_in_available ? await getCurrentUser() : null
      if (generation !== authGeneration.current) return
      clearOtherAccountsJobContexts(nextUser?.id)
      setStatus(nextStatus)
      setUser(nextUser)
      setSessionCheckFailed(false)
    } catch {
      if (generation === authGeneration.current) setSessionCheckFailed(true)
    } finally {
      if (generation === authGeneration.current) setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
    return () => { authGeneration.current++ }
  }, [])

  function signIn(nextPath: string) {
    beginSignIn(nextPath)
  }

  function clearSession() {
    authGeneration.current++
    clearOtherAccountsJobContexts(null)
    setUser(null)
    setSessionCheckFailed(false)
    setLoading(false)
  }

  async function logout() {
    await signOut()
    clearSession()
  }

  async function deleteCurrentAccount() {
    await deleteAccount()
    clearSession()
  }

  return (
    <AuthContext.Provider value={{ user, status, loading, sessionCheckFailed, refresh, signIn, logout, deleteAccount: deleteCurrentAccount }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}