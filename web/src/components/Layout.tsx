import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const HR_NAV = [
  { to: '/hr', label: '대시보드', end: true },
  { to: '/hr/graph', label: '인재 그래프' },
]

export function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const navItems = user?.role === 'hr' ? HR_NAV : []

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'sans-serif' }}>
      <aside style={{ width: 200, background: '#1a1a2e', color: '#fff', padding: '24px 0', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <div style={{ padding: '0 20px 24px', fontWeight: 700, fontSize: 18 }}>JevRa</div>
        <nav style={{ flex: 1 }}>
          {navItems.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              style={({ isActive }) => ({
                display: 'block',
                padding: '10px 20px',
                color: isActive ? '#7c8cfb' : '#ccc',
                textDecoration: 'none',
                background: isActive ? 'rgba(124,140,251,0.1)' : 'transparent',
              })}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div style={{ padding: '16px 20px', fontSize: 13, color: '#aaa' }}>
          <div>{user?.name}</div>
          <button
            onClick={() => { logout(); navigate('/login') }}
            style={{ marginTop: 8, background: 'none', border: '1px solid #555', color: '#aaa', padding: '4px 10px', cursor: 'pointer', borderRadius: 4 }}
          >
            로그아웃
          </button>
        </div>
      </aside>
      <main style={{ flex: 1, overflow: 'auto', padding: 24, background: '#f8f9fa' }}>
        <Outlet />
      </main>
    </div>
  )
}
