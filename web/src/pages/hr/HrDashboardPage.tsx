import { useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { mockReviewItems, mockUsers } from '../../mock'
import { EmptyState, Toast } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import reviewIcon from '../../assets/figma/review.svg'
import registerIcon from '../../assets/figma/register.svg'
import standardsIcon from '../../assets/figma/standards.svg'
import searchIcon from '../../assets/figma/user-search.svg'
import menuIcon from '../../assets/figma/user-menu.svg'
import alternateMenuIcon from '../../assets/figma/user-menu-alt.svg'
import pmCheck from '../../assets/figma/pm-check.svg'
import styles from './HrDashboard.module.css'

const MAX_PAGE_SIZE = 9

// Figma 01 HR 대시보드
export function HrDashboardPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [pageSize, setPageSize] = useState(MAX_PAGE_SIZE)
  const [offset, setOffset] = useState(0)
  const tableArea = useRef<HTMLDivElement>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const pending = mockReviewItems.filter(r => r.status === 'pending').length
  const q = query.trim()
  const users = q ? mockUsers.filter(u => [u.name, u.team, u.job].some(v => v.includes(q))) : mockUsers
  const pages = Math.max(1, Math.ceil(users.length / pageSize))
  const page = Math.min(pages, Math.floor(offset / pageSize) + 1)
  const first = (page - 1) * pageSize
  const shown = users.slice(first, first + pageSize)
  const goToPage = (value: number) => {
    setOffset((value - 1) * pageSize)
    setMenuFor(null)
  }

  useLayoutEffect(() => {
    const region = tableArea.current
    if (!region) return

    const measure = () => {
      const css = getComputedStyle(region)
      const rowHeight = parseFloat(css.getPropertyValue('--user-row-height'))
      const headerHeight = parseFloat(css.getPropertyValue('--user-header-height'))
      const usableHeight = region.clientHeight - headerHeight
      setPageSize(Math.max(1, Math.min(MAX_PAGE_SIZE, Math.floor(usableHeight / rowHeight))))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(region)
    return () => observer.disconnect()
  }, [])
  const soon = (what: string) => setToast(`${what}은(는) 준비 중입니다.`)

  return (
    <div className={styles.dashboard}>
      <div className={`page-head ${styles.header}`}>
        <div>
          <h1 className="page-title">HR 대시보드</h1>
          <p className="page-sub">HR 관리 작업과 사용자 목록을 확인하세요.</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/career/upload')}>경력 입력</button>
      </div>

      <div className={styles.cards}>
        <button className={`${styles.task} ${styles.taskHot}`} onClick={() => navigate('/hr/review')}>
          <span className="section-title">정규화 검토</span>
          <span className="small">확인 대기 {pending}건</span>
          <span className={styles.arrow}>↗</span>
          <img className={styles.taskIcon} src={reviewIcon} alt="" />
        </button>
        <button className={styles.task} onClick={() => navigate('/hr/standards/new')}>
          <span className="section-title">신규 표준 등록</span>
          <span className="small">표준 엔티티 및 별칭</span>
          <span className={styles.arrow}>↗</span>
          <img className={styles.taskIcon} src={registerIcon} alt="" />
        </button>
        <button className={styles.task} onClick={() => navigate('/hr/standards')}>
          <span className="section-title">표준 목록 관리</span>
          <span className="small">기존 표준과 별칭 검색</span>
          <span className={styles.arrow}>↗</span>
          <img className={styles.taskIcon} src={standardsIcon} alt="" />
        </button>
      </div>

      <section className={`card ${styles.list}`}>
        <div className={styles.listHead}>
          <h2 className="section-title">사용자 목록</h2>
          <label className={styles.search}>
            <img src={searchIcon} alt="" />
            <input
              aria-label="이름, 팀, 직무 검색" placeholder="이름, 팀, 직무 검색"
              value={query} onChange={e => { setQuery(e.target.value); goToPage(1) }}
            />
          </label>
        </div>

        <div ref={tableArea} className={styles.tableScroll}>
          {shown.length === 0 ? <EmptyState /> : (
            <table className="table">
              <colgroup><col /><col /><col /><col /><col /><col /></colgroup>
              <thead>
                <tr><th>이름</th><th>팀</th><th>직무</th><th>직책</th><th>PM 권한</th><th aria-label="메뉴" /></tr>
              </thead>
              <tbody>
                {shown.map(u => (
                  <tr key={u.id}>
                    <td><b>{u.name}</b></td>
                    <td>{u.team}</td>
                    <td>{u.job}</td>
                    <td>{u.title}</td>
                    <td>{u.pm ? <img src={pmCheck} alt="있음" /> : '–'}</td>
                    <td className={styles.menuCell}>
                      <button className={styles.kebab} aria-label={`${u.name} 메뉴`} onClick={() => setMenuFor(menuFor === u.id ? null : u.id)}><img src={u.pm ? alternateMenuIcon : menuIcon} alt="" /></button>
                      {menuFor === u.id && (
                        <div className={styles.menu} onMouseLeave={() => setMenuFor(null)}>
                          {['사용자 정보 수정', u.pm ? 'PM 권한 회수' : 'PM 권한 부여', '사용자 삭제'].map(label => (
                            <button key={label} onClick={() => { setMenuFor(null); soon(label) }}>{label}</button>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.pager}>
          <span className="muted small">
            총 {users.length}명 · {users.length ? first + 1 : 0}-{first + shown.length}
          </span>
          <div className={styles.pages}>
            <button disabled={page === 1} onClick={() => goToPage(page - 1)} aria-label="이전 페이지"><Icon name="angle-left" /></button>
            {pages > 5 ? (
              <select aria-label="사용자 목록 페이지" value={page} onChange={event => goToPage(Number(event.target.value))}>
                {Array.from({ length: pages }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} / {pages}</option>)}
              </select>
            ) : Array.from({ length: pages }, (_, i) => i + 1).map(p => (
              <button key={p} aria-current={p === page ? 'page' : undefined} className={p === page ? styles.current : ''} onClick={() => goToPage(p)}>{p}</button>
            ))}
            <button disabled={page === pages} onClick={() => goToPage(page + 1)} aria-label="다음 페이지"><Icon name="angle-right" /></button>
          </div>
        </div>
      </section>

      {toast && <Toast title={toast} onClose={() => setToast(null)} />}
    </div>
  )
}
