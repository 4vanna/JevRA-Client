import { createContext, useContext, useState } from 'react'
import type { User, UserRole } from '../types'

interface AuthContextType {
  user: User | null
  login: (role: UserRole) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

const MOCK_USERS: Record<UserRole, User> = {
  hr: { id: 'u1', name: 'HR 담당자', role: 'hr' },
  pm: { id: 'u2', name: 'PM', role: 'pm' },
  employee: { id: 'u3', name: '일반 사원', role: 'employee' },
  manager: { id: 'u4', name: '상급자', role: 'manager' },
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const login = (role: UserRole) => setUser(MOCK_USERS[role])
  const logout = () => setUser(null)
  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
