import { LoadingState } from '../components/Feedback'
import { createContext, useContext, useEffect, useState } from 'react'
import * as authService from '../services/auth'
import { startAutoLogout, type AutoLogoutReason } from '../services/autoLogout'
import type { User } from '../types'
import { Watermark } from '../components/Watermark'

interface AuthContextType {
  user: User | null
  /** 실패하면 ApiError 또는 NetworkError를 던진다. */
  login: (email: string, password: string) => Promise<User>
  /** Slack 이 돌려보낸 콜백 주소로 로그인. 실패하면 ApiError 또는 NetworkError */
  loginWithSlack: (callbackUrl: string) => Promise<User>
  logout: () => Promise<void>
  /** 자동 로그아웃했다면 그 이유. 로그인 화면에서 안내하고, 다시 로그인하면 지운다. */
  autoLogout: AutoLogoutReason | null
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  // 새로고침했을 때 로그인을 확인하기 전에 로그인 화면으로 보내지 않는다.
  const [restoring, setRestoring] = useState(authService.hasSession)

  const [autoLogout, setAutoLogout] = useState<AutoLogoutReason | null>(null)

  useEffect(() => authService.onSessionExpired(() => setUser(null)), [])

  // 로그인한 동안만 미사용·절전·화면 잠금을 감시한다 (#107). 서버 로그아웃이 실패해도 이 기기에서는 끝낸다.
  const signedIn = user !== null
  useEffect(() => {
    if (!signedIn) return
    return startAutoLogout(reason => {
      setAutoLogout(reason)
      setUser(null)
      void authService.logout()
    })
  }, [signedIn])

  useEffect(() => {
    if (!authService.hasSession()) return
    let ignore = false
    authService.getMe()
      .then(found => { if (!ignore) setUser(found) }, () => { /* 확인하지 못하면 로그인 화면으로 */ })
      .finally(() => { if (!ignore) setRestoring(false) })
    return () => { ignore = true }
  }, [])

  const login = async (email: string, password: string) => {
    const found = await authService.login(email, password)
    setAutoLogout(null)
    setUser(found)
    return found
  }
  const loginWithSlack = async (callbackUrl: string) => {
    const found = await authService.loginWithSlack(callbackUrl)
    setAutoLogout(null)
    setUser(found)
    return found
  }
  const logout = async () => {
    await authService.logout()
    setUser(null)
  }
  return (
    <AuthContext.Provider value={{ user, login, loginWithSlack, logout, autoLogout }}>
      {restoring ? <LoadingState>로그인 상태를 확인하는 중…</LoadingState> : children}
      <Watermark />
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
