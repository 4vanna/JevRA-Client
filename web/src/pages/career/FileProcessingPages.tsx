import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { mockFiles, loadMember } from '../../mock'
import { useAuth } from '../../contexts/AuthContext'
import type { MemberResult } from '../../types'
import arrow from '../../assets/figma/extraction-next.svg'
import styles from './Workflow.module.css'

const sampleBatch = [
  ['V0001_경력기술서.docx', '직원 A', 'DOCX · 184 KB', '연락처 2건 마스킹', '전송 가능'],
  ['V0002_경력기술서.docx', '직원 B', 'DOCX · 201 KB', '연락처 1건 마스킹', '전송 가능'],
  ['V0003_경력기술서.docx', '직원 C', 'DOCX · 176 KB', '–', '해시 일치 · 중복 제외'],
  ['V0012_경력기술서.docx', '–', 'DOCX · 0 KB', '–', '빈 파일 · 전송 제외'],
]
const sampleExtraction = [
  ['차세대 PJT', 'HB BANK', 'BE 개발', '스프링부트 · JPA', '2024.01–2024.06', '추출 완료'],
  ['오픈뱅킹 고도화', '새봄은행', '백엔드', 'Spring · Kafka', '2022.03–2023.11', '추출 완료'],
  ['결제 게이트웨이', '한빛카드', '유지보수', 'Java', '기간 없음', '확인 필요'],
]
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
  const navigate = useNavigate()
  return (
    <div className={styles.page}>
      <header className={styles.row}>
        <div><h1 className="page-title">경력 업로드</h1><p className="page-sub">샘플 파일의 형식·중복·민감정보 사전 검증 결과입니다.</p></div>
        <Link className={`${link} btn-primary`} to="/career/extraction">항목 추출 결과 보기 <img src={arrow} alt="" /></Link>
      </header>
      <div className={`${styles.reviewLayout} ${styles.batchLayout}`}>
        <section className="card"><h2 className="section-title">로컬 사전 검증</h2>
          <p className={styles.sampleSummary}>샘플 경력기술서 · DOCX, PDF, XLSX</p>
          <ResultsTable columns={['파일', '직원', '형식·용량', '민감정보', '결과']} rows={sampleBatch} />
        </section>
        <section className="card">
          <h2 className="section-title">검증 요약</h2>
          <p>스캔 4개</p><p>전송 가능 2개</p><p>중복 1개 · 빈 파일 1개</p>
          <p className="muted">샘플 데이터로 처리 흐름을 확인합니다.</p>
          <button className="btn btn-primary" onClick={() => navigate('/career/extraction', { state: { processed: true } })}>샘플 2개 처리 시작</button>
        </section>
      </div>
    </div>
  )
}

export function ExtractionPage() {
  const { user } = useAuth()
  const [active, setActive] = useState('V0001')
  const [expanded, setExpanded] = useState(false)
  const [member, setMember] = useState<MemberResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef(0)
  const initial = [['V0001', '직원 A', null], ['V0002', '직원 B', 'V015'], ['V0004', '직원 D', 'V062']] as const
  const extra = mockFiles.filter(file => !['V015', 'V062'].includes(file.memberId))

  async function select(id: string, memberId: string | null) {
    const selection = ++request.current
    setActive(id)
    setMember(null)
    setError('')
    setLoading(Boolean(memberId))
    try {
      const result = memberId ? await loadMember(memberId) : null
      if (selection !== request.current) return
      setMember(result)
      if (memberId && !result) setError('추출된 경력 항목이 없습니다.')
    } catch {
      if (selection === request.current) setError('추출 결과를 불러오지 못했습니다.')
    } finally {
      if (selection === request.current) setLoading(false)
    }
  }

  const rows = active === 'V0001' ? sampleExtraction : (member?.rows ?? []).slice(0, 20).map(row => [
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
      <div className={styles.filters} role="group" aria-label="샘플 파일">
        {initial.map(([id, label, memberId]) => (
          <button key={id} className={`btn ${active === id ? 'btn-primary' : ''}`} aria-pressed={active === id} onClick={() => { void select(id, memberId) }}>{id} · {label}</button>
        ))}
        <button className="btn" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>다른 샘플 {expanded ? '접기' : '보기'}</button>
        {expanded && extra.map(file => (
          <button key={file.id} className={`btn ${active === file.id ? 'btn-primary' : ''}`} onClick={() => { void select(file.id, file.memberId) }}>{file.name}</button>
        ))}
      </div>
      <div className={styles.reviewLayout}>
        <section className="card"><h2 className="section-title">원문 · 경력 섹션</h2>
          {active === 'V0001' ? <p>2024.01–2024.06 HB BANK 차세대 PJT에서 계정계 API 개발. 스프링부트, JPA 사용.</p>
            : member && <><p>{member.fileName}</p><p>{member.rows[0]?.decisions.map(d => d.originalText).join(' · ')}</p></>}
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
