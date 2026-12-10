import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getProfileFiles, retryFileProcessing } from '../../services/files'
import { onRowClick } from '../../components/onRowClick'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState, Toast } from '../../components/Feedback'
import { pageForIndex, selectPageRow } from '../../domain/listPage'
import { formatCareerDateTime } from '../../domain/careerDates'
import { stageStatusLabels } from '../../domain/career'
import { canRetryFile, fileContext, fileStageLabels, fileState, fileStateDescription, fileSummary, selectFilePage, type FileSource, type ProfileFile } from '../../domain/profileFiles'
import { usePageFileDetails, type FileDetail } from './usePageFileDetails'
import styles from './CareerProcessingPage.module.css'

/** 처리 중인 파일이 있으면 앞 요청이 끝난 뒤 이 시간만큼 기다렸다가 다시 불러온다. */
const POLL_MS = 10_000
function usePolling(active: boolean, query: { refreshing: boolean; refresh: () => void }) {
  const latest = useRef(query.refresh)
  useEffect(() => { latest.current = query.refresh })
  // 응답이 느려도 요청이 겹쳐 결과가 버려지지 않게, 요청이 끝날 때마다 다음 한 번만 예약한다.
  const waiting = active && !query.refreshing
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => latest.current(), POLL_MS)
    return () => clearTimeout(timer)
  }, [waiting])
}

const date = (value: string | null | undefined) => value ? formatCareerDateTime(value) : '정보 없음'

const NO_FILES: ProfileFile[] = []

export function CareerProcessingPage() {
  const [params, setParams] = useSearchParams()
  const [feedback, setFeedback] = useState<{ fileId: string; message: string; ok: boolean } | null>(null)
  // [다시 처리] 실패 안내는 파일별로 남긴다. 다른 파일을 골랐다 돌아와도 보인다.
  const [retryErrors, setRetryErrors] = useState<Record<string, string>>({})
  const query = useServiceQuery(getProfileFiles, { keepPrevious: true })
  const files = query.data ?? NO_FILES
  const source: FileSource | '' = params.get('source') === 'submission' ? 'submission' : params.get('source') === 'bulk' ? 'bulk' : ''
  const selectedId = params.get('fileId')
  const filtered = files.filter(file => !source || file.source === source)
  const selectionPage = pageForIndex(filtered.findIndex(file => file.id === selectedId), 8)
  const rawPage = Number(params.get('page') ?? selectionPage)
  const page = Number.isFinite(rawPage) ? rawPage : 1
  const result = useMemo(() => selectFilePage(files, source, page, null), [files, source, page])
  const selected = selectPageRow(result.items, selectedId)
  const summary = fileSummary(files)
  const listError = Boolean(query.error) || params.get('scenario') === 'files-error'
  const { details, loading: loadingDetails, retryDetail } = usePageFileDetails(
    listError ? NO_FILES : result.items, listError ? undefined : selected?.id,
  )
  const runningDetail = result.items.some(file => {
    const detail = details?.get(file.id)?.file
    return detail && fileState(detail) === 'running'
  })
  usePolling(!listError && !loadingDetails && (runningDetail || files.some(file => fileState(file) === 'running')), query)
  function change(values: Record<string, string | null>) {
    setParams(previous => { const next = new URLSearchParams(previous); for (const [key, value] of Object.entries(values)) {
      if (value === null) next.delete(key); else next.set(key, value)
    } return next })
  }
  function retryList() { query.refresh(); change({ scenario: null }) }
  return <div className={styles.page}>
    <header className={`page-head ${styles.header}`}><div><div className="crumb"><Link to="/hr">HR 대시보드</Link> / 경력 처리 현황</div><h1 className="page-title">경력 처리 현황</h1>
      <p className="page-sub">팀장이 승인한 제출 건과 HR 일괄 이관 파일이 어디까지 처리됐는지 확인해요. 자동 재시도로 해결되지 않은 건은 [다시 처리]해요.</p></div>
      <div className={styles.headerActions}><Link className="btn" to="/career/file-processing">파일 업로드</Link><Link className="btn" to="/hr">← HR 대시보드</Link></div>
    </header>
    <div className={styles.columns}>
      <section className={styles.panel} aria-label="경력 처리 목록">
        {query.loading ? <p role="status">불러오는 중…</p> : listError ? <RetryState title="경력 처리 현황을 불러오지 못했습니다." onRetry={retryList} /> : <>
          <div className={styles.summary} aria-label="처리 현황 요약">
            <span className={styles.chip}>전체 {summary.total}건</span><span className={`${styles.chip} ${styles.done}`}>그래프 반영 {summary.applied}</span>
            <span className={`${styles.chip} ${styles.review}`}>HR 검토 대기 {summary.hrReview}</span><span className={styles.chip}>처리 중 {summary.running}</span>
            <span className={`${styles.chip} ${styles.failed}`}>실패 {summary.failed}</span>
          </div>
          <nav className={styles.filters} aria-label="경력 파일 구분">
            {([['', '전체'], ['submission', `승인된 제출 건 ${summary.submission}`], ['bulk', `일괄 이관 파일 ${summary.bulk}`]] as const).map(([value, label]) =>
              <button key={value} className={source === value ? styles.active : ''} aria-pressed={source === value}
                onClick={() => change({ source: value || null, page: null, fileId: null })}>{label}</button>)}
          </nav>
          {!result.items.length ? <EmptyState>접수된 경력 파일이 없습니다.</EmptyState> : <div className={styles.tableScroll}>
            <table className={styles.table}><thead><tr><th>대상</th><th>접수</th><th>처리 단계</th><th>상태</th></tr></thead>
              <tbody>{result.items.map(summaryFile => {
                const file = details?.get(summaryFile.id)?.file ?? summaryFile
                return <tr key={file.id} className={`${styles.clickRow} ${selected?.id === file.id ? styles.selected : ''}`}
                  onClick={event => onRowClick(event, () => change({ fileId: file.id }))}>
                  <td><button className={styles.select} aria-pressed={selected?.id === file.id} onClick={() => change({ fileId: file.id })}>{file.title}</button></td>
                  <td>{date(file.receivedAt)}{file.source === 'submission' && <span> 승인</span>}</td>
                  <td><div className={styles.stages}>{file.stages.map(stage => <span key={stage.key}
                    className={`${styles.stage} ${styles[stage.status]} ${stage.key === 'hrReview' && stage.status === 'running' ? styles.review : ''}`}
                    title={`${fileStageLabels[stage.key]}: ${stageStatusLabels[stage.status]}`}>{fileStageLabels[stage.key]}</span>)}</div></td>
                  <td className={fileState(file) === 'failed' ? styles.errorText : ''}>{fileStateDescription(file)}</td>
                </tr>
              })}</tbody></table>
          </div>}
          <footer className={styles.pager}><span>{result.page} / {result.pages} 페이지 · 최신 접수 순</span><div>
            <button className="btn" disabled={result.page <= 1} onClick={() => change({ page: String(result.page - 1), fileId: null })}>이전</button>
            <button className="btn" disabled={result.page >= result.pages} onClick={() => change({ page: String(result.page + 1), fileId: null })}>다음</button>
          </div></footer>
        </>}
      </section>
      <section className={styles.panel} aria-label="선택한 경력 처리 상세">
        {!query.loading && !listError && selected ? <ProcessingDetail key={selected.id} fileId={selected.id}
          detail={details?.get(selected.id)} detailError={params.get('scenario') === 'file-detail-error'} failRetry={params.get('scenario') === 'retry-error'}
          onRetryErrorConsumed={() => change({ scenario: null })} onRefresh={query.refresh}
          onDetailRetry={() => {
            if (params.get('scenario') === 'file-detail-error') change({ scenario: null })
            else if (selected) retryDetail(selected.id)
          }}
          onResult={setFeedback} retryError={retryErrors[selected.id] ?? ''}
          onRetryError={(fileId, message) => setRetryErrors(current => ({ ...current, [fileId]: message }))} />
          : <EmptyState>목록에서 확인할 대상을 선택해 주세요.</EmptyState>}
      </section>
    </div>
    {feedback && feedback.fileId === selected?.id && <Toast title={feedback.message} ok={feedback.ok} onClose={() => setFeedback(null)} />}
  </div>
}

function ProcessingDetail({ fileId, detail, detailError, failRetry, onRetryErrorConsumed, onRefresh, onDetailRetry, onResult, retryError: error, onRetryError }: {
  fileId: string; detail: FileDetail | undefined; detailError: boolean; failRetry: boolean; onRetryErrorConsumed: () => void; onRefresh: () => void; onDetailRetry: () => void
  /** 응답이 오기 전에 다른 행을 골라도 결과·실패 안내는 요청한 파일에 붙인다. */
  onResult: (feedback: { fileId: string; message: string; ok: boolean }) => void
  retryError: string; onRetryError: (fileId: string, message: string) => void
}) {
  const [saving, setSaving] = useState(false)
  const [lastFile, setLastFile] = useState<ProfileFile | null>()
  // 같은 파일을 갱신하는 동안 마지막 상세를 유지한다. 행이 바뀌면 컴포넌트 키도 바뀐다.
  if (detail?.file !== undefined && detail.file !== lastFile) setLastFile(detail.file)
  const lock = useRef(false)
  async function retry() {
    if (lock.current) return
    lock.current = true; setSaving(true); onRetryError(fileId, '')
    try {
      if (failRetry) { onRetryErrorConsumed(); throw new Error('다시 처리 요청을 보내지 못했어요. 잠시 후 다시 시도해 주세요.') }
      const result = await retryFileProcessing(fileId)
      const failed = fileState(result) === 'failed'
      onResult({ fileId, message: failed ? '다시 처리했지만 해결되지 않았어요. 실패 사유를 확인해 주세요.' : '다시 처리했어요', ok: !failed })
      onRefresh()
    } catch (error) { onRetryError(fileId, error instanceof Error ? error.message : '다시 처리하지 못했습니다.') }
    finally { lock.current = false; setSaving(false) }
  }
  if (detailError || (detail?.error && lastFile === undefined)) return <RetryState title="처리 상세를 불러오지 못했습니다." onRetry={onDetailRetry} />
  const file = detail?.file === undefined ? lastFile : detail.file
  if (file === undefined) return <p role="status">불러오는 중…</p>
  if (!file) return <EmptyState>경력 파일을 찾을 수 없습니다.</EmptyState>
  const state = fileState(file)
  return <>
    <h2 className={styles.detailTitle}>{file.title}</h2>
    <dl className={styles.meta}>
      <dt>{file.source === 'submission' ? '최종 승인' : '업로드'}</dt><dd>{file.actor && `${file.actor} · `}{date(file.receivedAt)}</dd>
      {file.source === 'bulk' ? <><dt>원문 해시</dt><dd>{file.sha256 ? <span title={file.sha256}>{file.sha256}</span> : '정보 없음'}{file.duplicate !== undefined && ` (${file.duplicate ? '중복' : '중복 아님'})`}</dd></>
        : <><dt>자동 재시도</dt><dd>{file.retries}회</dd></>}
      {file.manualRetries > 0 && <><dt>다시 처리</dt><dd>{file.manualRetries}회 · {date(file.lastAttemptAt)}</dd></>}
    </dl>
    <h3 className={styles.resultTitle}>처리 결과</h3>
    <table className={`${styles.table} ${styles.results}`}><thead><tr><th>단계</th><th>결과</th></tr></thead>
      <tbody>{file.stages.filter(stage => stage.key !== 'approval' && stage.key !== 'upload').map(stage =>
        <tr key={stage.key}><td>{fileStageLabels[stage.key]}</td><td className={stage.status === 'failed' ? styles.errorText : ''}>
          {file.failure?.stage === stage.key ? `실패 · ${file.failure.reason}` : stage.result || (stage.key === 'hrReview' && stage.status === 'running' ? (file.pendingReviewCountUnknown ? '검토 대기' : `검토 대기 ${file.pendingReviewCount}개`) : stageStatusLabels[stage.status])}
        </td></tr>)}</tbody></table>
    {state === 'hrReview' && <div className={`${styles.callout} ${styles.review}`}>
      <span>{file.pendingReviewCountUnknown ? '검토가 필요한 항목이 있어요.' : `검토가 필요한 항목 ${file.pendingReviewCount}개가 있어요.`}</span><Link className="btn btn-primary" to={`/hr/review?${fileContext(file.id)}&status=pending`}>정규화 검토로</Link>
    </div>}
    {state === 'superseded' && <div className={`${styles.callout} ${styles.skipped}`}><span>같은 구성원의 새 버전 파일이 먼저 반영돼, 이 파일은 그래프에 반영하지 않아요.</span></div>}
    {state === 'failed' && <div className={`${styles.callout} ${styles.failed}`}>
      <span>{canRetryFile(file) ? '자동 재시도로 해결되지 않았어요. 원인을 확인하고 다시 처리해 주세요.'
        : file.failure?.stage === 'extract' || file.failure?.stage === 'upload' ? '파일을 수정한 뒤 다시 업로드해 주세요.'
        : file.failure?.stage === 'graph' ? '같은 구성원의 새 버전 파일이 있어 이 파일은 그래프에 다시 반영하지 않아요.'
        : '다시 처리할 수 없는 실패예요. 실패 사유를 확인하고 파일을 고쳐 다시 업로드해 주세요.'}</span>
      {canRetryFile(file) && <button className="btn btn-primary" disabled={saving} onClick={() => void retry()}>{saving ? '다시 처리 중…' : '다시 처리'}</button>}
    </div>}
    <div className={styles.actions}>
      {file.source === 'bulk' ? <Link className="btn" to={`/career/extraction?${fileContext(file.id)}`}>추출 결과 보기</Link>
        : <Link className="btn" to={`/career/normalization?${fileContext(file.id)}`}>정규화 결과 보기</Link>}
    </div>
    {file.source === 'submission' && <p className={styles.help}>다시 처리해도 승인 상태(승인 완료)는 바뀌지 않아요. 팀원 마이페이지에도 결과가 반영돼요.</p>}
    {error && <p className={styles.errorText} role="alert">{error}</p>}
  </>
}
