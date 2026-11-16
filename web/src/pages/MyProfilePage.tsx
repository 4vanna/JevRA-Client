import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { EmptyState } from '../components/Feedback'
import { useAuth } from '../contexts/AuthContext'
import { profileFields, ROLE_LABEL } from '../mock/profile'
import { groups, sections } from './career/careerFields'
import { loadCareer } from './career/careerRecords'
import styles from './MyProfilePage.module.css'

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '저장 일시 없음'

export function MyProfilePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) return <Navigate to="/login" replace />

  const { entries, submissions } = loadCareer(user.id)
  const [[, team], ...profile] = profileFields(user.role)
  const skills = entries.expertise?.map(entry => entry.values['보유 기술']).filter(Boolean) ?? []

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className="page-title">마이페이지</h1>
        <button type="button" className="btn" onClick={() => { logout(); navigate('/login', { replace: true }) }}>로그아웃</button>
      </header>
      <div className={styles.columns}>
        <section className={`card ${styles.profile}`}>
          <h2 className="section-title">내 프로필</h2>
          <div className={styles.identity}>
            <span aria-hidden="true" className={styles.initial}>{user.name[0]}</span>
            <strong>{user.name}</strong>
            <p>{team} · {ROLE_LABEL[user.role]}</p>
          </div>
          <dl className={styles.attributes}>
            {[...profile, ['보유 기술', [...new Set(skills)].join(' · ') || '–']].map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}
          </dl>
        </section>
        <section className={`card ${styles.history}`}>
          <h2 className="section-title">경력 제출 현황</h2>
          {submissions.length ? (
            <ul className={styles.submissions}>
              {submissions.map(item => (
                <li key={item.id}>
                  <span className="badge">{item.kind === 'direct' ? '저장 완료' : '내역 저장'}</span>
                  <div>
                    <strong>{item.kind === 'direct'
                      ? item.entries.projects?.[0]?.values['프로젝트명'] || '경력 직접 입력'
                      : item.name}</strong>
                    <span className="small muted">{formatDate(item.createdAt)}</span>
                  </div>
                  <Link className={`btn ${styles.link}`} to={`/me/submissions/${item.id}`}>
                    {item.kind === 'direct' ? '제출 내용 보기' : '상세 보기'}
                  </Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState>저장된 경력 제출 내역이 없습니다.</EmptyState>}
        </section>
      </div>
    </div>
  )
}

export function SubmissionPage() {
  const { user } = useAuth()
  const { id } = useParams()
  if (!user) return <Navigate to="/login" replace />
  const item = loadCareer(user.id).submissions.find(submission => submission.id === id)
  if (!item) return <Navigate to="/me" replace />

  return (
    <div className={styles.page}>
      <header>
        <h1 className="page-title">제출 내용 보기</h1>
        <p className="page-sub">내가 제출한 경력 내용을 확인합니다.</p>
      </header>
      <div className={styles.summary}>
        {item.kind === 'direct' ? '직접 입력' : item.name} · {formatDate(item.createdAt)}
      </div>
      <section className={`card ${styles.detail}`}>
        {item.kind === 'file' ? (
          <>
            <h2 className="section-title">{item.name}</h2>
            <p className="muted">{(item.size / 1024).toFixed(1)} KB · 파일명과 제출 일시가 이 기기에 저장되었습니다.</p>
          </>
        ) : groups.map(group => {
          const entries = item.entries[group]
          if (!entries?.length) return null
          return (
            <section key={group}>
              <h2 className="section-title">{sections[group].title}</h2>
              {entries.map(entry => (
                <dl key={entry.id} className={styles.fields}>
                  {sections[group].fields.map(({ name }) => entry.values[name] && (
                    <div key={name}><dt>{name}</dt><dd>{entry.values[name]}</dd></div>
                  ))}
                </dl>
              ))}
            </section>
          )
        })}
      </section>
      <Link className={`btn ${styles.link} ${styles.back}`} to="/me">← 마이페이지</Link>
    </div>
  )
}
