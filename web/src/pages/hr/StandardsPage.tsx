import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { EmptyState, FieldError } from '../../components/Feedback'
import { mockReviewDetails } from '../../mock'
import catalog from '../../mock/standards.json'
import { readRows, storageKey, type Category } from '../../mock/standards'
import styles from './StandardsPage.module.css'

type RegisterCategory = 'company' | 'skillset' | 'project' | 'skill' | 'role'
const categories = Object.keys(catalog) as Category[]
const registrationTypes: RegisterCategory[] = ['company', 'skillset']

const normalize = (value: string) => value.trim().normalize('NFKC').toLowerCase()

function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className={styles.heading}>
      <div>
        <div className="crumb"><Link to="/hr">HR 대시보드</Link> / {title}</div>
        <h1 className="page-title">{title}</h1>
        <p className="page-sub">{subtitle}</p>
      </div>
      <Link className={`btn ${styles.link}`} to="/hr">← HR 대시보드</Link>
    </header>
  )
}

export function StandardsListPage() {
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const active = categories.find(type => type === params.get('type')) ?? 'company'
  const { label, columns, widths } = catalog[active]
  const rows = readRows(active)
  const term = normalize(query)
  const visible = rows.filter(row => row.some(value => normalize(value).includes(term)))

  return (
    <div className={styles.page}>
      <PageHeading title="표준 목록 관리" subtitle="등록된 표준 ID와 유형별 기준 필드를 확인합니다." />
      <nav className={styles.filters} aria-label="표준 유형">
        {categories.map(type => (
          <button key={type} type="button" aria-pressed={active === type}
            className={`btn ${active === type ? 'btn-primary' : ''}`}
            onClick={() => setParams({ type }, { replace: true })}>
            {catalog[type].label}
          </button>
        ))}
      </nav>
      <section className={`card ${styles.list}`}>
        <div className={styles.listHead}>
          <h2 className="section-title">{label} 목록</h2>
          <input className="input" type="search" aria-label="표준 ID 또는 명칭 검색"
            placeholder="표준 ID 또는 명칭 검색" value={query} onChange={event => setQuery(event.target.value)} />
        </div>
        {visible.length ? (
          <div className={styles.tableWrap}>
            <table className={`table ${styles.table}`}>
              <colgroup>{widths.map((width, index) => <col key={columns[index]} style={{ width: `${width / 12.64}%` }} />)}</colgroup>
              <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
              <tbody>
                {visible.map(([id, ...values]) => (
                  <tr key={id}><td>{id}</td>{values.map((value, index) => <td key={columns[index + 1]}>{value || '–'}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState />}
        <footer className={styles.footer}>
          <span>Standard.yml 필드 정리</span>
          <span role="status">{visible.length}개 표시</span>
        </footer>
      </section>
    </div>
  )
}

export function StandardRegisterPage() {
  const [params] = useSearchParams()
  const reviewId = params.get('review') ?? ''
  const review = Object.hasOwn(mockReviewDetails, reviewId) ? mockReviewDetails[reviewId] : undefined
  const [type, setType] = useState<RegisterCategory>(review?.entityType ?? 'company')
  const available = review ? [review.entityType] : registrationTypes
  return (
    <div className={styles.page}>
      <PageHeading title="신규 표준 등록" subtitle="표준 유형을 선택하고 경력 입력에 사용할 값을 등록합니다." />
      <div className={styles.filters} role="group" aria-label="등록 유형">
        {available.map(value => (
          <button key={value} type="button" aria-pressed={type === value}
            className={`btn ${type === value ? 'btn-primary' : ''}`} onClick={() => setType(value)}>
            {catalog[value].label}
          </button>
        ))}
      </div>
      <RegistrationForm key={type} type={type} reviewId={review?.id} original={review?.originalText} />
    </div>
  )
}

function RegistrationForm({ type, reviewId, original }: { type: RegisterCategory; reviewId?: string; original?: string }) {
  const navigate = useNavigate()
  const company = type === 'company'
  const skillset = type === 'skillset'
  const [name, setName] = useState(original ?? '')
  const additional = catalog[type].columns.slice(2)
  const [job, setJob] = useState('')
  const [error, setError] = useState('')
  const rows = readRows(type)
  const groups = [...new Set(rows.map(row => row[4]).filter(Boolean))]
  const similar = rows.find(row => name.trim() && row.slice(1, 4).some(value =>
    value && normalize(value).includes(normalize(name)),
  ))

  function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const fields = company
      ? [value('name'), value('legalName'), value('abbr'), value('group')]
      : skillset ? [value('name'), value('job'), value('scope')]
        : [value('name'), ...additional.map(label => value(label))]
    if (!fields[0] || ((company || skillset) && !fields[1])) {
      setError('이름과 필수 항목을 입력해 주세요.')
      return
    }
    const current = readRows(type)
    if (current.some(row => normalize(row[1]) === normalize(fields[0]))) {
      setError('같은 이름의 표준이 이미 등록되어 있습니다.')
      return
    }
    const prefix = { company: 'C', skillset: 'SS', project: 'P', skill: 'S', role: 'R' }[type]
    const digits = { company: 2, skillset: 2, project: 4, skill: 3, role: 2 }[type]
    const next = Math.max(0, ...current.map(row => Number(row[0].slice(prefix.length)) || 0)) + 1
    const added = current.slice(catalog[type].rows.length)
    const id = `${prefix}${String(next).padStart(digits, '0')}`
    try {
      localStorage.setItem(storageKey(type), JSON.stringify([...added, [id, ...fields]]))
    } catch {
      setError('브라우저에 저장할 수 없습니다. 저장 공간을 확인해 주세요.')
      return
    }
    navigate(reviewId ? `/hr/review/${encodeURIComponent(reviewId)}?standard=${id}` : `/hr/standards?type=${type}`)
  }

  return (
    <div className={styles.registration}>
      <form className={`card ${styles.form}`} onSubmit={register}>
        <h2 className="section-title">{catalog[type].label} 등록</h2>
        <label>{company ? '공식 명칭' : skillset ? '스킬셋 이름' : catalog[type].columns[1]}
          <input className="input" name="name" required value={name} onChange={event => setName(event.target.value)}
            placeholder={company ? '새봄저축은행' : skillset ? 'Data Platform Engineering' : undefined} />
        </label>
        {company ? (
          <>
            <label>법인명<input className="input" name="legalName" required placeholder="새봄저축은행 주식회사" /></label>
            <label>영문 약칭<input className="input" name="abbr" placeholder="SAEBOM SAVINGS BANK" /></label>
            <label>그룹사
              <select className="input" name="group" defaultValue="">
                <option value="">그룹사 선택</option>
                {groups.map(group => <option key={group}>{group}</option>)}
              </select>
            </label>
          </>
        ) : skillset ? (
          <>
            <label>연결 직무
              <select className="input" name="job" value={job} onChange={event => setJob(event.target.value)}>
                <option value="">직무 선택</option>
                {readRows('job').map(([id, label]) => <option key={id}>{label}</option>)}
              </select>
            </label>
            <label>표준 역할 범위<textarea className="input" name="scope" placeholder="데이터 플랫폼 설계·구축·운영" /></label>
          </>
        ) : additional.map(label => <label key={label}>{label}<input className="input" name={label} /></label>)}
        <FieldError>{error}</FieldError>
        <div className={styles.filters}>
          <button className="btn btn-primary" type="submit">등록</button>
          <Link className={`btn ${styles.link}`} to={reviewId ? `/hr/review/${encodeURIComponent(reviewId)}` : '/hr'}>취소</Link>
        </div>
      </form>
      <aside className={`card ${styles.preview}`}>
        <h2 className="section-title">표준 미리보기</h2>
        <div aria-live="polite">
          {company ? (
            <>
              <strong>{similar ? `유사 표준 · ${similar[1]} ${similar[0]}` : '유사 표준'}</strong>
              <p>{similar ? '별도 법인인지 확인한 뒤 등록하세요.' : '공식 명칭을 입력하면 유사한 고객사를 확인할 수 있습니다.'}</p>
            </>
          ) : (
            <>
              <strong>{skillset ? '경력 입력 옵션' : '등록될 표준 엔티티'}</strong>
              {skillset && <p>{job} 선택 시 표시</p>}
              {name.trim() && <span className={styles.previewOption}>{name.trim()}</span>}
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
