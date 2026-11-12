import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { UserRole } from '../types'
import styles from './Layout.module.css'

const NAV: Record<UserRole, { to: string; label: string; end?: boolean }[]> = {
  hr: [
    { to: '/hr',       label: '대시보드',   end: true },
    { to: '/hr/graph', label: '인재 그래프' },
  ],
  pm: [
    { to: '/pm',       label: '인재 추천',  end: true },
    { to: '/pm/graph', label: '그래프 탐색' },
  ],
  employee: [],
  manager:  [],
}

const ROLE_LABEL: Record<UserRole, string> = {
  hr: 'HR 담당자', pm: 'PM', employee: '일반 사원', manager: '상급자',
}

export function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const navItems = user ? NAV[user.role] : []

  return (
    <div className={styles.root}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>JevRa</div>
        <nav className={styles.nav}>
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.foot}>
          <div className={styles.footUser}>{user?.name}</div>
          <div className={styles.footRole}>{user ? ROLE_LABEL[user.role] : ''}</div>
          <button className={styles.logoutBtn} onClick={() => { logout(); navigate('/login') }}>
            로그아웃
          </button>
        </div>
      </aside>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}
