import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getReviewList } from '../../services/reviews'
import { getFiles } from '../../services/files'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState } from '../../components/Feedback'
import { ENTITY_LABEL } from './reviewLabels'
import { REVIEW_STATUS } from '../../domain/reviews'
import type { EntityType } from '../../types'
import { ReviewDetailPanel } from './ReviewDetailPage'
import { ReviewResultsPage } from './ReviewResultsPage'
import styles from './ReviewWorkspace.module.css'

export function ReviewListPage({ readOnly = false }: { readOnly?: boolean }) {
  return readOnly ? <ReviewResultsPage readOnly /> : <ReviewWorkspace />
}

function ReviewWorkspace() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const [type, setType] = useState<EntityType | ''>('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('count')
  const [page, setPage] = useState(1)
  const [notice, setNotice] = useState('')
  const result = useServiceQuery(useCallback(async () => {
    const [items, files] = await Promise.all([getReviewList(), getFiles()])
    return { items, files }
  }, []))
  const all = result.data?.items ?? []
  const items = all.filter(item => (!type || type === item.entityType)
    && item.originalText.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    && (status === 'all' || (status === 'pending' ? item.status === 'pending' : item.status !== 'pending')))
    .sort((a, b) => sort === 'confidence' ? a.confidence - b.confidence : sort === 'recent' ? b.createdAt.localeCompare(a.createdAt) : b.occurrenceCount - a.occurrenceCount)
  const pages = Math.max(1, Math.ceil(items.length / 10))
  const currentPage = Math.min(page, pages)
  const visible = items.slice((currentPage - 1) * 10, currentPage * 10)
  const selected = params.get('group') ?? id ?? visible[0]?.id ?? ''
  const files = result.data?.files ?? []
  function select(group: string) { setParams({ group }) }
  return <div className={styles.page}>
    <header className="page-head"><div><h1 className="page-title">정규화 검토</h1>
      <p className="page-sub">같은 표기를 묶어서 한 번에 판정해요.</p></div>
      <div className={styles.actions}><Link className="btn" to="/hr/review/history">판정 이력</Link><Link className="btn" to="/hr">← HR 대시보드</Link></div>
    </header>
    <div role="status">{notice}</div>
    <div className={styles.reviewGrid}>
      <section className={styles.panel} aria-label="검토 대상 목록">
        <div className={styles.actions}><span className="badge">처리 중 {files.filter(file => file.status === 'processing').length}파일</span>
          <span className="badge badge-recheck">검토 대기 {all.filter(item => item.status === 'pending').length}묶음</span>
          <span className="badge badge-human">처리 실패 {files.filter(file => file.status === 'error').length}파일</span></div>
        <div className={styles.filters}><nav aria-label="엔티티 유형">{(['', 'company', 'project', 'skill', 'role'] as const).map(value => <button key={value} aria-pressed={type === value} className={type === value ? styles.activeChip : styles.chip} onClick={() => { setType(value); setPage(1) }}>{value ? ENTITY_LABEL[value] : '전체'}</button>)}</nav>
          <input type="search" className="input" aria-label="원문 표기 검색" placeholder="원문 표기 검색" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></div>
        <div className={styles.filters}><label>검토 상태 <select value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}><option value="all">전체</option><option value="pending">검토 대기</option><option value="done">검토 완료</option></select></label></div>
        {result.loading ? <p role="status">불러오는 중…</p> : result.error ? <RetryState title="검토 목록을 불러오지 못했습니다." onRetry={result.refresh} /> : !items.length ? <EmptyState>검토 대상 묶음이 없습니다.</EmptyState> : <div className={styles.tableWrap}><table className={`table ${styles.table}`}>
          <thead><tr><th>원문 표기 묶음</th><th>유형</th><th>발생</th><th>1순위 후보</th><th>확신도</th></tr></thead><tbody>{visible.map(item => <tr key={item.id} className={selected === item.id ? styles.selected : ''}>
            <td><button className={styles.rowButton} aria-pressed={selected === item.id} onClick={() => select(item.id)}>{item.originalText}</button><small>{REVIEW_STATUS[item.status]}</small></td><td>{ENTITY_LABEL[item.entityType]}</td><td>{item.occurrenceCount}건</td><td>{item.standardId ? `${item.standardId} ${item.standardCandidate}` : '— 신규 후보'}</td><td><span className={`badge ${item.confidence < .6 ? 'badge-human' : 'badge-recheck'}`}>{item.confidence.toFixed(2)}</span></td>
          </tr>)}</tbody></table></div>}
        <footer className={styles.pagination}><label>정렬 <select value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="count">발생 건수 많은 순</option><option value="confidence">확신도 낮은 순</option><option value="recent">최신순</option></select></label><span>{currentPage} / {pages} 페이지</span><button className="btn" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>이전</button><button className="btn" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>다음</button></footer>
      </section>
      <section className={styles.panel} aria-label="선택 묶음 상세">{selected ? <ReviewDetailPanel key={`${selected}:${params.get('standard')}`} id={selected} registeredId={params.get('standard')} onSaved={() => { setParams({ group: selected }, { replace: true }); setNotice('판정 결과를 저장했습니다.'); result.refresh() }} /> : <EmptyState>목록에서 검토할 묶음을 선택해 주세요.</EmptyState>}</section>
    </div>
  </div>
}
