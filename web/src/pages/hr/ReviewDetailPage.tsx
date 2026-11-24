import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { getReview, getReviewContexts, submitReview } from '../../services/reviews'
import { getStandards } from '../../services/standards'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { useAuth } from '../../contexts/AuthContext'
import { EmptyState, RetryState } from '../../components/Feedback'
import { ENTITY_LABEL } from './reviewLabels'
import { REVIEW_STATUS } from '../../domain/reviews'
import type { ReviewDecision } from '../../domain/reviews'
import type { ReviewDetail, SourceRow } from '../../types'
import styles from './ReviewWorkspace.module.css'

export function ReviewDetailPanel({ id, registeredId, onSaved }: { id: string; registeredId: string | null; onSaved: () => void }) {
  const query = useServiceQuery(useCallback(async () => {
    const item = await getReview(id)
    const [standards, contexts] = item ? await Promise.all([getStandards(item.entityType), getReviewContexts(id)]) : [[], []]
    return { item, standards, contexts }
  }, [id]))
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (query.error) return <RetryState title="묶음 상세를 불러오지 못했습니다." onRetry={query.refresh} />
  if (!query.data?.item) return <div><EmptyState>검토 항목을 찾을 수 없습니다.</EmptyState><Link className="btn" to="/hr/review">정규화 검토 목록</Link></div>
  return <Detail data={query.data as DetailData} registeredId={registeredId} onSaved={() => { query.refresh(); onSaved() }} />
}
type DetailData = { item: ReviewDetail; standards: string[][]; contexts: Awaited<ReturnType<typeof getReviewContexts>> }

function rowText(row: SourceRow | null) { return row ? Object.entries(row.cells).filter(([, value]) => value && value !== '-').map(([key, value]) => `${key}: ${value.replaceAll('<br>', '\n')}`).join(' / ') : '원문 문맥을 조회할 수 없습니다.' }

function Detail({ data: { item, standards, contexts }, registeredId, onSaved }: { data: DetailData; registeredId: string | null; onSaved: () => void }) {
  const { user } = useAuth()
  const registered = standards.find(row => row[0] === registeredId)
  const [standardId, setStandardId] = useState(registered?.[0] ?? (item.status === 'excluded' ? '' : item.correctedStandardId ?? item.standardId ?? item.candidates[0]?.standardId ?? ''))
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [exclude, setExclude] = useState(false)
  const [registrationApplied, setRegistrationApplied] = useState(false)
  const candidates = [...item.candidates].sort((a, b) => b.score - a.score).slice(0, 10)
  const matching = standards.filter(row => row.some(value => value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))
  const current = item.status === 'excluded' ? null : item.correctedStandardId ?? item.standardId
  const changed = standardId !== current
  const newlyRegistered = Boolean(registered && standardId === registeredId && !registrationApplied)
  const requiresReason = exclude || (changed && !newlyRegistered)
  const selectedName = standards.find(row => row[0] === standardId)?.[1] ?? candidates.find(candidate => candidate.standardId === standardId)?.name
  async function save(decision: ReviewDecision) {
    if (saving) return
    setSaving(true); setError(''); setMessage('')
    try {
      await submitReview(item.id, { decision, standardId: decision === 'exclude' ? null : standardId, note, actor: user?.name ?? '' })
      setRegistrationApplied(true); setMessage('판정 결과를 저장했습니다.'); onSaved()
    } catch (error) { setError(error instanceof Error ? error.message : '판정 결과를 저장하지 못했습니다.') }
    finally { setSaving(false) }
  }
  return <>
    <div className={styles.actions}><h2>“{item.originalText}” · {ENTITY_LABEL[item.entityType]}</h2><span className="badge">{item.occurrenceCount}건 · 파일 {new Set(item.sources.map(source => source.fileId)).size}개</span><span className="badge badge-recheck">{REVIEW_STATUS[item.status]}</span></div>
    <h3>원문 문맥</h3>
    {(showAll ? contexts : contexts.slice(0, 2)).map((context, index) => <div className={styles.context} key={`${context.fileId}:${context.line}:${index}`}><span>{context.fileName} {context.line}행</span><div><p>{rowText(context.row)}</p><details><summary>앞뒤 문맥 보기</summary>{context.previousRow && <p>{context.previousRow.line}행 · {rowText(context.previousRow)}</p>}{context.nextRow && <p>{context.nextRow.line}행 · {rowText(context.nextRow)}</p>}{!context.previousRow && !context.nextRow && <p>추가 문맥이 없습니다.</p>}</details></div></div>)}
    {contexts.length > 2 && <button className={styles.more} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? '문맥 접기' : `+ ${contexts.length - 2}건 더 보기`}</button>}
    <h3>표준 후보 상위 10개</h3>
    {!candidates.length ? <p className="muted">표준 후보가 없습니다. 기존 표준을 검색하거나 신규 표준을 등록해 주세요.</p> : <div className={styles.tableWrap}><table className={`table ${styles.table}`}><thead><tr><th aria-label="선택" /><th>ID</th><th>공식명</th><th>점수</th><th>판정 근거</th></tr></thead><tbody>{candidates.map(candidate => <tr key={candidate.standardId} className={!exclude && standardId === candidate.standardId ? styles.selected : ''}><td><input type="radio" name="candidate" aria-label={`${candidate.standardId} ${candidate.name} 선택`} checked={!exclude && standardId === candidate.standardId} disabled={saving} onChange={() => { setStandardId(candidate.standardId); setExclude(false) }} /></td><td>{candidate.standardId}</td><td>{candidate.name}</td><td>{candidate.score.toFixed(2)}</td><td>{candidate.reason ?? (typeof candidate.attrs.reason === 'string' ? candidate.attrs.reason : '개별 판정 근거 없음')}</td></tr>)}</tbody></table></div>}
    <p className={styles.reason}>Jev 판정: {item.reason || '판정 근거가 제공되지 않았습니다.'} · 확신도 {item.confidence.toFixed(2)}</p>
    {searchOpen && <section aria-label="다른 표준 검색"><label className="label" htmlFor="standard-search">표준 ID 또는 명칭 검색</label><input id="standard-search" className="input" value={search} onChange={event => setSearch(event.target.value)} />
      <label className="label" htmlFor="final-standard">기존 표준 선택</label><select id="final-standard" className="input" value={standardId} disabled={saving} onChange={event => { setStandardId(event.target.value); setExclude(false) }}><option value="">표준 선택</option>{!matching.some(row => row[0] === standardId) && standardId && <option value={standardId}>{standardId} {selectedName}</option>}{matching.map(([id, name]) => <option key={id} value={id}>{id} {name}</option>)}</select>{!matching.length && <p className="small muted">검색된 표준이 없습니다.</p>}</section>}
    {registered && <p className="small">새로 등록한 표준: {registered[0]} {registered[1]} · 연결할 표준으로 선택되었습니다.</p>}
    <p className="small muted">적용 범위: 같은 표기 {item.occurrenceCount}건 · 대상 {item.memberIds.join(', ') || '없음'}<br />선택 묶음 전체에 적용되며 원문과 출처를 보관합니다.</p>
    <label className="label" htmlFor="review-note">판정 메모{requiresReason ? ' (사유 필수)' : ' (선택)'}</label>
    <textarea id="review-note" className="input" value={note} disabled={saving} aria-required={requiresReason} onChange={event => setNote(event.target.value)} />
    <div className={styles.actions}><button className="btn" disabled={saving} aria-pressed={exclude} onClick={() => setExclude(!exclude)}>엔티티로 만들지 않음</button><Link className="btn" aria-disabled={saving} onClick={event => { if (saving) event.preventDefault() }} to={`/hr/standards/new?review=${encodeURIComponent(item.id)}`}>신규 표준으로 등록</Link><button className="btn" disabled={saving} aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>다른 표준 검색</button>
      <button className="btn btn-primary" disabled={saving || (!exclude && !standardId) || (requiresReason && !note.trim())} onClick={() => void save(exclude ? 'exclude' : newlyRegistered ? 'register' : 'link')}>{saving ? '저장 중…' : exclude ? `만들지 않음 · ${item.occurrenceCount}건 저장` : `${standardId || '표준'}에 연결 · ${item.occurrenceCount}건`}</button></div>
    {exclude && <p className="small muted">표준 엔티티를 만들거나 연결하지 않고 원문을 보관합니다.</p>}
    {error && <p role="alert" className={styles.error}>{error}</p>}{message && <p role="status">{message}</p>}
    {item.reviewedAt && <p className="small muted">최근 판정: {new Date(item.reviewedAt).toLocaleString('ko-KR')} · <Link to="/hr/review/history">판정 이력 보기</Link></p>}
  </>
}
