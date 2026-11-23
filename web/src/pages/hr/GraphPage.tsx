import { useState, type FormEvent } from 'react'
import { managerReports } from '../../mock/accounts'
import { appliedProjects } from '../career/careerRecords'
import searchIcon from '../../assets/figma/graph-search.svg'
import styles from './GraphPage.module.css'

export function GraphPage() {
  const [query, setQuery] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [showPath, setShowPath] = useState(false)
  const isResults = Boolean(submitted)
  const normalizedQuery = submitted.toLowerCase()
  const terms = normalizedQuery.match(/[a-z0-9]+|[가-힣]+/g) ?? []
  const applied = managerReports.flatMap(person => appliedProjects(person.id).map(({ id, submissionId, values }) => ({
    id: `${submissionId}-${id}`, name: person.name, project: values['프로젝트명'], company: values['고객사'],
    skills: values['프로젝트 사용 기술'], role: values['수행 역할'],
    period: [values['시작일'], values['종료일']].filter(Boolean).join('–') || '기간 없음',
    status: '반영 완료', reference: '저장된 경력 · 프로젝트 수행이력',
  })))
  const matches = applied.filter(candidate => {
    const searchable = [candidate.reference, candidate.status, candidate.project, candidate.company, candidate.skills, candidate.role].join(' ').toLowerCase()
    return normalizedQuery === candidate.name.toLowerCase()
      || terms.some(term => term.length > 1 && searchable.includes(term))
  })
  const candidate = matches.find(row => row.id === selected) ?? matches[0]

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(query.trim())
    setSelected(null)
    setShowPath(false)
  }

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div>
          <h1 className="page-title">인재 관리</h1>
          <p className="page-sub">
            {isResults ? `검색 결과 ${matches.length}명 · 후보를 선택해 참여 근거와 관계 경로를 확인하세요.` : '확정된 인재·프로젝트·고객사·기술 관계를 탐색합니다.'}
          </p>
        </div>
        {isResults && <button className="btn" onClick={() => setSubmitted('')}>전체 그래프</button>}
      </header>

      <form className={styles.search} onSubmit={search}>
        <img src={searchIcon} alt="" />
        <input aria-label="인재 검색" placeholder="고객사·프로젝트·기술·역할로 검색" value={query} onChange={event => setQuery(event.target.value)} />
        <button className="btn btn-primary" type="submit">{isResults ? '검색 결과' : '검색'}</button>
      </form>

      {isResults ? (
        <>
          <div className={styles.results}>
            <section className="card">
              <h2 className="section-title">{matches.length ? `${matches.length}명을 찾았어요` : '검색 결과가 없습니다'}</h2>
              {matches.length > 0 && (
                <>
                  <table className={`table ${styles.resultTable}`}>
                    <thead><tr><th>직원</th><th>참여 이력</th><th>상태</th></tr></thead>
                    <tbody>
                      {matches.map(row => (
                        <tr key={row.id}>
                          <td><button aria-pressed={candidate?.id === row.id} onClick={() => { setSelected(row.id); setShowPath(false) }}>{row.name}</button></td>
                          <td>{[row.project, row.period, row.role, row.skills].filter(Boolean).join(' · ')}</td>
                          <td>{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                </>
              )}
            </section>
            {candidate && (
              <section className={`card ${styles.stack}`}>
                <h2 className="section-title">{candidate.name}가 맞는 이유</h2>
                <div className={styles.field}>{[candidate.name, candidate.project, candidate.company].filter(Boolean).join(' → ')}</div>
                <p>참여 기간 {candidate.period}</p>
                <p>기술 {candidate.skills || '–'} / 역할 {candidate.role || '–'}</p>
                <p>{candidate.reference}</p>
                <button className="btn btn-primary" aria-pressed={showPath} onClick={() => setShowPath(!showPath)}>
                  {showPath ? '강조 해제' : '관계 경로 열기'}
                </button>
                <h3>그래프에서 강조된 관계 경로</h3>
                <p>{[candidate.name, '참여', candidate.project, candidate.company].filter(Boolean).join(' → ')}</p>
                {showPath && <div className={styles.conditions}>
                    {[candidate.name, candidate.project, candidate.company, candidate.skills, candidate.role].filter(Boolean)
                      .map((part, index) => <span className="badge" key={index}>{part}</span>)}
                  </div>}
              </section>
            )}
          </div>
        </>
      ) : (
        <div className={styles.overview}>
          <section className={`card ${styles.stack}`}>
            <h2 className="section-title">인재 분포</h2>
            <p className="muted">집계된 인재 분포가 없습니다.</p>
          </section>
          <section className={`card ${styles.stack}`}>
            <h2 className="section-title">프로젝트 중심 관계 그래프</h2>
            <p className="muted">표시할 관계 데이터가 없습니다.</p>
          </section>
          <section className={`card ${styles.stack}`}>
            <h2 className="section-title">프로젝트 계획</h2>
            <p className="muted">등록된 프로젝트 계획과 추천 결과가 없습니다.</p>
          </section>
        </div>
      )}
    </div>
  )
}
