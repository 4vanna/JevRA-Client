import { useCallback, useState, type ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { checkUpload, getFileExtraction, getProfileFiles, uploadProfileFile } from '../../services/files'
import { useAuth } from '../../contexts/AuthContext'
import { fileContext } from '../../domain/profileFiles'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState, LoadingState } from '../../components/Feedback'
import arrow from '../../assets/figma/extraction-next.svg'
import { PageHeader } from '../../components/PageHeader'
import { FilePickButton } from '../../components/FilePickButton'
import { Pager } from '../../components/Pager'
import { slicePage } from '../../domain/listPage'
import styles from './Workflow.module.css'

const link = `btn ${styles.link}`
const DECISION_CHIP: Record<string, string> = { AUTO_CONFIRMED: 'chip-done', REVIEW_REQUIRED: 'chip-review', HR_CONFIRMED: 'chip-hr' }
const DECISION_LABEL: Record<string, string> = { AUTO_CONFIRMED: '자동 확정', REVIEW_REQUIRED: '검토 필요', HR_CONFIRMED: 'HR 확정', EXCLUDED: '제외' }

// HR 경력 업로드 (#64, JEV-213): md 여러 개를 골라 올리기 전에 검사하고, 통과한 파일만 서버로 보낸다(API-017).
// 서버가 바로 경력 파일로 만들고 정규화를 시작하므로 올린 파일은 경력 처리 현황에 나타난다.
type Picked = { key: string; file: File; text: string; employeeId: string; problem: string | null
  result?: { ok: boolean; message: string; fileId?: string } }
const EMPLOYEE_ID = /^V\d{3,}$/
const kb = (size: number) => size < 1024 ? `${size}B` : `${Math.round(size / 1024)}KB`

export function FileValidationPage() {
  const { user } = useAuth()
  const [picked, setPicked] = useState<Picked[]>([])
  const [sending, setSending] = useState(false)
  const hr = user?.role === 'hr'
  // 같은 직원에게 같은 내용을 두 번 고르면 뒤의 것은 중복 (서버도 같은 직원·같은 내용만 막는다)
  const duplicate = (row: Picked) => picked.findIndex(other => other.text === row.text && other.employeeId === row.employeeId) < picked.indexOf(row)
  const ready = (row: Picked) => !row.problem && !duplicate(row) && !row.result?.ok && EMPLOYEE_ID.test(row.employeeId)
  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    const rows = await Promise.all(files.map(async (file, i) => {
      const text = await file.text()
      return { key: `${Date.now()}-${i}-${file.name}`, file, text, problem: checkUpload(file.name, file.size, text),
        employeeId: /V\d{3,}/i.exec(file.name)?.[0].toUpperCase() ?? '' }   // 파일 이름에 사번이 있으면 미리 채움
    }))
    setPicked(previous => [...previous, ...rows])
  }
  async function upload() {
    setSending(true)
    for (const row of picked.filter(ready)) {
      const result = await uploadProfileFile(row.file, row.employeeId)
        .then(({ fileId }) => ({ ok: true, message: '올렸어요 · 정규화를 시작했어요', fileId }))
        .catch((error: unknown) => ({ ok: false, message: error instanceof Error ? error.message : '올리지 못했어요.' }))
      setPicked(previous => previous.map(item => item.key === row.key ? { ...item, result } : item))
    }
    setSending(false)
  }
  const sendable = picked.filter(ready).length
  return (
    <div className={styles.page}>
      <PageHeader title="경력 업로드" description="구성원의 경력 md 파일을 올리면 바로 정규화를 시작해요. 올리기 전에 형식·용량·중복을 확인해요." actions={<Link className={`${link} btn-primary`} to="/career/extraction">항목 추출 결과 보기 <img src={arrow} alt="" /></Link>} />
      {hr && <Link className={link} to="/hr/processing">← 경력 처리 현황</Link>}
      <div className={`${styles.reviewLayout} ${styles.batchLayout}`}>
        <section className="card"><h2 className="section-title">올릴 파일</h2>
          {!hr ? <p className={styles.sampleSummary}>경력 파일은 HR만 올릴 수 있어요.</p> : <>
            <FilePickButton accept=".md,text/markdown" multiple busy={sending} onChange={event => void pick(event)}>md 파일 고르기</FilePickButton>
            {!picked.length ? <p className={styles.sampleSummary}>고른 파일이 없습니다. JevRA 경력 템플릿으로 작성한 md를 골라 주세요.</p>
              : <div className={styles.tableArea}><table className="table">
                <thead><tr><th scope="col">파일</th><th scope="col">직원 사번</th><th scope="col">형식·용량</th><th scope="col">결과</th></tr></thead>
                <tbody>{picked.map(row => <tr key={row.key}>
                  <td>{row.file.name}</td>
                  <td><input className="input" aria-label={`${row.file.name} 직원 사번`} placeholder="예: V072" value={row.employeeId} disabled={sending || row.result?.ok}
                    aria-invalid={!!row.employeeId && !EMPLOYEE_ID.test(row.employeeId)}
                    onChange={event => setPicked(previous => previous.map(item => item.key === row.key ? { ...item, employeeId: event.target.value.trim().toUpperCase(), result: undefined } : item))} /></td>
                  <td>{row.problem ?? (duplicate(row) ? '같은 직원에게 같은 내용의 파일을 이미 골랐어요.' : `md · ${kb(row.file.size)}`)}</td>
                  <td>{row.result ? <span role={row.result.ok ? 'status' : 'alert'}>{row.result.message}
                    {row.result.fileId && <> · <Link to={`/hr/processing?${fileContext(row.result.fileId)}`}>처리 현황</Link></>}</span>
                    : row.problem || duplicate(row) ? '올릴 수 없음' : EMPLOYEE_ID.test(row.employeeId) ? '올릴 수 있음' : '사번을 입력해 주세요'}</td>
                </tr>)}</tbody>
              </table></div>}
          </>}
        </section>
        <section className="card">
          <h2 className="section-title">검증 요약</h2>
          <p>고른 파일 {picked.length}개</p><p>전송 가능 {sendable}개</p>
          <p>중복 {picked.filter(duplicate).length}개 · 올릴 수 없음 {picked.filter(row => row.problem).length}개</p>
          <p>올림 {picked.filter(row => row.result?.ok).length}개 · 실패 {picked.filter(row => row.result && !row.result.ok).length}개</p>
          {hr && <button className="btn btn-primary" disabled={!sendable || sending} onClick={() => void upload()}>{sending ? '올리는 중…' : `${sendable}개 올리기`}</button>}
          {picked.length > 0 && !sending && <button className="btn" onClick={() => setPicked([])}>목록 비우기</button>}
        </section>
      </div>
    </div>
  )
}

export function ExtractionPage() {
  const { user } = useAuth()
  const hr = user?.role === 'hr'   // 경력 처리 현황·정규화 검토는 HR 화면이라 팀장에게는 링크를 보이지 않는다
  const files = useServiceQuery(getProfileFiles)
  const [params, setParams] = useSearchParams()
  const items = files.data ?? []
  const requested = params.get('fileId')
  const active = requested ?? items[0]?.id ?? ''
  const context = active ? fileContext(active) : ''
  return <div className={`${styles.page} ${styles.fitPage}`}>
    <PageHeader title="프로필 항목 추출 결과" description="원문에서 경력 항목과 출처를 확인합니다." actions={active && <Link className={`${link} btn-primary`} to={`/career/normalization?${context}`}>정규화 결과 보기 <img src={arrow} alt="" /></Link>} />
    {files.loading ? <LoadingState /> : files.error ? <RetryState title="경력 파일을 불러오지 못했습니다." onRetry={files.refresh} />
      : <label className={styles.fileSelect}>경력 파일 <select className="input" value={active} onChange={event => setParams({ fileId: event.target.value })}>
        {!items.length && <option value="">처리된 경력 파일 없음</option>}
        {requested && !items.some(file => file.id === requested) && <option value={requested}>파일을 찾을 수 없음</option>}
        {items.map(file => <option key={file.id} value={file.id}>{file.title}</option>)}
      </select></label>}
    {active && !files.loading && !files.error ? <ExtractionDetail key={active} fileId={active} hr={hr} /> : !files.loading && !files.error && <EmptyState>처리된 경력 파일이 없습니다.</EmptyState>}
    {hr && <Link className={`${link} ${styles.back}`} to={`/hr/processing?${context}`}>← 경력 처리 현황</Link>}
  </div>
}

function ExtractionDetail({ fileId, hr }: { fileId: string; hr: boolean }) {
  const query = useServiceQuery(useCallback(() => getFileExtraction(fileId), [fileId]))
  const [page, setPage] = useState(1)
  if (query.loading) return <LoadingState />
  if (query.error) return <RetryState title="추출 결과를 불러오지 못했습니다." onRetry={query.refresh} />
  if (!query.data) return <EmptyState>경력 파일을 찾을 수 없습니다.</EmptyState>
  const { file, rows, markdown, decisions } = query.data
  const { items: visible, page: current, pages } = slicePage(rows, page, 20)
  return <div className={`${styles.reviewLayout} ${styles.extractionLayout}`}>
    <section className={`card ${styles.extractionPanel}`}><h2 className="section-title">원문 · {file.name}</h2>
      {markdown ? <pre className={styles.source}>{markdown}</pre> : rows.length ? <div className={styles.source}>{rows.map(row =>
        <p key={row.rowId}><b>{row.line}행</b> · {Object.entries(row.cells).map(([key, value]) => `${key}: ${value}`).join(' / ')}</p>)}</div>
        : <EmptyState>보존된 원문이 없습니다.</EmptyState>}
    </section>
    <section className={`card ${styles.extractionPanel}`}><h2 className="section-title">추출된 경력 항목</h2>
      {!rows.length ? <EmptyState>추출된 항목이 없습니다.</EmptyState> : <>
        <ol className={styles.extractList}>{visible.map(row => {
          const rowDecisions = decisions?.filter(d => d.sourceRowId === row.rowId) ?? []
          return <li key={row.rowId} className={styles.extractItem}>
            <span className={styles.extractLine}>{row.line}행</span>
            <dl className={styles.extractFields}>{Object.entries(row.cells).filter(([, value]) => value).map(([key, value]) =>
              <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
            {/* 서버 판정(API-024): 이 행에서 나온 표기 → 표준 항목 */}
            {rowDecisions.length > 0 && <ul className={styles.decisionList} aria-label="정규화 판정">{rowDecisions.map(d => <li key={d.decisionId}>
              <span className="muted">{d.rawText}</span> → <b>{d.standardName ?? '표준 없음'}</b>
              <span className={`chip ${DECISION_CHIP[d.status] ?? ''}`}>{DECISION_LABEL[d.status] ?? d.status}</span></li>)}</ul>}
          </li>
        })}</ol>
        <Pager page={current} pages={pages} onPage={setPage}><span>총 {rows.length}개 · {current} / {pages} 페이지</span></Pager>
      </>}
      {hr && <Link className={link} to={`/hr/review?${fileContext(fileId)}&status=pending`}>정규화 검토로</Link>}
    </section>
  </div>
}
