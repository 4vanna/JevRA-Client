import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getReviews } from '../../services/reviews'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import { getProfileFiles } from '../../services/files'
import { fileSummary } from '../../domain/profileFiles'
import searchIcon from '../../assets/figma/user-search.svg'
import menuIcon from '../../assets/figma/user-menu.svg'
import { ROLE_LABEL } from '../../domain/profile'
import { Modal } from '../../components/Modal'
import { getUsers, updateUser } from '../../services/users'
import { UserActionModal, type UserAction } from './UserActionModal'
import styles from './HrDashboard.module.css'

const MAX_PAGE_SIZE = 9

// Figma 01 HR 대시보드
export function HrDashboardPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [pageSize, setPageSize] = useState(MAX_PAGE_SIZE)
  const [offset, setOffset] = useState(0)
  const tableArea = useRef<HTMLDivElement>(null)
  const activeMenu = useRef<HTMLDivElement>(null)
  const activeTrigger = useRef<HTMLButtonElement>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const directoryQuery = useServiceQuery(getUsers)
  const reviewsQuery = useServiceQuery(getReviews)
  const filesQuery = useServiceQuery(getProfileFiles)
  const processing = fileSummary(filesQuery.data ?? [])
  const directory = directoryQuery.data ?? null
  const [editing, setEditing] = useState<{ id: string; action: UserAction } | null>(null)
  const [changed, setChanged] = useState(false)
  const canRead = directory !== null && params.get('scenario') !== 'directory-error'
  const mockUsers = canRead ? directory : []
  const editedUser = directory?.find(user => user.id === editing?.id)

  const pendingReviews = (reviewsQuery.data ?? []).filter(r => r.status === 'pending')
  const pending = pendingReviews.length
  const pendingOccurrences = pendingReviews.reduce((sum, r) => sum + r.occurrenceCount, 0)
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

  useEffect(() => {
    if (menuFor === null) return
    activeMenu.current?.querySelector('button')?.focus()
    function closeOutside(event: PointerEvent) {
      const target = event.target
      if (target instanceof Node && !activeMenu.current?.contains(target) && !activeTrigger.current?.contains(target)) {
        setMenuFor(null)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [menuFor])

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
  function retry() {
    directoryQuery.refresh()
    setParams({}, { replace: true })
  }

  return (
    <div className={styles.dashboard}>
      <div className={`page-head ${styles.header}`}>
        <div>
          <h1 className="page-title">HR 대시보드</h1>
          <p className="page-sub">경력 데이터의 표준을 검토하고 사용자 정보를 관리합니다.</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/career/upload')}>경력 입력</button>
      </div>

      <div className={styles.cards}>
        <button className={`${styles.task} ${styles.taskHot}`} onClick={() => navigate('/hr/review')}>
          <span className={styles.taskTitle}>정규화 검토</span>
          <span className={styles.taskDescription}>{reviewsQuery.loading ? '불러오는 중…' : reviewsQuery.error ? '조회 실패' : `확인 대기 ${pending.toLocaleString('ko-KR')}개 · 발생 ${pendingOccurrences.toLocaleString('ko-KR')}건`}</span>
          <span className={styles.arrow}><Icon name="arrow-up-right" /></span>
        </button>
        <button className={styles.task} onClick={() => navigate('/hr/standards/new')}>
          <span className={styles.taskTitle}>신규 표준 등록</span>
          <span className={styles.taskDescription}>고객사와 스킬셋 등록</span>
          <span className={styles.arrow}><Icon name="arrow-up-right" /></span>
        </button>
        <button className={styles.task} onClick={() => navigate('/hr/standards')}>
          <span className={styles.taskTitle}>표준 목록 관리</span>
          <span className={styles.taskDescription}>유형별 표준과 명칭 검색</span>
          <span className={styles.arrow}><Icon name="arrow-up-right" /></span>
        </button>
        <button className={styles.task} onClick={() => navigate('/hr/processing')}>
          <span className={styles.taskTitle}>경력 처리 현황</span>
          <span className={styles.taskDescription}>{filesQuery.loading ? '불러오는 중…' : filesQuery.error ? '조회 실패 · 열어서 다시 시도' : `처리 중 ${processing.running} · 실패 ${processing.failed}`}</span>
          <span className={styles.arrow}><Icon name="arrow-up-right" /></span>
        </button>
      </div>

      <section className={`card ${styles.list}`}>
        <div className={styles.listHead}>
          <h2 className="section-title">사용자 목록</h2>
          {canRead && <label className={styles.search}>
            <img src={searchIcon} alt="" />
            <input
              aria-label="이름, 팀, 직무 검색" placeholder="이름, 팀, 직무 검색"
              value={query} onChange={e => { setQuery(e.target.value); goToPage(1) }}
            />
          </label>}
        </div>

        <div ref={tableArea} className={styles.tableScroll}>
          {directoryQuery.loading ? <p role="status">불러오는 중…</p> : !canRead ? (
            <RetryState title="사용자 목록 조회에 실패했습니다." onRetry={retry} />
          ) : shown.length === 0 ? <EmptyState /> : (
            <table className="table">
              <colgroup><col /><col /><col /><col /><col /><col /></colgroup>
              <thead>
                <tr><th>이름</th><th>팀</th><th>직무</th><th>직책</th><th>역할</th><th aria-label="메뉴" /></tr>
              </thead>
              <tbody>
                {shown.map(u => (
                  <tr key={u.id}>
                    <td><b>{u.name}</b></td>
                    <td>{u.team}</td>
                    <td>{u.job}</td>
                    <td>{u.title}</td>
                    <td>{ROLE_LABEL[u.role]}</td>
                    <td className={styles.menuCell}
                      onKeyDown={event => {
                        if (menuFor !== u.id || event.key !== 'Escape') return
                        event.preventDefault()
                        event.stopPropagation()
                        setMenuFor(null)
                        activeTrigger.current?.focus()
                      }}>
                      <button ref={menuFor === u.id ? activeTrigger : null} className={styles.kebab} aria-label={`${u.name} 메뉴`} aria-expanded={menuFor === u.id} onClick={() => setMenuFor(menuFor === u.id ? null : u.id)}><img src={menuIcon} alt="" /></button>
                      {menuFor === u.id && (
                        <div ref={activeMenu} className={styles.menu}>
                          {([
                            ['team', '팀 수정'], ['job', '직무 수정'], ['title', '직책 수정'],
                            ['role', '역할 변경'], ['delete', '사용자 삭제'],
                          ] as const).map(([action, label]) => (
                            <button key={action} onClick={() => { setMenuFor(null); setEditing({ id: u.id, action }) }}>{label}</button>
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

        {canRead && <div className={styles.pager}>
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
        </div>}
      </section>

      {editing && editedUser && directory && (
        <UserActionModal key={editing.action} action={editing.action} user={editedUser} choices={directory}
          onClose={() => setEditing(null)} onSave={async value => {
            if ((params.get('scenario') === 'team-save-error' && editing.action === 'team')
              || (params.get('scenario') === 'role-save-error' && editing.action === 'role')) {
              setParams({}, { replace: true })
              throw new Error('Demo directory failure')
            }
            await updateUser(editedUser, value)
            directoryQuery.refresh()
            setEditing(null)
            setChanged(true)
          }} />
      )}
      {changed && (
        <Modal title="변경 완료" onClose={() => setChanged(false)}>
          <p>사용자 목록에서 변경 내용을 확인할 수 있습니다.</p>
          <div className={styles.modalActions}><button className="btn btn-primary" onClick={() => setChanged(false)}>확인</button></div>
        </Modal>
      )}
    </div>
  )
}
