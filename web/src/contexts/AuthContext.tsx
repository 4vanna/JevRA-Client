import { createContext, useContext, useState } from 'react'
import * as authService from '../services/auth'
import type { User } from '../types'

interface AuthContextType {
  user: User | null
  /** 목업 로그인: 등록된 사번이면 사용자, 아니면 null */
  login: (id: string, password: string) => Promise<User | null>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const login = async (id: string, password: string) => {
    const found = await authService.login(id, password)
    setUser(found)
    return found
  }
  const logout = async () => {
    await authService.logout()
    setUser(null)
  }
  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
