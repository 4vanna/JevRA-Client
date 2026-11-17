import { useState, type FormEvent } from 'react'
import { managerReports } from '../../mock/accounts'
import { appliedProjects } from '../career/careerRecords'
import searchIcon from '../../assets/figma/graph-search.svg'
import styles from './GraphPage.module.css'

const example = '한빛은행 차세대 구축에서 Spring으로 백엔드 개발을 한 직원 찾아줘'
const conditions = ['고객사 · 한빛은행 C01', '프로젝트 · 차세대 구축', '기술 · Spring', '역할 · 백엔드', '같은 참여 이력 안에서']
const sampleCandidates = [
  { name: '직원 A', period: '2024.01–06', status: '자동 확정', source: 'V0001' },
  { name: '직원 B', period: '2024.04–09', status: '자동 확정', source: 'V0002' },
  { name: '직원 E', period: '2025.01–03', status: 'HR 확정', source: 'V0005' },
]
const distribution = ['직군 · 직무별', '개발 5,120', 'Backend 1,860', 'Frontend 1,420', 'AI·데이터 2,310', '클라우드·인프라 1,050', '전체 14,289']
const plan = ['SKT 에이닷 비즈 고도화 2차', '고객사  SK텔레콤 · 통신', '기간  2026.12–2027.05', '확정 2 / 5']

const assets = import.meta.glob<string>('../../assets/figma/*-{ring,line}.svg', { eager: true, query: '?url', import: 'default' })
const rings = ['outer-ring', 'middle-ring', 'inner-ring']
const spokes = [
  { asset: 'backend-line', name: 'Backend', x: -188, y: -93 },
  { asset: 'ml-line', name: 'ML·LLM', x: 0, y: -141 },
  { asset: 'frontend-line', name: 'Frontend', x: 188, y: -92 },
  { asset: 'data-line', name: 'Data Engineering', x: 188, y: 84 },
  { asset: 'candidate-line', name: '프로젝트 후보', x: 0, y: 141 },
  { asset: 'company-line', name: '고객사', x: -188, y: 84 },
]

function RelationGraph({ compact = false, emphasized = false }: { compact?: boolean; emphasized?: boolean }) {
  const scale = compact ? 0.65 : 1
  const asset = (name: string) => assets[`../../assets/figma/${compact ? 'result-' : ''}${name}.svg`]
  return (
    <div className={compact ? styles.compactCanvas : styles.canvas} role="img" aria-label="비즈 고도화 2차를 중심으로 연결된 직무, 고객사, 프로젝트 후보">
      <div className={`${styles.diagram} ${emphasized ? styles.emphasized : ''}`}>
        {rings.map(name => <img className={styles.ring} key={name} src={asset(name)} alt="" />)}
        {spokes.map(({ asset: name, x, y }) => (
          <img className={styles.spoke} key={name} src={asset(name)} alt=""
            style={{ left: x * scale / 2, top: y * scale / 2, rotate: `${Math.atan2(y, x) * 180 / Math.PI}deg` }} />
        ))}
        {spokes.map(({ name, x, y }) => (
          <span className={styles.node} key={name} style={{ left: x * scale, top: y * scale }}>{name}</span>
        ))}
        <span className={`${styles.node} ${styles.centerNode}`}>비즈 고도화 2차</span>
      </div>
    </div>
  )
}

export function GraphPage() {
  const [query, setQuery] = useState(example)
  const [submitted, setSubmitted] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [showPath, setShowPath] = useState(false)
  const isResults = Boolean(submitted)
  const normalizedQuery = submitted.toLowerCase()
  const terms = normalizedQuery.match(/[a-z0-9]+|[가-힣]+/g) ?? []
  const demo = sampleCandidates.map(row => ({
    ...row, id: row.source, project: '차세대 구축', company: '한빛은행', skills: 'Spring · Java',
    role: '백엔드 개발', reference: `${row.source}_경력기술서.docx · 경력 섹션 1행`, sample: true,
  }))
  const applied = managerReports.flatMap(person => appliedProjects(person.id).map(({ id, submissionId, values }) => ({
    id: `${submissionId}-${id}`, name: person.name, project: values['프로젝트명'], company: values['고객사'],
    skills: values['프로젝트 사용 기술'], role: values['수행 역할'],
    period: [values['시작일'], values['종료일']].filter(Boolean).join('–') || '기간 없음',
    status: '반영 완료', reference: '저장된 경력 · 프로젝트 수행이력', sample: false,
  })))
  const matches = [...demo, ...applied].filter(candidate => {
    const searchable = [candidate.reference, candidate.status, candidate.project, candidate.company, candidate.skills, candidate.role].join(' ').toLowerCase()
    return normalizedQuery === candidate.name.toLowerCase()
      || terms.some(term => term.length > 1 && searchable.includes(term))
  })
  const candidate = matches.find(row => row.id === selected) ?? matches.find(row => !row.sample) ?? matches[1] ?? matches[0]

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
        <input aria-label="인재 검색" value={query} onChange={event => setQuery(event.target.value)} />
        <button className="btn btn-primary" type="submit">{isResults ? '검색 결과' : '검색'}</button>
      </form>

      {isResults ? (
        <>
          {submitted === example && <div className={styles.conditions}>{conditions.map(item => <span className="badge" key={item}>{item}</span>)}</div>}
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
                          <td>{[row.sample ? 'P0001' : row.project, row.period, row.role, row.skills].filter(Boolean).join(' · ')}</td>
                          <td>{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {submitted === example && <>
                    <h3>제외 이유</h3>
                    <p>직원 C · 한빛카드는 별도 법인입니다.</p>
                    <p>직원 G · 미확정 이력은 결과에 포함되지 않았습니다.</p>
                  </>}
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
                {candidate.sample ? <RelationGraph compact emphasized={showPath} /> :
                  showPath && <div className={styles.conditions}>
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
            {distribution.map(item => <div className={styles.field} key={item}>{item}</div>)}
          </section>
          <section className={`card ${styles.stack}`}>
            <h2 className="section-title">프로젝트 중심 관계 그래프</h2>
            <RelationGraph />
          </section>
          <section className={`card ${styles.stack}`}>
            <h2 className="section-title">프로젝트 계획</h2>
            {plan.map(item => <div className={styles.field} key={item}>{item}</div>)}
            <h3>상위 매칭 후보</h3>
            <p>박서연 · ML·LLM · 92</p>
            <p>이도현 · Backend · 88</p>
            <p>정하윤 · Data Engineering · 85</p>
          </section>
        </div>
      )}
    </div>
  )
}
