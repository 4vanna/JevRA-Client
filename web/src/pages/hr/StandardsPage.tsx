import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { normalizeStandardText } from '../../domain/standardText'
import { EmptyState, FieldError, RetryState } from '../../components/Feedback'
import { getReview } from '../../services/reviews'
import { standardDefinitions as catalog, type Category, type RegisterCategory } from '../../config/standards'
import { canRegisterStandard, getStandards, createStandard } from '../../services/standards'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import styles from './StandardsPage.module.css'

const categories = Object.keys(catalog) as Category[]
const registrationTypes: RegisterCategory[] = ['company', 'skillset']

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
  const queryResult = useServiceQuery(useCallback(() => getStandards(active), [active]))
  const rows = queryResult.data ?? []
  const term = normalizeStandardText(query)
  const visible = rows.filter(row => row.some(value => normalizeStandardText(value).includes(term)))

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
        {queryResult.loading ? <p role="status">불러오는 중…</p> : queryResult.error ? <RetryState title="표준 목록을 불러오지 못했습니다." onRetry={queryResult.refresh} /> : visible.length ? (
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
  const query = useServiceQuery(useCallback(() => reviewId ? getReview(reviewId) : Promise.resolve(null), [reviewId]))
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (query.error) return <RetryState title="검토 항목을 불러오지 못했습니다." onRetry={query.refresh} />
  return <StandardRegister key={reviewId} review={query.data ?? null} />
}

function StandardRegister({ review }: { review: Awaited<ReturnType<typeof getReview>> }) {
  // 검토에서 넘어왔으면 그 유형만 등록한다. 등록할 칸이 없는 유형(프로젝트·보유기술·자격증)은 기존 표준 연결만 할 수 있다.
  const reviewType = review && canRegisterStandard(review.entityType) ? review.entityType : null
  const [type, setType] = useState<RegisterCategory>(reviewType ?? 'company')
  // 저장 중에 유형을 바꾸면 저장이 끝난 뒤 이동하면서 새로 쓰던 내용이 사라진다.
  const [saving, setSaving] = useState(false)
  if (review && !reviewType) return <div className={styles.page}><PageHeading title="신규 표준 등록" subtitle="표준 유형을 선택하고 경력 입력에 사용할 값을 등록합니다." />
    <EmptyState>이 유형은 여기서 신규 표준으로 등록할 수 없어요. 검토 화면에서 기존 표준에 연결하거나 만들지 않음으로 판정해 주세요.</EmptyState></div>
  const available = reviewType ? [reviewType] : registrationTypes
  return (
    <div className={styles.page}>
      <PageHeading title="신규 표준 등록" subtitle="표준 유형을 선택하고 경력 입력에 사용할 값을 등록합니다." />
      <div className={styles.filters} role="group" aria-label="등록 유형">
        {available.map(value => (
          <button key={value} type="button" aria-pressed={type === value}
            className={`btn ${type === value ? 'btn-primary' : ''}`} disabled={saving && type !== value} onClick={() => setType(value)}>
            {catalog[value].label}
          </button>
        ))}
      </div>
      <RegistrationForm key={type} type={type} reviewId={review?.id} original={review?.originalText} onSaving={setSaving} />
    </div>
  )
}

function RegistrationForm({ type, reviewId, original, onSaving }: { type: RegisterCategory; reviewId?: string; original?: string; onSaving: (saving: boolean) => void }) {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const returnParams = new URLSearchParams()
  for (const key of ['fileId', 'status']) { const value = params.get(key); if (value) returnParams.set(key, value) }
  const reviewPath = `/hr/review/${encodeURIComponent(reviewId ?? '')}`
  const company = type === 'company'
  const skillset = type === 'skillset'
  const [saving, setSavingState] = useState(false)
  const setSaving = (value: boolean) => { setSavingState(value); onSaving(value) }
  const [name, setName] = useState(original ?? '')
  // 도메인의 '프로젝트 수'는 목록에서 세는 값이라 입력받지 않는다.
  const additional = catalog[type].columns.slice(2).filter(label => !(type === 'domain' && label === '프로젝트 수'))
  const [job, setJob] = useState('')
  const [error, setError] = useState('')
  const query = useServiceQuery(useCallback(async () => {
    const [rows, jobs] = await Promise.all([getStandards(type), getStandards('job')])
    return { rows, jobs }
  }, [type]))
  const rows = query.data?.rows ?? []
  const groups = [...new Set(rows.map(row => row[4]).filter(Boolean))]
  const similar = rows.find(row => name.trim() && row.slice(1, 4).some(value =>
    value && normalizeStandardText(value).includes(normalizeStandardText(name)),
  ))

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    const fields = company
      ? [value('name'), value('legalName'), value('abbr'), value('group')]
      : skillset ? [value('name'), value('job'), value('scope')]
        : [value('name'), ...additional.map(label => value(label))]
    // 기술은 서버가 '종류'를 꼭 받는다.
    if (!fields[0] || ((company || skillset || type === 'skill') && !fields[1])) {
      setError('이름과 필수 항목을 입력해 주세요.')
      return
    }
    if (type === 'team' && fields.slice(1).some(year => year && !/^\d{4}$/.test(year))) {
      setError('사용 연도는 2026처럼 네 자리 숫자로 입력해 주세요.')
      return
    }
    if (saving) return
    setSaving(true)
    let id: string
    try {
      id = await createStandard(type, fields)
    } catch (error) {
      setError(error instanceof Error ? error.message : '표준을 저장하지 못했습니다.')
      return
    } finally { setSaving(false) }
    returnParams.set('standard', id)
    navigate(reviewId ? `${reviewPath}?${returnParams}` : `/hr/standards?type=${type}`)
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
                {(query.data?.jobs ?? []).map(([id, label]) => <option key={id}>{label}</option>)}
              </select>
            </label>
            <label>표준 역할 범위<textarea className="input" name="scope" placeholder="데이터 플랫폼 설계·구축·운영" /></label>
          </>
        ) : additional.map((label, index) => <label key={label}>{label}{type === 'skill' && index === 0 && ' · 필수'}<input className="input" name={label} required={type === 'skill' && index === 0} /></label>)}
        {Boolean(query.error) && <RetryState title="표준 목록을 불러오지 못했습니다." onRetry={query.refresh} />}
        <FieldError>{error}</FieldError>
        <div className={styles.filters}>
          <button className="btn btn-primary" type="submit" disabled={saving || query.loading}>등록</button>
          <Link className={`btn ${styles.link}`} to={reviewId ? `${reviewPath}?${returnParams}` : '/hr'}>취소</Link>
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
