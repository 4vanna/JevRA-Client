import { useCallback, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { getReviewList } from '../../services/reviews'
import { getProfileFiles } from '../../services/files'
import { pageForIndex, selectPageRow, slicePage } from '../../domain/listPage'
import { fileSummary } from '../../domain/profileFiles'
import { onRowClick } from '../../components/onRowClick'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState } from '../../components/Feedback'
import { confidenceBadge, ENTITY_LABEL, MAIN_ENTITY_TYPES } from './reviewLabels'
import { REVIEW_STATUS } from '../../domain/reviews'
import type { EntityType } from '../../types'
import { ReviewDetailPanel } from './ReviewDetailPage'
import styles from './ReviewWorkspace.module.css'

export function ReviewListPage() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const fileId = params.get('fileId')
  // 'other': 고객사·프로젝트·기술·역할 외 유형(도메인·직무·자격증 등)을 한꺼번에
  const [type, setType] = useState<EntityType | '' | 'other'>('')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState(params.get('status') === 'pending' ? 'pending' : 'all')
  const [sort, setSort] = useState('count')
  const [notice, setNotice] = useState('')
  const result = useServiceQuery(useCallback(() => getReviewList(fileId ?? undefined), [fileId]))
  const fileResult = useServiceQuery(getProfileFiles, { keepPrevious: true })
  const all = result.data ?? []
  function refresh() {
    result.refresh()
    fileResult.refresh()
  }
  // 서버 묶음은 만든 시각이 없어(검토 대기면 빈 값) 최신순에서 검토 대기 묶음을 맨 위에 둔다.
  const recent = (item: { createdAt: string }) => item.createdAt || '\uffff'
  const isMain = (value: EntityType) => (MAIN_ENTITY_TYPES as readonly EntityType[]).includes(value)
  const items = all.filter(item => (!type || (type === 'other' ? !isMain(item.entityType) : type === item.entityType))
    && item.originalText.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    && (status === 'all' || (status === 'pending' ? item.status === 'pending' : item.status !== 'pending')))
    .sort((a, b) => sort === 'confidence' ? a.confidence - b.confidence : sort === 'recent' ? recent(b).localeCompare(recent(a)) : b.occurrenceCount - a.occurrenceCount)
  const requested = params.get('group') ?? id
  // 페이지는 주소에 남겨 뒤로 가기로 이전 페이지·항목이 함께 돌아오게 한다.
  // [이전]·[다음]은 방문 기록을 남기고 그 페이지 첫 항목부터 본다. 필터를 바꿔 1페이지로 갈 때는 기록을 남기지 않는다.
  const page = Number(params.get('page')) || null
  function setPage(next: number, paging = false) {
    const values = new URLSearchParams(params); values.set('page', String(next))
    if (paging) { values.delete('group'); values.delete('standard') }
    setParams(values, { replace: !paging })
  }
  const requestedPage = pageForIndex(items.findIndex(item => item.id === requested), 10)
  const { items: visible, page: currentPage, pages } = slicePage(items, page ?? requestedPage, 10)
  const selected = selectPageRow(visible, requested)?.id ?? visible[0]?.id ?? ''
  const selectionParams = (group: string) => { const next = new URLSearchParams(params); next.set('group', group); next.set('page', String(currentPage)); next.delete('standard'); return next }
  const summary = fileResult.data && fileSummary(fileResult.data.filter(file => !fileId || file.id === fileId))
  return <div className={styles.page}>
    <header className="page-head"><div><div className="crumb"><Link to="/hr">HR 대시보드</Link> / 정규화 검토</div><h1 className="page-title">정규화 검토</h1>
      <p className="page-sub">같은 원문은 한 번에 판정해요.</p></div>
      <div className={styles.actions}><Link className="btn" to="/hr/review/history">판정 이력</Link><Link className="btn" to="/hr">← HR 대시보드</Link></div>
    </header>
    {fileId && <p className="small muted">선택한 경력 파일의 검토 항목 · <Link to={`/hr/processing?${new URLSearchParams({ fileId })}`}>경력 처리 현황으로</Link></p>}
    <div role="status">{notice}</div>
    <div className={styles.reviewGrid}>
      <section className={styles.panel} aria-label="검토 대상 목록">
        <div className={styles.actions}>{summary && <span className="badge">처리 중 {summary.running}파일</span>}
          <span className="badge badge-recheck">검토 대기 {all.filter(item => item.status === 'pending').length}개</span>
          {summary && <span className="badge badge-human">처리 실패 {summary.failed}파일</span>}
          {fileResult.error && <button className="btn" onClick={fileResult.refresh}>파일 처리 현황 다시 불러오기</button>}</div>
        <div className={styles.filters}><nav aria-label="엔티티 유형">{(['', ...MAIN_ENTITY_TYPES, 'other'] as const).map(value => <button key={value} aria-pressed={type === value} className={type === value ? styles.activeChip : styles.chip} onClick={() => { setType(value); setPage(1) }}>{value === 'other' ? '그 외' : value ? ENTITY_LABEL[value] : '전체'}</button>)}</nav>
          <input type="search" className="input" aria-label="원문 표기 검색" placeholder="원문 표기 검색" value={query} onChange={event => { setQuery(event.target.value); setPage(1) }} /></div>
        <div className={styles.filters}><label>검토 상태 <select value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}><option value="all">전체</option><option value="pending">검토 대기</option><option value="done">검토 완료</option></select></label></div>
        {result.loading ? <p role="status">불러오는 중…</p> : result.error ? <RetryState title="검토 목록을 불러오지 못했습니다." onRetry={refresh} /> : !items.length ? <EmptyState>검토 대상이 없습니다.</EmptyState> : <div className={styles.tableWrap}><table className={`table ${styles.table}`}>
          <thead><tr><th>원문 표기</th><th>유형</th><th>발생</th><th>1순위 후보</th><th>확신도</th></tr></thead><tbody>{visible.map(item => {
            const badge = confidenceBadge(item)
            return <tr key={item.id} className={`${styles.clickRow} ${selected === item.id ? styles.selected : ''}`} onClick={event => onRowClick(event, () => setParams(selectionParams(item.id)))}>
              <td><Link className={styles.rowLink} to={`?${selectionParams(item.id)}`} aria-current={selected === item.id ? 'true' : undefined}>{item.originalText}</Link><small>{REVIEW_STATUS[item.status]}</small></td><td>{ENTITY_LABEL[item.entityType]}</td><td>{item.occurrenceCount}건</td><td>{item.standardId ? `${item.standardId} ${item.standardCandidate}` : '— 신규 후보'}</td><td><span className={badge.className}>{badge.text}</span></td>
            </tr>
          })}</tbody></table></div>}
        <footer className={styles.pagination}><label>정렬 <select value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="count">발생 건수 많은 순</option><option value="confidence">확신도 낮은 순</option><option value="recent">최신순</option></select></label><span>{currentPage} / {pages} 페이지</span><button className="btn" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1, true)}>이전</button><button className="btn" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1, true)}>다음</button></footer>
      </section>
      <section className={styles.panel} aria-label="선택 항목 상세">{selected ? <ReviewDetailPanel key={`${selected}:${params.get('standard')}`} id={selected} registeredId={params.get('standard')} onSaved={savedId => { setParams(selectionParams(savedId), { replace: true }); setNotice('판정 결과를 저장했습니다.'); refresh() }} onStale={refresh} /> : <EmptyState>목록에서 검토할 원문을 선택해 주세요.</EmptyState>}</section>
    </div>
  </div>
}
