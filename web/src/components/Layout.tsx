import { useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import type { UserRole } from '../types'
import { ROLE_LABEL } from '../domain/profile'
import graphIcon from '../assets/figma/nav-graph.svg'
import homeIcon from '../assets/figma/nav-home.svg'
import evaluationIcon from '../assets/figma/nav-evaluation.svg'
import entryIcon from '../assets/figma/nav-entry.svg'
import logo from '../assets/login-logo.png'
import { readSidebarClosed, saveSidebarClosed } from '../services/preferences'
import { RevisionNotice } from './RevisionNotice'
import { useRevisionNotices } from '../hooks/useRevisionNotices'
import { Toast } from './Feedback'
import { Icon } from './Icon'
import { Menu, MenuButton } from './Menu'
import { ThemeSwitch } from './ThemeSwitch'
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
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const mainRef = useRef<HTMLElement>(null)
  const [closed, setClosed] = useState(readSidebarClosed) // 사이드바 접힘 상태는 이 기기에서만 기억
  // 사이드바는 스크롤 영역이라 메뉴가 잘리지 않도록 화면 기준(fixed)으로 아바타 오른쪽에 연다.
  const [menu, setMenu] = useState<{ anchor: HTMLButtonElement; left: number; bottom: number } | null>(null)
  const menuOpen = menu !== null
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState(false)
  const revisions = useRevisionNotices(user?.id)
  const revisionCount = revisions.current.length
  useLayoutEffect(() => { mainRef.current?.scrollTo(0, 0) }, [pathname])
  if (!user) return <Navigate to="/login" replace />

  async function signOut() {
    if (loggingOut) return
    setLoggingOut(true)
    try { await logout(); navigate('/login', { replace: true }) }
    catch { setLogoutError(true) }
    finally { setLoggingOut(false) }
  }

  function toggle() {
    setClosed(!closed)
    saveSidebarClosed(!closed)
  }

  return (
    <div className={`${styles.root} ${closed ? styles.closed : ''} desktop-workspace`}>
      {/* 상단 바: 창 끌기 영역 + 사이드바 토글 (macOS 는 신호등 버튼 오른쪽) */}
      <div className={styles.topbar}>
        <button type="button" className={styles.toggle} onClick={toggle} aria-expanded={!closed} aria-controls="sidebar" title={closed ? '사이드바 열기' : '사이드바 닫기'} aria-label={closed ? '사이드바 열기' : '사이드바 닫기'}>
          <Icon name="sidebar" size={18} />
        </button>
        <ThemeSwitch />
      </div>
      <aside id="sidebar" className={styles.sidebar} inert={closed}>
        <img className={`${styles.logo} brand-mark`} src={logo} alt="JevRA" />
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
        {/* Figma에 로그아웃 위치가 없어 프로필 아바타 메뉴에 둔다. */}
        <div>
          <button type="button" className={`${styles.avatar} ${pathname.startsWith('/me') ? styles.avatarActive : ''}`}
            title={`${user.name} · 프로필 메뉴${revisionCount ? ` · 보완 요청 ${revisionCount}건` : ''}`}
            aria-label={revisionCount ? `프로필 메뉴 · 보완 요청 ${revisionCount}건` : '프로필 메뉴'} aria-haspopup="menu" aria-expanded={menuOpen}
            onClick={event => {
              const rect = event.currentTarget.getBoundingClientRect()
              setMenu(menu ? null : { anchor: event.currentTarget, left: rect.right + 8, bottom: window.innerHeight - rect.bottom })
            }}>
            <span className={styles.avatarCircle}>{user.name[0]}{revisionCount > 0 && <span className={styles.badge} aria-hidden="true">{revisionCount}</span>}</span>
            <span>{ROLE_LABEL[user.role]}</span>
          </button>
          {menu && <Menu anchor={menu.anchor} position={{ left: menu.left, bottom: menu.bottom }} onClose={() => setMenu(null)} closeOnOutsideEscape>
            <strong>{user.name}</strong>
            <Link role="menuitem" to="/me" onClick={() => setMenu(null)}>
              마이페이지{revisionCount > 0 && <span className={styles.menuBadge} aria-label={`보완 요청 ${revisionCount}건`}>{revisionCount}</span>}
            </Link>
            <MenuButton disabled={loggingOut} onClick={() => void signOut()}>{loggingOut ? '로그아웃 중…' : '로그아웃'}</MenuButton>
          </Menu>}
        </div>
      </aside>
      <main ref={mainRef} className={styles.main}>
        <Outlet />
      </main>
      <RevisionNotice key={user.id} initial={revisions.initial} arrived={revisions.arrived} onCloseArrived={revisions.clearArrived} />
      {logoutError && <Toast title="로그아웃하지 못했습니다." onClose={() => setLogoutError(false)} />}
    </div>
  )
}
