import { createContext, useContext, useState } from 'react'
import type { User } from '../types'

interface AuthContextType {
  user: User | null
  /** 목업 로그인: 등록된 사번이면 사용자, 아니면 null */
  login: (id: string, password: string) => User | null
  logout: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

// ponytail: 목업 계정(비밀번호 검사 없음). BE 인증 API 연동 시 교체
const MOCK_USERS: Record<string, User> = {
  hr: { id: 'hr', name: '김지원', role: 'hr' },
  pm: { id: 'pm', name: '박서연', role: 'pm' },
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const login = (id: string) => {
    const found = MOCK_USERS[id.trim().toLowerCase()] ?? null
    setUser(found)
    return found
  }
  const logout = () => setUser(null)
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
