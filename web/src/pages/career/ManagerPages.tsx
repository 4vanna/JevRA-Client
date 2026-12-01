import { useCallback, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState, FieldError, RetryState, Toast } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { getManagerQueue, getProcessingList, requestRevision, sendToHr, type QueueItem } from '../../services/career'
import {
  careerStatusLabels, processingState, processingStateLabels, revisionReasonOf, stageKeys, stageLabels, stageStatusLabels,
  statusOf, submissionDiff, submissionTitle, type Submission,
} from '../../domain/career'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { SubmissionDiff } from './SubmissionDiff'
import styles from './Workflow.module.css'

const link = `btn ${styles.link}`
const formatDate = (value?: string | null) => value ? new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium' }).format(new Date(value)) : '–'
const formatDay = (value: string) => new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' }).format(new Date(value)).replace(/\.$/, '').replace(/\. /g, '.')

// Figma 08 · 13 평가 · 제출 검토
export function ManagerReviewPage() {
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useState<'revision' | 'sent' | null>(null)
  const query = useServiceQuery(getManagerQueue)
  const closeNotice = useCallback(() => setNotice(null), [])
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (!query.data) return <RetryState title="팀원 제출 목록을 불러오지 못했습니다." onRetry={query.refresh} />
  const queue = query.data
  const chosen = queue.find(({ submission }) => submission.id === params.get('id')) ?? queue[0]

  function done(submission: Submission) {
    setNotice(statusOf(submission) === 'revision' ? 'revision' : 'sent')
    query.refresh()
  }

  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div>
          <h1 className="page-title">평가 · 제출 검토</h1>
          <p className="page-sub">팀원이 제출한 경력의 정규화 결과와 본인 입력 레벨을 확인하고, HR로 전송하거나 보완 요청합니다.</p>
        </div>
        <Link className={link} to="/manager/processing">승인 후 처리 상태</Link>
      </header>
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
              <small>{statusOf(submission) === 'revision'
                ? `${submission.revisionAt ? `${formatDay(submission.revisionAt)} ` : ''}보완 요청 · 재제출 대기`
                : submission.kind === 'direct' ? '직접 입력' : '파일 제출'}</small>
            </button>
          ))}
        </section>
        {chosen && <ReviewPanel key={chosen.submission.id} {...chosen} onDone={done} />}
      </div>
      {notice === 'revision' && <Toast ok title="보완 요청을 보냈어요" detail="보완 요청 사유가 팀원에게 전달됐어요." onClose={closeNotice} />}
      {notice === 'sent' && <Toast ok title="HR로 전송했어요" detail="정규화 요청이 접수됐어요." action={{ label: '처리 상태 보기', to: '/manager/processing' }} onClose={closeNotice} />}
    </div>
  )
}

type Action = 'revision' | 'send'

function ReviewPanel({ person, submission, registered, onDone }: QueueItem & { onDone: (submission: Submission) => void }) {
  const [params, setParams] = useSearchParams()
  const [action, setAction] = useState<Action | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const status = statusOf(submission)
  const diff = submissionDiff(submission, registered)
  const levels = diff.groups.find(({ group }) => group === 'jobs')?.rows.filter(row => row.kind !== 'deleted') ?? []

  function open(next: Action) {
    setAction(next)
    setReason('')
    setError('')
  }

  async function submit() {
    if (!action || saving) return
    const trimmed = reason.trim()
    if (!trimmed) {
      setError(action === 'send' ? 'HR로 전송하려면 레벨 부여 사유를 입력해 주세요.' : '보완 요청 사유를 입력해 주세요.')
      return
    }
    setSaving(true)
    try {
      if (action === 'send' && params.get('scenario') === 'approval-error') {
        const next = new URLSearchParams(params)
        next.delete('scenario')
        setParams(next, { replace: true })
        throw new Error('Demo approval failure')
      }
      const next = action === 'send' ? await sendToHr(person.id, submission.id, trimmed) : await requestRevision(person.id, submission.id, trimmed)
      setAction(null)
      onDone(next)
    } catch {
      setFailure(action === 'send' ? 'HR로 전송하지 못했습니다.' : '보완 요청을 보내지 못했습니다.')
    } finally { setSaving(false) }
  }

  return (
    <section className={`card ${styles.review}`}>
      <div className={styles.row}><h2 className="section-title">{person.name} · 제출 내용</h2><span className="badge">{careerStatusLabels[status]}</span></div>
      <p className="page-sub">{submission.kind === 'direct' ? '직접 입력' : '파일 제출'} · {submissionTitle(submission)} · 정규화 결과 기준이에요 (원문·추출 결과는 표시하지 않음)</p>
      {status === 'revision' && <p className={styles.reasonNote}>보완 요청 사유 · {revisionReasonOf(submission) || '–'}</p>}
      {diff.groups.length ? <SubmissionDiff diff={diff} /> : <EmptyState>{submission.kind === 'file'
        ? '파일 제출 내역만 저장되어 있습니다. 추출된 경력 항목이 없습니다.' : '제출된 경력 항목이 없습니다.'}</EmptyState>}
      {status === 'pending' && (
        <div className={styles.actions}>
          <span className="small muted">사유는 버튼을 누르면 입력해요</span>
          <button className="btn" type="button" onClick={() => open('revision')}>보완 요청</button>
          <button className="btn btn-primary" type="button" onClick={() => open('send')}>HR 전송</button>
        </div>
      )}
      {action && (
        <Modal title={action === 'send' ? 'HR 전송' : '보완 요청'} onClose={() => !saving && setAction(null)}>
          <form className={styles.modalForm} onSubmit={event => { event.preventDefault(); void submit() }}>
            <p className={styles.modalDesc}>{action === 'send'
              ? `${person.name}님의 제출 건을 최종 승인하고 HR로 전송해요. 전송하면 정규화 → DB 저장 → 그래프 반영이 진행돼요.`
              : `${person.name}님의 제출 건을 팀원에게 돌려보내요. 보완 요청 사유만 입력하면 돼요.`}</p>
            {action === 'send' && levels.length > 0 && (
              <div className={styles.levels}>
                <span className="small muted">인정할 스킬셋 레벨</span>
                {levels.map(row => (
                  <p key={row.id} className={row.levelFrom ? styles.levelChanged : undefined}>
                    {row.values['스킬셋'] || row.values['직무']} · {row.levelFrom ? `${row.levelFrom} → ` : ''}{row.values['스킬셋 수준'] || '–'}
                    {!diff.first && !row.levelFrom && row.kind === 'same' ? ' · 변경 없음' : ''}
                  </p>
                ))}
              </div>
            )}
            <label className={styles.field}>{action === 'send' ? '레벨 부여 사유 · 필수' : '보완 요청 사유 · 필수'}
              <textarea className="input" autoFocus value={reason} aria-invalid={Boolean(error)}
                placeholder={action === 'send' ? '위 스킬셋 레벨을 인정하는 사유를 입력하세요' : '보완할 내용을 입력하세요. 팀원에게 그대로 전달돼요.'}
                onChange={event => { setReason(event.target.value); setError('') }} />
            </label>
            <FieldError>{error}</FieldError>
            <p className="small muted">{action === 'send' ? '레벨 부여 사유를 입력하면 전송할 수 있어요.' : '보내면 팀원에게 보완 요청 알림이 가요. 레벨 부여 사유는 입력하지 않아요.'}</p>
            <div className={styles.actions}>
              <button className="btn" type="button" disabled={saving} onClick={() => setAction(null)}>취소</button>
              <button className="btn btn-primary" type="submit" disabled={saving || (action === 'send' && !reason.trim())}>
                {action === 'send' ? 'HR 전송' : '보완 요청 보내기'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {failure && <Toast title={failure} onClose={() => setFailure('')} />}
    </section>
  )
}

/** 예전 개별 처리 화면 주소는 목록으로 보낸다. */
export function ManagerProcessingRedirect() {
  const { id = '' } = useParams()
  return <Navigate to={`/manager/processing?id=${encodeURIComponent(id)}`} replace />
}

// Figma 08 · 14 승인 후 처리 상태
export function ManagerProcessingPage() {
  const [params] = useSearchParams()
  const query = useServiceQuery(getProcessingList)
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (!query.data) return <RetryState title="처리 상태를 불러오지 못했습니다." onRetry={query.refresh} />
  const rows = query.data.filter(({ submission }) => submission.processing)
  const counts = rows.reduce<Record<string, number>>((acc, { submission }) => {
    const state = processingState(submission.processing!)
    return { ...acc, [state]: (acc[state] ?? 0) + 1 }
  }, {})
  const focused = params.get('id')

  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div><h1 className="page-title">승인 후 처리 상태</h1><p className="page-sub">최종 승인한 제출 건의 백엔드 처리 단계를 목록으로 확인합니다.</p></div>
        <Link className={link} to="/manager/review">← 제출 검토</Link>
      </header>
      <section className={`card ${styles.processing}`}>
        <div className={styles.row}>
          <h2 className="section-title">승인 완료 건 · {rows.length}</h2>
          <div className={styles.counts}>
            {(['running', 'hrReview', 'applied', 'failed'] as const).map(state => (
              <span key={state} className={`${styles.stage} ${styles[state]}`}>{processingStateLabels[state]} {counts[state] ?? 0}</span>
            ))}
          </div>
        </div>
        {rows.length ? (
          <div className={styles.tableArea}>
            <table className="table">
              <thead><tr>
                {['팀원', '제출 건', '최종 승인일', ...stageKeys.map(key => stageLabels[key]), '상태'].map(label => <th key={label} scope="col">{label}</th>)}
              </tr></thead>
              <tbody>
                {rows.map(({ person, submission }) => {
                  const processing = submission.processing!
                  const state = processingState(processing)
                  return (
                    <tr key={submission.id} aria-current={submission.id === focused ? 'true' : undefined}>
                      <td><strong>{person.name}</strong></td>
                      <td>{submissionTitle(submission)}</td>
                      <td>{formatDate(submission.approvedAt)}</td>
                      {stageKeys.map(key => (
                        <td key={key}><span className={`${styles.stage} ${styles[processing.stages[key]]}`}>{stageStatusLabels[processing.stages[key]]}</span></td>
                      ))}
                      <td>
                        <span className={`${styles.stage} ${styles[state]}`}>{processingStateLabels[state]}</span>
                        {processing.failure && <p className={styles.failure}>
                          실패 단계 · {stageLabels[processing.failure.stage]} / 사유 · {processing.failure.reason} · 자동 재시도 {processing.retries}회, HR 확인 중
                        </p>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <EmptyState>최종 승인한 제출 건이 없습니다.</EmptyState>}
        <p className="small muted">정규화 결과 중 표준과 확실히 일치하지 않는 값은 HR 정규화 검토를 거쳐요. 제출 건의 모든 항목이 확정돼야 DB 저장·그래프 반영으로 넘어가요.</p>
        <p className="small muted">처리 중 오류가 나면 자동으로 다시 시도하고, 그래도 실패하면 HR이 [다시 처리]해요. 이 화면에서는 상태만 보여요. 승인 상태(승인 완료)는 바뀌지 않아요.</p>
      </section>
    </div>
  )
}
