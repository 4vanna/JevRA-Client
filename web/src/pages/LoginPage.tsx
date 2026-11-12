import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { UserRole } from '../types'
import styles from './LoginPage.module.css'

type Option = { role: UserRole; label: string; home: string; wip?: boolean }

const OPTIONS: Option[] = [
  { role: 'hr',       label: 'HR',      home: '/hr' },
  { role: 'pm',       label: 'PM',      home: '/pm' },
  { role: 'employee', label: '일반사원', home: '', wip: true },
]

export function LoginPage() {
  const [role, setRole] = useState<UserRole>('hr')
  const { login } = useAuth()
  const navigate = useNavigate()

  const selected = OPTIONS.find(o => o.role === role)!

  const handleLogin = () => {
    if (selected.wip) return
    login(role)
    navigate(selected.home)
  }

  return (
    <div className={styles.root}>
      <div className={styles.logo}>JevRa</div>
      <div className={styles.card}>
        <h1 className={styles.title}>로그인</h1>
        <p className={styles.subtitle}>인재 관계 그래프 플랫폼</p>

        <p className={styles.label}>역할 선택</p>
        <div className={styles.seg}>
          {OPTIONS.map(o => (
            <button
              key={o.role}
              className={`${styles.segBtn} ${role === o.role ? styles.segBtnActive : ''}`}
              onClick={() => setRole(o.role)}
            >
              {o.label}
            </button>
          ))}
        </div>

        <button
          className={`${styles.loginBtn} ${selected.wip ? styles.loginBtnDisabled : ''}`}
          onClick={handleLogin}
        >
          로그인
        </button>

        {selected.wip && (
          <p className={styles.wip}>일반사원 · 상급자 화면은 추후 제공 예정입니다</p>
        )}
      </div>
    </div>
  )
}
