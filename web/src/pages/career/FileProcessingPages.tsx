import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getFiles, getMemberResult } from '../../services/files'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { RetryState } from '../../components/Feedback'
import { useAuth } from '../../contexts/AuthContext'
import type { MemberResult } from '../../types'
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
        <div><h1 className="page-title">경력 업로드</h1><p className="page-sub">경력 파일의 형식·중복·민감정보 사전 검증 결과를 확인합니다.</p></div>
        <Link className={`${link} btn-primary`} to="/career/extraction">항목 추출 결과 보기 <img src={arrow} alt="" /></Link>
      </header>
      <div className={`${styles.reviewLayout} ${styles.batchLayout}`}>
        <section className="card"><h2 className="section-title">로컬 사전 검증</h2>
          <p className={styles.sampleSummary}>등록된 검증 결과가 없습니다.</p>
          <ResultsTable columns={['파일', '직원', '형식·용량', '민감정보', '결과']} rows={[]} />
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
  const { user } = useAuth()
  const files = useServiceQuery(getFiles)
  const items = files.data ?? []
  const [active, setActive] = useState('')
  const [member, setMember] = useState<MemberResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef(0)

  async function select(id: string, memberId: string | null) {
    const selection = ++request.current
    setActive(id)
    setMember(null)
    setError('')
    setLoading(Boolean(memberId))
    try {
      const result = memberId ? await getMemberResult(memberId) : null
      if (selection !== request.current) return
      setMember(result)
      if (memberId && !result) setError('추출된 경력 항목이 없습니다.')
    } catch {
      if (selection === request.current) setError('추출 결과를 불러오지 못했습니다.')
    } finally {
      if (selection === request.current) setLoading(false)
    }
  }

  const rows = (member?.rows ?? []).slice(0, 20).map(row => [
    ...['project', 'company', 'role', 'skill'].map(type => row.decisions.filter(d => d.entityType === type).map(d => d.originalText).join(' · ') || '–'),
    [row.startDate, row.endDate].filter(Boolean).join('–') || '기간 없음',
    row.decisions.some(d => d.status === 'pending') ? '확인 필요' : '추출 완료',
  ])

  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div><h1 className="page-title">프로필 항목 추출 결과</h1><p className="page-sub">원문에서 프로젝트·고객사·역할·기술·기간을 확인합니다.</p></div>
        <Link className={`${link} btn-primary`} to={user?.role === 'hr' ? '/hr/review' : '/career/normalization'}>정규화 결과 보기 <img src={arrow} alt="" /></Link>
      </header>
      <div className={styles.filters} role="group" aria-label="경력 파일">
        {files.loading && <p role="status">불러오는 중…</p>}
        {Boolean(files.error) && <RetryState title="경력 파일을 불러오지 못했습니다." onRetry={files.refresh} />}
        {items.map(file => (
          <button key={file.id} className={`btn ${active === file.id ? 'btn-primary' : ''}`} aria-pressed={active === file.id}
            onClick={() => { void select(file.id, file.memberId) }}>{file.name}</button>
        ))}
        {!files.loading && !files.error && items.length === 0 && <p className="muted">처리된 경력 파일이 없습니다.</p>}
      </div>
      <div className={styles.reviewLayout}>
        <section className="card"><h2 className="section-title">원문 · 경력 섹션</h2>
          {member ? <><p>{member.fileName}</p><p>{member.rows[0]?.decisions.map(d => d.originalText).join(' · ')}</p></>
            : <p className="muted">확인할 원문이 없습니다.</p>}
        </section>
        <section className="card"><h2 className="section-title">추출된 경력 항목</h2>
          {loading ? <p role="status">불러오는 중…</p> : rows.length ? (
            <ResultsTable columns={['프로젝트', '고객사', '역할', '기술', '기간', '상태']} rows={rows} />
          ) : <p className="muted">{error || '추출된 항목이 없습니다.'}</p>}
          {!loading && <p className="muted">표시 {rows.length}개 · 확인 필요 {rows.filter(row => row.at(-1) === '확인 필요').length}개</p>}
        </section>
      </div>
      <Link className={`${link} ${styles.back}`} to="/career/file-processing">← 경력 업로드</Link>
    </div>
  )
}
