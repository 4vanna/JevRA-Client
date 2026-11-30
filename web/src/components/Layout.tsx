import { useLayoutEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { UserRole } from '../types'
import { ROLE_LABEL } from '../domain/profile'
import graphIcon from '../assets/figma/nav-graph.svg'
import homeIcon from '../assets/figma/nav-home.svg'
import evaluationIcon from '../assets/figma/nav-evaluation.svg'
import entryIcon from '../assets/figma/nav-entry.svg'
import logo from '../assets/logo.png'
import { readSidebarClosed, saveSidebarClosed } from '../services/preferences'
import { RevisionNotice } from './RevisionNotice'
import styles from './Layout.module.css'

type Item = { to: string; label: string; icon: string; end?: boolean; match?: (path: string) => boolean }

// Figma 00-2 역할별 사이드바
const NAV: Record<UserRole, Item[]> = {
  hr: [
    { to: '/hr/graph',      label: '인재 분석', icon: graphIcon },
    // 정규화 검토 등 대시보드 하위 화면에서도 '대시보드'를 현재 메뉴로 표시 (Figma 01-1)
    { to: '/hr',            label: '대시보드',  icon: homeIcon, match: p => p.startsWith('/hr') && !p.startsWith('/hr/graph') },
    { to: '/career/upload', label: '경력 입력', icon: entryIcon },
  ],
  pm: [
    { to: '/pm/graph',      label: '인재 분석', icon: graphIcon },
    { to: '/career/upload', label: '경력 입력', icon: entryIcon },
  ],
  employee: [{ to: '/career/upload', label: '경력 입력', icon: entryIcon }],
  manager: [
    { to: '/pm/graph', label: '인재 분석', icon: graphIcon },
    { to: '/career/upload', label: '경력 입력', icon: entryIcon },
    { to: '/manager/review', label: '평가', icon: evaluationIcon, match: path => path.startsWith('/manager/') },
  ],
}


export function Layout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const [closed, setClosed] = useState(readSidebarClosed) // 사이드바 접힘 상태는 이 기기에서만 기억
  useLayoutEffect(() => { mainRef.current?.scrollTo(0, 0) }, [pathname])
  if (!user) return <Navigate to="/login" replace />

  function toggle() {
    setClosed(!closed)
    saveSidebarClosed(!closed)
  }

  return (
    <div className={`${styles.root} ${closed ? styles.closed : ''} desktop-workspace`}>
      {/* 상단 바: 창 끌기 영역 + 사이드바 토글 (macOS 는 신호등 버튼 오른쪽) */}
      <div className={styles.topbar}>
        <button type="button" className={styles.toggle} onClick={toggle} aria-expanded={!closed} aria-controls="sidebar" title={closed ? '사이드바 열기' : '사이드바 닫기'} aria-label={closed ? '사이드바 열기' : '사이드바 닫기'}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="13" rx="3" /><path d="M8 3.5v13" /></svg>
        </button>
      </div>
      <aside id="sidebar" className={styles.sidebar} inert={closed}>
        <img className={styles.logo} src={logo} alt="JevRA" />
        <nav className={styles.nav}>
          {NAV[user.role].map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `${styles.navLink} ${(item.match?.(pathname) ?? isActive) ? styles.active : ''}`}
            >
              <img src={item.icon} alt="" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <NavLink
          to="/me"
          className={styles.avatar}
          title={`${user.name} · 마이페이지`}
          aria-label="마이페이지"
        >
          <span className={styles.avatarCircle}>{user.name[0]}</span>
          <span>{ROLE_LABEL[user.role]}</span>
        </NavLink>
      </aside>
      <main ref={mainRef} className={styles.main}>
        <Outlet />
      </main>
      <RevisionNotice key={user.id} userId={user.id} />
    </div>
  )
}
