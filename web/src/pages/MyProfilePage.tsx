import { useCallback, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState, RetryState, Toast } from '../components/Feedback'
import { useAuth } from '../contexts/AuthContext'
import { ROLE_LABEL } from '../domain/profile'
import { getCareer, getSubmissionView, type SubmissionView } from '../services/career'
import { getMyTeam } from '../services/users'
import { useServiceQuery } from '../hooks/useServiceQuery'
import { careerStatusLabels, changeCounts, type CareerStatus, hasCareerRows, isApplied, registeredSkillNames, revisionReasonOf, statusOf, submissionEntries, submissionTitle, type CareerRecord } from '../domain/career'
import { DeletionRequests, SubmissionContent } from './career/SubmissionContent'
import styles from './MyProfilePage.module.css'

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '저장 일시 없음'
// 승인 대기 회색 · 보완 요청 노랑 · 승인 완료 초록
const statusBadge: Record<CareerStatus, string> = { pending: 'badge', revision: 'badge badge-recheck', approved: 'badge badge-auto' }

export function MyProfilePage() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const query = useServiceQuery(useCallback(() => getCareer(userId), [userId]))
  const team = useServiceQuery(useCallback(() => getMyTeam(userId), [userId]))
  if (!user) return <Navigate to="/login" replace />
  if (query.loading) return <p role="status">불러오는 중…</p>
  return <MyProfile career={query.data ?? null} team={team.data ?? null} retry={query.refresh} />
}

const joined = (values: (string | undefined)[]) => [...new Set(values.filter(Boolean))].join(' · ') || '–'

function MyProfile({ career: loadedCareer, team, retry }: { career: CareerRecord | null; team: string | null; retry: () => void }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [logoutError, setLogoutError] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [revised, setRevised] = useState(Boolean(location.state?.revised))
  const [params, setParams] = useSearchParams()
  if (!user) return <Navigate to="/login" replace />

  const career = params.get('scenario') === 'history-error' ? null : loadedCareer
  const submissions = career?.submissions ?? []
  const skills = registeredSkillNames(career?.registered)
  // 직무·스킬셋은 팀원이 직접 입력하고 승인되어 등록된 값만 보여 준다.
  const jobs = career?.registered?.jobs ?? []
  const profile = [
    ['직무', joined(jobs.map(row => row.values['직무']))],
    ['직무등급', joined(jobs.map(row => row.values['직무등급']))],
    ['스킬셋 수준', joined(jobs.map(row => [row.values['스킬셋'], row.values['스킬셋 수준']].filter(Boolean).join(' ')))],
  ]

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className="page-title">마이페이지</h1>
        <button type="button" className="btn" disabled={loggingOut} onClick={async () => {
          if (loggingOut) return
          setLoggingOut(true)
          try { await logout(); navigate('/login', { replace: true }) }
          catch { setLogoutError(true) }
          finally { setLoggingOut(false) }
        }}>로그아웃</button>
      </header>
      <div className={styles.columns}>
        <section className={`card ${styles.profile}`}>
          <h2 className="section-title">내 프로필</h2>
          <div className={styles.identity}>
            <span aria-hidden="true" className={styles.initial}>{user.name[0]}</span>
            <strong>{user.name}</strong>
            <p>{ROLE_LABEL[user.role]}</p>
          </div>
          {career && !jobs.length && <EmptyState>아직 등록된 직무·스킬셋이 없어요. 경력 입력에서 제출하고 팀장이 승인하면 여기에 표시돼요.</EmptyState>}
          <dl className={styles.attributes}>
            {[['소속 팀', team ?? '–'], ...(jobs.length ? profile : []), ['보유 기술', skills.join(' · ') || '–']].map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </section>
        <section className={`card ${styles.history}`}>
          <h2 className="section-title">경력 제출 현황</h2>
          {!career ? (
            <div className={styles.retry}><RetryState title="경력 제출 현황 조회에 실패했습니다."
              onRetry={() => { setParams({}, { replace: true }); retry() }} /></div>
          ) : submissions.length ? (
            <ul className={styles.submissions}>
              {submissions.map(item => {
                const status = statusOf(item)
                const { added, deleted } = changeCounts(item) ?? { added: 0, deleted: 0 }
                return (
                  <li key={item.id}>
                    <span className={statusBadge[status]}>{careerStatusLabels[status]}</span>
                    <div>
                      <strong>{submissionTitle(item)}</strong>
                      <span className="small muted">
                        {[added && `추가 ${added}줄`, deleted && `삭제 ${deleted}줄`].filter(Boolean).join(' · ')}
                        {added || deleted ? ' · ' : ''}
                        {status === 'revision' ? `보완 요청 사유 · ${revisionReasonOf(item) || '–'}` : formatDate(item.createdAt)}
                      </span>
                    </div>
                    {status === 'revision' ? (
                      <Link className={`btn btn-primary ${styles.link}`} to={`/career/upload?revision=${item.id}`}>보완하기</Link>
                    ) : (
                      <Link className={`btn ${styles.link}`} to={`/me/submissions/${item.id}${isApplied(item) ? '/saved' : ''}`}>
                        {isApplied(item) || item.kind === 'file' ? '상세 보기' : '제출 내용 보기'}
                      </Link>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : <EmptyState>저장된 경력 제출 내역이 없습니다.</EmptyState>}
        </section>
      </div>
      {logoutError && <Toast title="로그아웃하지 못했습니다." onClose={() => setLogoutError(false)} />}
      {revised && <Toast title="보완 내용을 제출했어요" detail="경력 제출 현황에서 승인 상태를 확인할 수 있어요." ok
        onClose={() => { setRevised(false); navigate('/me', { replace: true, state: null }) }} />}
    </div>
  )
}

export function SubmissionPage({ saved = false }: { saved?: boolean }) {
  const { user } = useAuth()
  const { id = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const userId = user?.id ?? ''
  const query = useServiceQuery(useCallback(() => getSubmissionView(userId, id), [userId, id]))
  if (!user) return <Navigate to="/login" replace />
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (query.error || params.get('scenario') === 'detail-error') return (
    <div className={styles.page}>
      <h1 className="page-title">제출 내용 보기</h1>
      <section className={`card ${styles.retry}`}>
        <RetryState title="경력 제출 내용 조회에 실패했습니다." onRetry={() => { setParams({}, { replace: true }); query.refresh() }} />
      </section>
      <Link className={`btn ${styles.link} ${styles.back}`} to="/me">← 마이페이지</Link>
    </div>
  )
  if (!query.data) return <Navigate to="/me" replace />
  return <SubmissionDetail {...query.data} saved={saved} />
}

function SubmissionDetail({ submission: item, deletions, saved }: SubmissionView & { saved: boolean }) {
  const original = submissionEntries(item)
  const hasContent = hasCareerRows(original)
  const compare = saved && isApplied(item)
  const normalized = item.normalized ?? {}
  const submitted = <>
    {hasContent && <SubmissionContent entries={original} compare={compare ? normalized : undefined} />}
    <DeletionRequests deletions={deletions} applied={isApplied(item)} />
  </>
  return (
    <div className={styles.page}>
      <header>
        <h1 className="page-title">{compare ? '저장된 경력 보기' : '제출 내용 보기'}</h1>
        {!compare && <p className="page-sub">내가 제출한 경력 내용을 확인합니다.</p>}
      </header>
      <div className={styles.summary}>{submissionTitle(item)} · {compare ? '반영 완료' : formatDate(item.createdAt)}</div>
      {compare ? (
        <div className={`${styles.columns} ${styles.comparison}`}>
          <section className={`card ${styles.detail}`}>
            <h2 className="section-title">내가 제출한 내용</h2>
            {hasContent || deletions.length ? submitted : <EmptyState>{item.kind === 'file' ? '파일 원문은 보관하지 않습니다.' : '제출된 경력 항목이 없습니다.'}</EmptyState>}
          </section>
          <section className={`card ${styles.detail}`}>
            <h2 className="section-title">최종 저장된 내용</h2>
            {hasCareerRows(normalized) ? <SubmissionContent entries={normalized} compare={original} /> : <EmptyState>{item.kind === 'file' ? '추출된 경력 항목이 없습니다.' : '저장된 경력 항목이 없습니다.'}</EmptyState>}
          </section>
        </div>
      ) : (
        <section className={`card ${styles.detail}`}>
          {hasContent || deletions.length ? submitted : item.kind === 'file' && (
            <><h2 className="section-title">{item.name}</h2>
              <p className="muted">{(item.size / 1024).toFixed(1)} KB · 파일명과 제출 일시가 이 기기에 저장되었습니다.</p></>
          )}
        </section>
      )}
      <Link className={`btn ${styles.link} ${styles.back}`} to="/me">← 마이페이지</Link>
    </div>
  )
}
