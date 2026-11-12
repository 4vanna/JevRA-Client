import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { UserRole } from '../types'

const ROLE_LABELS: Record<UserRole, string> = {
  hr: 'HR 담당자',
  pm: 'PM',
  employee: '일반 사원',
  manager: '상급자',
}

const ROLE_HOME: Record<UserRole, string> = {
  hr: '/hr',
  pm: '/login',
  employee: '/login',
  manager: '/login',
}

export function LoginPage() {
  const [role, setRole] = useState<UserRole>('hr')
  const { login } = useAuth()
  const navigate = useNavigate()

  const handleLogin = () => {
    login(role)
    navigate(ROLE_HOME[role])
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#f0f2f5' }}>
      <div style={{ background: '#fff', padding: 40, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.1)', width: 320 }}>
        <h1 style={{ margin: '0 0 24px', fontSize: 24 }}>JevRa 로그인</h1>
        <label style={{ display: 'block', marginBottom: 8, fontSize: 14, color: '#555' }}>역할 선택</label>
        <select
          value={role}
          onChange={e => setRole(e.target.value as UserRole)}
          style={{ width: '100%', padding: '8px 12px', marginBottom: 20, border: '1px solid #ddd', borderRadius: 4, fontSize: 14 }}
        >
          {(Object.entries(ROLE_LABELS) as [UserRole, string][]).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <button
          onClick={handleLogin}
          style={{ width: '100%', padding: '10px', background: '#7c8cfb', color: '#fff', border: 'none', borderRadius: 4, fontSize: 15, cursor: 'pointer' }}
        >
          로그인
        </button>
      </div>
    </div>
  )
}
