import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState, FieldError, Toast } from '../../components/Feedback'
import { managerReports } from '../../mock/accounts'
import { profileFields, readPrefill, savePrefill } from '../../mock/profile'
import { readRows } from '../../mock/standards'
import { careerStatusLabels, readCareer, statusOf, submissionEntries, submissionTitle, transitionSubmission } from './careerRecords'
import { SubmissionContent } from './SubmissionContent'
import styles from './Workflow.module.css'

const link = `btn ${styles.link}`

export function ManagerReviewPage() {
  const [params, setParams] = useSearchParams()
  const [checked, setChecked] = useState<QueueItem['submission'] | null>(null)
  let queue
  try {
    queue = managerReports.flatMap(person => readCareer(person.id).submissions.map(submission => ({ person, submission: checked?.id === submission.id ? checked : submission })))
  } catch {
    return <div className="card"><FieldError>팀원 제출 목록을 불러오지 못했습니다.</FieldError></div>
  }
  const chosen = queue.find(({ submission }) => submission.id === params.get('id')) ?? queue[0]
  return (
    <div className={styles.page}>
      <header><h1 className="page-title">평가 · 제출 검토</h1><p className="page-sub">팀원의 경력 입력과 업로드 원본을 확인합니다.</p></header>
      <div className={styles.reviewLayout}>
        <section className={`card ${styles.queue}`}>
          <h2 className="section-title">팀원 제출 목록</h2>
          {queue.length === 0 && <EmptyState>검토할 제출이 없습니다.</EmptyState>}
          {queue.map(({ person, submission }) => (
            <button type="button" key={submission.id} aria-pressed={chosen?.submission.id === submission.id}
              onClick={() => {
                const next = new URLSearchParams(params)
                next.set('id', submission.id)
                setParams(next, { replace: true })
              }}>
              <strong>{person.name}</strong><span className="badge">{careerStatusLabels[statusOf(submission)]}</span>
              <small>{submission.kind === 'direct' ? '직접 입력' : '파일 제출'}</small>
            </button>
          ))}
        </section>
        {chosen && <ReviewPanel key={chosen.submission.id} {...chosen} onChecked={setChecked} />}
      </div>
    </div>
  )
}

type QueueItem = { person: typeof managerReports[number]; submission: ReturnType<typeof readCareer>['submissions'][number] }

function ReviewPanel({ person, submission, onChecked }: QueueItem & { onChecked: (submission: QueueItem['submission']) => void }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const current = submission
  const [note, setNote] = useState(submission.note ?? '')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(false)
  const [failure, setFailure] = useState('')
  const status = statusOf(current)
  const entries = submissionEntries(current)

  function review(approve: boolean) {
    const trimmed = note.trim()
    if (!approve && !trimmed) {
      setError('보완 요청 시 검토 의견을 입력해 주세요.')
      return
    }
    try {
      if (approve && params.get('scenario') === 'approval-error') {
        const next = new URLSearchParams(params)
        next.delete('scenario')
        setParams(next, { replace: true })
        throw new Error('Demo approval failure')
      }
      const next = transitionSubmission(person.id, current.id, approve ? 'approved' : 'revision', trimmed)
      onChecked(next)
      setError('')
      if (approve) navigate(`/manager/processing/${person.id}/${current.id}`, { state: { approved: true } })
      else setNotice(true)
    } catch {
      setFailure(approve ? '승인 내역을 저장하지 못했습니다.' : '보완 요청을 보내지 못했습니다.')
    }
  }

  return (
    <section className={`card ${styles.review}`}>
      <div className={styles.row}><h2 className="section-title">{person.name} · 제출 내용</h2><span className="badge">{careerStatusLabels[status]}</span></div>
      <p className="page-sub">{current.kind === 'direct' ? '직접 입력' : '파일 제출'} · {submissionTitle(current)}</p>
      <div className={styles.reviewBody}>
        {Object.values(entries).some(rows => rows.length)
          ? <SubmissionContent entries={entries} />
          : <EmptyState>파일 제출 내역만 저장되어 있습니다. 추출된 경력 항목이 없습니다.</EmptyState>}
        {status === 'pending' ? (
          <label className={styles.field}>검토 의견
            <textarea className="input" placeholder="보완 요청 시 의견을 입력하세요." value={note}
              onChange={event => { setNote(event.target.value); setError('') }} />
          </label>
        ) : current.note && <p>검토 의견 · {current.note}</p>}
        <FieldError>{error}</FieldError>
      </div>
      <div className={styles.actions}>
        <Link className={link} to={`/manager/prefill/${person.id}?id=${current.id}`}>사전 입력 관리</Link>
        {status === 'pending' && <>
          <button className="btn" type="button" onClick={() => review(false)}>보완 요청</button>
          <button className="btn btn-primary" type="button" onClick={() => review(true)}>확인 및 승인</button>
        </>}
        {status !== 'pending' && status !== 'revision' &&
          <Link className={link} to={`/manager/processing/${person.id}/${current.id}`}>승인 후 처리 상태</Link>}
      </div>
      {failure && <Toast title={failure} onClose={() => setFailure('')} />}
      {notice && <Toast title="보완 요청을 보냈어요" detail="검토 의견이 구성원에게 전달됐어요." ok onClose={() => setNotice(false)} />}
    </section>
  )
}

export function ManagerPrefillPage() {
  const { personId } = useParams()
  const person = managerReports.find(item => item.id === personId)
  return person ? <PrefillForm key={person.id} person={person} /> : <Navigate to="/manager/review" replace />
}

function PrefillForm({ person }: { person: typeof managerReports[number] }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const fields = profileFields(person.role, person.id)
  const original = readPrefill(person.id)
  const choices = [readRows('team').map(row => row[1]), readRows('job').map(row => row[1]), readRows('grade').map(row => row[1]), ['Lv.1', 'Lv.2', 'Lv.3', 'Lv.4', 'Lv.5']]

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      savePrefill(person.id, fields.map(([name]) => String(form.get(name))), String(form.get('reason')).trim())
      navigate(`/manager/review?id=${encodeURIComponent(params.get('id') ?? '')}`)
    } catch {
      setError('사전 입력을 저장하지 못했습니다.')
    }
  }

  return (
    <div className={styles.page}>
      <h1 className="page-title">사전 입력 관리</h1>
      <form className={`card ${styles.prefill}`} onSubmit={save}>
        <h2 className="section-title">{person.name} · 사전 입력 필드</h2>
        {fields.map(([label, value], index) => (
          <label className={styles.field} key={label}>{label}
            <select className="input" name={label} defaultValue={value}>
              {[...new Set([value, ...choices[index]])].map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
        ))}
        <label className={styles.field}>레벨 부여 사유<textarea className="input" name="reason" defaultValue={original?.reason} placeholder="팀 검토 의견을 입력하세요." /></label>
        <FieldError>{error}</FieldError>
        <button type="submit" className="btn btn-primary">저장 후 제출 검토</button>
      </form>
    </div>
  )
}

export function ManagerProcessingPage() {
  const { personId, id } = useParams()
  const person = managerReports.find(item => item.id === personId)
  return person && id ? <Processing key={id} person={person} id={id} /> : <Navigate to="/manager/review" replace />
}

function Processing({ person, id }: { person: typeof managerReports[number]; id: string }) {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useState<'approved' | 'applied' | null>(location.state?.approved ? 'approved' : null)
  const [current, setCurrent] = useState(() => {
    try { return readCareer(person.id).submissions.find(item => item.id === id) } catch { return undefined }
  })
  const [error, setError] = useState('')
  if (!current) return <FieldError>처리 상태를 불러오지 못했습니다.</FieldError>
  const status = statusOf(current)
  if (status === 'revision' || status === 'pending') return <Navigate to={`/manager/review?id=${id}`} replace />
  const complete = status === 'applied'
  const failed = status === 'graph-error'
  const stages = [
    ['상급자 승인', '완료'],
    ['백엔드 정규화', complete || failed ? '완료' : '요청됨 · 처리 중'],
    ['DB 저장', complete || failed ? '완료' : '정규화 완료 후 진행'],
    ['그래프 노드·관계 반영', complete ? '완료' : failed ? '실패 · 그래프 서버 연결 오류' : 'DB 저장 후 진행'],
  ]

  function finish() {
    try {
      const next = transitionSubmission(person.id, id, params.get('scenario') === 'graph-error' && !failed ? 'graph-error' : 'applied')
      setCurrent(next)
      setError('')
      setParams({}, { replace: true, state: null })
      if (statusOf(next) === 'applied') setNotice('applied')
    } catch {
      setError('처리 결과를 저장하지 못했습니다. 다시 시도해 주세요.')
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div><h1 className="page-title">승인 후 처리 상태</h1><p className="page-sub">담당자 승인 이후 처리 결과를 확인합니다.</p></div>
        <Link className={link} to={`/manager/review?id=${id}`}>← 제출 검토</Link>
      </header>
      <section className={`card ${styles.stages}`}>
        <h2 className="section-title">{person.name} · {submissionTitle(current)}</h2>
        <dl>
          {stages.map(([label, value], i) => (
            <div key={label}><dt>{label}</dt><dd>{failed && i === 3 ? <FieldError>{value}</FieldError> : value}</dd></div>
          ))}
        </dl>
        <FieldError>{error}</FieldError>
        {!complete && <button className="btn" onClick={finish}>{failed ? '다시 시도' : '반영 완료 상태 보기'}</button>}
        {!complete && !failed && <button className={`btn ${styles.retry}`} onClick={() => {
          try {
            setCurrent(transitionSubmission(person.id, id, 'graph-error'))
            setNotice(null)
          } catch { setError('처리 결과를 저장하지 못했습니다.') }
        }}>반영 실패 예시 보기</button>}
      </section>
      {notice && <Toast ok title={notice === 'approved' ? '제출을 승인했어요' : '그래프에 반영됐어요'}
        detail={notice === 'approved' ? '정규화와 저장 처리 상태를 확인할 수 있어요.' : '구성원이 저장된 경력을 확인할 수 있어요.'}
        onClose={() => setNotice(null)} />}
    </div>
  )
}
