import { createContext, useContext, useState } from 'react'
import { loadDirectory } from '../mock/directory'
import { directoryAccountIds, mockAccounts } from '../mock/accounts'
import type { User } from '../types'

interface AuthContextType {
  user: User | null
  /** 목업 로그인: 등록된 사번이면 사용자, 아니면 null */
  login: (id: string, password: string) => User | null
  logout: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const login = (id: string) => {
    const accountId = id.trim().toLowerCase()
    let found = Object.hasOwn(mockAccounts, accountId) ? mockAccounts[accountId] : null
    if (found && (accountId === 'pm' || accountId === 'employee')) {
      const directory = loadDirectory()
      const directoryUser = directory.find(row => row.id === directoryAccountIds[accountId])
      if (directory.length) found = directoryUser ? { ...found, role: directoryUser.pm ? 'pm' : 'employee' } : null
    }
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
