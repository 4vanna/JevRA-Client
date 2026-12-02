import { useCallback, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getProfileFiles, getFileExtraction } from '../../services/files'
import { fileContext } from '../../domain/profileFiles'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState } from '../../components/Feedback'
import arrow from '../../assets/figma/extraction-next.svg'
import styles from './Workflow.module.css'

const link = `btn ${styles.link}`

function ResultsTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <div className={styles.tableArea}>
      <table className="table">
        <thead><tr>{columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>{row.map((text, i) => <td key={i}>{text}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

export function FileValidationPage() {
  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div><h1 className="page-title">경력 업로드</h1><p className="page-sub">로컬에서 파일 형식과 중복을 검증합니다.</p></div>
        <Link className={`${link} btn-primary`} to="/career/extraction">항목 추출 결과 보기 <img src={arrow} alt="" /></Link>
      </header>
      <Link className={link} to="/hr/processing">← 경력 처리 현황</Link>
      <div className={`${styles.reviewLayout} ${styles.batchLayout}`}>
        <section className="card"><h2 className="section-title">로컬 사전 검증</h2>
          <p className={styles.sampleSummary}>등록된 검증 결과가 없습니다.</p>
          <ResultsTable columns={['파일', '직원', '형식·용량', '결과']} rows={[]} />
        </section>
        <section className="card">
          <h2 className="section-title">검증 요약</h2>
          <p>스캔 0개</p><p>전송 가능 0개</p><p>중복 0개 · 빈 파일 0개</p>
          <p className="muted">검증 결과가 준비되면 표시됩니다.</p>
        </section>
      </div>
    </div>
  )
}

export function ExtractionPage() {
  const files = useServiceQuery(getProfileFiles)
  const [params, setParams] = useSearchParams()
  const items = files.data ?? []
  const requested = params.get('fileId')
  const active = requested ?? items[0]?.id ?? ''
  const context = active ? fileContext(active) : ''
  return <div className={styles.page}>
    <header className={styles.row}>
      <div><h1 className="page-title">프로필 항목 추출 결과</h1><p className="page-sub">원문에서 경력 항목과 출처를 확인합니다.</p></div>
      {active && <Link className={`${link} btn-primary`} to={`/career/normalization?${context}`}>정규화 결과 보기 <img src={arrow} alt="" /></Link>}
    </header>
    {files.loading ? <p role="status">불러오는 중…</p> : files.error ? <RetryState title="경력 파일을 불러오지 못했습니다." onRetry={files.refresh} />
      : <label className={styles.fileSelect}>경력 파일 <select className="input" value={active} onChange={event => setParams({ fileId: event.target.value })}>
        {!items.length && <option value="">처리된 경력 파일 없음</option>}
        {requested && !items.some(file => file.id === requested) && <option value={requested}>파일을 찾을 수 없음</option>}
        {items.map(file => <option key={file.id} value={file.id}>{file.title}</option>)}
      </select></label>}
    {active && !files.loading && !files.error ? <ExtractionDetail key={active} fileId={active} /> : !files.loading && !files.error && <EmptyState>처리된 경력 파일이 없습니다.</EmptyState>}
    <Link className={`${link} ${styles.back}`} to={`/hr/processing?${context}`}>← 경력 처리 현황</Link>
  </div>
}

function ExtractionDetail({ fileId }: { fileId: string }) {
  const query = useServiceQuery(useCallback(() => getFileExtraction(fileId), [fileId]))
  const [page, setPage] = useState(1)
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (query.error) return <RetryState title="추출 결과를 불러오지 못했습니다." onRetry={query.refresh} />
  if (!query.data) return <EmptyState>경력 파일을 찾을 수 없습니다.</EmptyState>
  const { file, rows, markdown } = query.data
  const pages = Math.max(1, Math.ceil(rows.length / 20))
  const current = Math.min(page, pages)
  const visible = rows.slice((current - 1) * 20, current * 20)
  return <div className={`${styles.reviewLayout} ${styles.extractionLayout}`}>
    <section className={`card ${styles.extractionPanel}`}><h2 className="section-title">원문 · {file.name}</h2>
      {markdown ? <pre className={styles.source}>{markdown}</pre> : rows.length ? <div className={styles.source}>{rows.map(row =>
        <p key={row.rowId}><b>{row.line}행</b> · {Object.entries(row.cells).map(([key, value]) => `${key}: ${value}`).join(' / ')}</p>)}</div>
        : <EmptyState>보존된 원문이 없습니다.</EmptyState>}
    </section>
    <section className={`card ${styles.extractionPanel}`}><h2 className="section-title">추출된 경력 항목</h2>
      {!rows.length ? <EmptyState>추출된 항목이 없습니다.</EmptyState> : <>
        <div className={styles.tableArea}><table className="table"><thead><tr><th>원문 행</th><th>경력 항목</th></tr></thead>
          <tbody>{visible.map(row => <tr key={row.rowId}><td>{row.line}</td><td>{Object.entries(row.cells).filter(([, value]) => value).map(([key, value]) => <div key={key}><b>{key}</b> · {value}</div>)}</td></tr>)}</tbody>
        </table></div>
        <div className={styles.extractionPager}><span>총 {rows.length}개 · {current} / {pages} 페이지</span>
          <button className="btn" disabled={current <= 1} onClick={() => setPage(current - 1)}>이전</button>
          <button className="btn" disabled={current >= pages} onClick={() => setPage(current + 1)}>다음</button></div>
      </>}
      <Link className={link} to={`/hr/review?${fileContext(fileId)}&status=pending`}>정규화 검토로</Link>
    </section>
  </div>
}
