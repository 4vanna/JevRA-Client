import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getReviewHistory, historyTracksRegistration, type ReviewHistoryEntry } from '../../services/reviews'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState } from '../../components/Feedback'
import { REVIEW_ACTION } from '../../domain/reviews'
import styles from './ReviewWorkspace.module.css'

const time = (value: string) => new Date(value).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
function before(entry: ReviewHistoryEntry) { return [entry.fromStandardId, entry.fromStandardName].filter(Boolean).join(' ') || '—' }
function after(entry: ReviewHistoryEntry) { return entry.action === 'excluded' ? '엔티티로 만들지 않음 (원문 보관)' : [entry.toStandardId, entry.toStandardName].filter(Boolean).join(' ') || '—' }

export function ReviewHistoryPage() {
  const result = useServiceQuery(getReviewHistory)
  const [filter, setFilter] = useState('all')
  const [key, setKey] = useState('')
  const entries = (result.data ?? []).filter(entry => filter === 'all' || (filter === 'link' ? ['approved', 'modified'].includes(entry.action) : entry.action === filter))
  const selected = entries.find(entry => entry.key === key) ?? entries[0]
  return <div className={styles.page}>
    <header className="page-head"><div><h1 className="page-title">정규화 판정 이력</h1><p className="page-sub">누가 언제 어떤 표기를 기존 표준에 연결·신규 등록·제외했는지 확인해요.</p></div><Link className="btn" to="/hr/review">← 정규화 검토</Link></header>
    <div className={styles.historyGrid}>
      <section className={styles.panel} aria-label="판정 이력 목록"><div className={styles.filters}><nav aria-label="판정 유형">{[['all', '전체'], ['link', '연결'], ...(historyTracksRegistration ? [['registered', '신규 등록']] : []), ['excluded', '만들지 않음']].map(([value, label]) => <button key={value} className={filter === value ? styles.activeChip : styles.chip} aria-pressed={filter === value} onClick={() => { setFilter(value); setKey('') }}>{label}</button>)}</nav><span className="badge">최신순</span></div>
        {result.loading ? <p role="status">불러오는 중…</p> : result.error ? <RetryState title="판정 이력을 불러오지 못했습니다." onRetry={result.refresh} /> : !entries.length ? <EmptyState>판정 이력이 없습니다.</EmptyState> : <div className={styles.tableWrap}><table className={`table ${styles.table}`}><thead><tr><th>시각</th><th>유형</th><th>원문 표기</th><th>변경 전 → 후</th><th>검토자</th><th>사유</th></tr></thead><tbody>{entries.map(entry => <tr key={entry.key} className={entry.key === selected?.key ? styles.selected : ''}><td><button className={styles.rowButton} aria-label={`${entry.originalText} ${time(entry.at)} 판정 상세`} aria-pressed={entry.key === selected?.key} onClick={() => setKey(entry.key)}>{time(entry.at)}</button></td><td><span className={`badge ${['approved', 'modified'].includes(entry.action) ? 'badge-auto' : ''}`}>{REVIEW_ACTION[entry.action]}</span></td><td>{entry.originalText}</td><td>{before(entry)} → {after(entry)}</td><td>{entry.actor}</td><td>{entry.note || '—'}</td></tr>)}</tbody></table></div>}
      </section>
      <section className={styles.panel} aria-label="판정 이력 상세">{selected ? <>
        <h2>{selected.originalText} · {REVIEW_ACTION[selected.action]}</h2>
        <div className={styles.compare}><div className={styles.box}><span>변경 전</span><b>{before(selected)}</b></div><span>→</span><div className={styles.box}><span>변경 후</span><b>{after(selected)}</b></div></div>
        <dl className={styles.info}><dt>검토자</dt><dd>{selected.actor}</dd><dt>시각</dt><dd>{time(selected.at)}</dd><dt>적용 범위</dt><dd>{selected.scope ? `같은 표기 ${selected.scope.occurrenceCount}건 · 파일 ${new Set(selected.scope.sources.map(source => source.fileId)).size}개` : '이전 이력에 적용 범위가 기록되지 않았습니다.'}</dd>{selected.scope && <><dt>대상</dt><dd>{selected.scope.memberIds.join(', ') || '없음'}</dd></>}</dl>
        <div className={styles.box}><b>판정 메모</b><p className={styles.note}>{selected.note || '—'}</p></div>
        <Link className="btn" to={`/hr/review?group=${encodeURIComponent(selected.reviewId)}`}>해당 원문 보기</Link>
      </> : <EmptyState>목록에서 판정 이력을 선택해 주세요.</EmptyState>}</section>
    </div>
  </div>
}
