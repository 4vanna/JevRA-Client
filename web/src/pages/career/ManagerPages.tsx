import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState, FieldError, RetryState, Toast } from '../../components/Feedback'
import { Modal } from '../../components/Modal'
import { getManagerQueue, getManagerReview, requestRevision, ReviewConflictError, sendToHr, type QueueItem } from '../../services/career'
import { careerStatusLabels, revisionReasonOf, statusOf, submissionDiff, type Submission } from '../../domain/career'
import { CareerSubmitError } from '../../domain/careerValidation'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { SubmissionDiff } from './SubmissionDiff'
import styles from './Workflow.module.css'

const formatDay = (value: string) => new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' }).format(new Date(value)).replace(/\.$/, '').replace(/\. /g, '.')

// Figma 08 · 13 평가 · 제출 검토
export function ManagerReviewPage() {
  const [params, setParams] = useSearchParams()
  const [notice, setNotice] = useState<'revision' | 'sent' | null>(null)
  const [conflict, setConflict] = useState('')
  const query = useServiceQuery(getManagerQueue)
  const closeNotice = useCallback(() => setNotice(null), [])
  const closeConflict = useCallback(() => setConflict(''), [])
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (!query.data) return <RetryState title="팀원 제출 목록을 불러오지 못했습니다." onRetry={query.refresh} />
  const queue = query.data
  const chosen = queue.find(({ submission }) => submission.id === params.get('id')) ?? queue[0]

  function done(submission: Submission) {
    setNotice(statusOf(submission) === 'revision' ? 'revision' : 'sent')
    query.refresh()
  }
  // 다른 곳에서 먼저 처리된 제출이면 알리고 목록을 새로 불러온다.
  function stale(message: string) {
    setConflict(message)
    query.refresh()
  }

  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div>
          <h1 className="page-title">평가 · 제출 검토</h1>
          <p className="page-sub">팀원이 입력한 경력과 스킬셋 레벨을 확인하고, HR로 전송하거나 보완 요청합니다.</p>
        </div>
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
        {chosen && <Review key={chosen.submission.id} id={chosen.submission.id} onDone={done} onStale={stale} />}
      </div>
      {notice === 'revision' && <Toast ok title="보완 요청을 보냈어요" detail="보완 요청 사유가 팀원에게 전달됐어요." onClose={closeNotice} />}
      {notice === 'sent' && <Toast ok title="HR로 전송했어요" detail="정규화 요청이 접수됐어요." onClose={closeNotice} />}
      {conflict && <Toast title="처리하지 못했어요" detail={conflict} onClose={closeConflict} />}
    </div>
  )
}

type Action = 'revision' | 'send'
type ReviewEvents = { onDone: (submission: Submission) => void; onStale: (message: string) => void }

/** 목록에서 고른 제출의 내용과 비교 기준을 읽어 검토 화면을 보여 준다. */
function Review({ id, ...events }: { id: string } & ReviewEvents) {
  const query = useServiceQuery(useCallback(() => getManagerReview(id), [id]))
  if (query.loading) return <section className={`card ${styles.review}`}><p role="status">제출 내용을 불러오는 중…</p></section>
  if (query.error) return <section className={`card ${styles.review}`}><RetryState title="제출 내용을 불러오지 못했습니다." onRetry={query.refresh} /></section>
  if (!query.data) return <section className={`card ${styles.review}`}><EmptyState>제출을 찾을 수 없습니다. 이미 처리됐을 수 있어요.</EmptyState></section>
  return <ReviewPanel {...query.data} {...events} />
}

function ReviewPanel({ person, submission, registered, approved, onDone, onStale }: QueueItem & ReviewEvents) {
  const [params, setParams] = useSearchParams()
  const [action, setAction] = useState<Action | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<{ title: string; detail: string; retry: boolean } | null>(null)
  const status = statusOf(submission)
  const diff = submissionDiff(submission, registered, approved)
  const levels = diff.groups.find(({ group }) => group === 'jobs')?.rows.filter(row => row.kind !== 'deleted') ?? []

  function open(next: Action) {
    setAction(next)
    setReason('')
    setError('')
  }

  // 모달을 닫으면 [다시 제출]할 사유도 없으니 실패 토스트도 닫는다.
  function close() {
    setAction(null)
    setFailure(null)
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
    } catch (caught) {
      if (caught instanceof ReviewConflictError) { setAction(null); onStale(caught.message); return }
      // Figma 08-E2: 서버 오류면 [다시 제출]로 같은 사유를 다시 보낸다. 같은 경력 파일처럼 다시 보내도 안 되는 경우는 이유만 알린다.
      const fixed = caught instanceof CareerSubmitError
      setFailure({ title: action === 'send' ? 'HR로 전송하지 못했어요' : '보완 요청을 보내지 못했어요',
        detail: fixed ? caught.message : '서버에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', retry: !fixed })
    } finally { setSaving(false) }
  }

  return (
    <section className={`card ${styles.review}`}>
      <div className={styles.row}><h2 className="section-title">{person.name} · 제출 내용</h2><span className="badge">{careerStatusLabels[status]}</span></div>
      {!diff.first && <p className={styles.reviewDesc}>팀원이 제출한 경력 전체(md)를 입력 순서대로 보여 주고, 승인된 최신 경력과 달라진 줄을 표시해요 (입력한 내용 그대로 · 정규화는 HR 전송 후 진행)</p>}
      {status === 'revision' && <p className={styles.reasonNote}>보완 요청 사유 · {revisionReasonOf(submission) || '–'}</p>}
      {diff.groups.length ? <SubmissionDiff key={submission.id} diff={diff} /> : <EmptyState>{submission.kind === 'file'
        ? '파일 제출 내역만 저장되어 있습니다. 추출된 경력 항목이 없습니다.' : '제출된 경력 항목이 없습니다.'}</EmptyState>}
      {status === 'pending' && (
        <div className={styles.actions}>
          <span className="small muted">사유는 버튼을 누르면 입력해요</span>
          <button className="btn" type="button" onClick={() => open('revision')}>보완 요청</button>
          <button className="btn btn-primary" type="button" onClick={() => open('send')}>HR 전송</button>
        </div>
      )}
      {action && (
        <Modal title={action === 'send' ? 'HR 전송' : '보완 요청'} onClose={() => !saving && close()}>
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
              <button className="btn" type="button" disabled={saving} onClick={close}>취소</button>
              <button className="btn btn-primary" type="submit" disabled={saving || (action === 'send' && !reason.trim())}>
                {action === 'send' ? 'HR 전송' : '보완 요청 보내기'}
              </button>
            </div>
          </form>
          {/* 모달이 열려 있으면 바깥은 누를 수 없어서 실패 토스트를 모달 안에 둔다 (Figma 08-E2: 모달 위 오른쪽 아래). */}
          {failure && <Toast title={failure.title} detail={failure.detail} onClose={() => setFailure(null)}
            action={failure.retry ? { label: '다시 제출', onClick: () => void submit() } : undefined} />}
        </Modal>
      )}
    </section>
  )
}
