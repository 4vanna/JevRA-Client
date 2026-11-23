import { useCallback, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getReview, submitReview } from '../../services/reviews'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState, Toast } from '../../components/Feedback'
import { getStandards } from '../../services/standards'
import { Icon } from '../../components/Icon'
import type { SourceRow } from '../../types'
import { ENTITY_LABEL, confidenceBadge } from './reviewLabels'
import styles from './ReviewDetail.module.css'

const text = (v: string) => v.split('<br>').join('\n')

// Figma 01-1 정규화 검토 · 항목 상세
export function ReviewDetailPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const registeredId = params.get('standard')
  const query = useServiceQuery(useCallback(async () => {
    const item = await getReview(id)
    const rows = item ? await getStandards(item.entityType) : []
    return { item, registered: rows.find(([standard]) => standard === registeredId) }
  }, [id, registeredId]))
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (!query.data) return <RetryState title="검토 항목을 불러오지 못했습니다." onRetry={query.refresh} />
  return <ReviewDetail key={`${id}-${registeredId}`} {...query.data} />
}

function ReviewDetail({ item, registered }: { item: Awaited<ReturnType<typeof getReview>>; registered?: string[] }) {
  const navigate = useNavigate()
  const [standardId, setStandardId] = useState(registered?.[0] ?? item?.correctedStandardId ?? item?.standardId ?? item?.candidates[0]?.standardId ?? '')
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')
  const [toast, setToast] = useState<string | null>(null)

  const back = <button className="btn" onClick={() => navigate('/hr/review')}><Icon name="arrow-left" /> 정규화 검토</button>
  if (!item) {
    return (
      <div>
        <div className="page-head"><h1 className="page-title">정규화 검토 · 항목 상세</h1>{back}</div>
        <div className="card"><EmptyState>검토 항목을 찾을 수 없습니다.</EmptyState></div>
      </div>
    )
  }

  const badge = confidenceBadge(item)
  const top = item.candidates[0]
  const done = item.status !== 'pending'
  const save = async () => {
    if (saving) return
    setSaving(true)
    try {
      await submitReview(item.id, standardId, note)
      navigate('/hr/review', { state: { reviewed: true } })
    } catch { setToast('검토 결과를 저장하지 못했습니다.') } finally { setSaving(false) }
  }

  return (
    <div>
      <div className="crumb">HR 대시보드 / 정규화 검토 / 항목 상세</div>
      <div className="page-head">
        <div>
          <h1 className="page-title">정규화 검토 · 항목 상세</h1>
          <p className="page-sub">원문과 표준 후보를 비교해 검토 결과를 저장합니다.</p>
        </div>
        {back}
      </div>

      <div className={styles.grid}>
        <section className="card">
          <div className={styles.badges}>
            <span className="badge badge-type">{ENTITY_LABEL[item.entityType]}</span>
            <span className={badge.className}>{badge.text}</span>
            {item.reviewReason === 'new' && <span className="badge">신규 등록 후보</span>}
          </div>
          <h2 className="section-title">원문 표기 → Jev 정규화 결과</h2>
          <div className={styles.compare}>
            <div className={styles.box}><span className="small muted">원문</span><b>{item.originalText}</b></div>
            <Icon name="arrow-right" />
            <div className={styles.box}>
              <span className="small muted">{item.standardId ?? '표준 없음'}</span>
              <b>{item.standardCandidate || '표준 목록에 없음'}</b>
            </div>
          </div>

          <h2 className="section-title">비교한 후보</h2>
          {item.candidates.length === 0 ? <p className="muted">비교할 표준 후보가 없습니다.</p> : (
            <ol className={styles.candidates}>
              {item.candidates.map((c, i) => (
                <li key={c.standardId}>
                  <div className={styles.candHead}>
                    <span>{i + 1}위 <b>{c.standardId}</b> {c.name}</span>
                    <span>{c.score.toFixed(2)}</span>
                  </div>
                  <div className={styles.bar}><div style={{ width: `${c.score * 100}%` }} /></div>
                </li>
              ))}
            </ol>
          )}

          <h2 className="section-title">판정 근거</h2>
          <p className={styles.reason}>{item.reason}</p>
          <p className="small muted">같은 표기 {item.occurrenceCount}건 · 대상 {item.memberIds.join(', ')}</p>
        </section>

        <section className="card">
          <h2 className="section-title">원문 위치</h2>
          <p className="muted">{item.context.fileName} · {item.context.row.line}행</p>
          <ContextRow row={item.context.previousRow} dim />
          <ContextRow row={item.context.row} />
          <ContextRow row={item.context.nextRow} dim />

          <label className="label" htmlFor="final">최종 정규화 값</label>
          <select
            id="final" className="input" value={standardId} disabled={done || (!top && !registered)}
            onChange={e => setStandardId(e.target.value)}
          >
            {!top && !registered && <option value="">표준 후보 없음 · 신규 표준 등록 필요</option>}
            {registered && !item.candidates.some(c => c.standardId === registered[0]) &&
              <option value={registered[0]}>{registered[0]} {registered[1]}</option>}
            {item.candidates.map(c => <option key={c.standardId} value={c.standardId}>{c.standardId} {c.name}</option>)}
          </select>

          <label className="label" htmlFor="note" style={{ marginTop: 12 }}>검토 메모</label>
          <textarea
            id="note" className="input" placeholder="필요한 경우 메모를 남기세요" disabled={done}
            value={note} onChange={e => setNote(e.target.value)}
          />

          <div className={styles.actions}>
            <button className="btn btn-primary" disabled={saving || done || !standardId} onClick={save}>검토 저장</button>
            <button className="btn" disabled={saving || done} onClick={() => navigate(`/hr/standards/new?review=${encodeURIComponent(item.id)}`)}>신규 표준 등록</button>
          </div>
          {done && <p className="small muted">{item.reviewedAt} 검토 완료된 항목입니다.</p>}
        </section>
      </div>

      {toast && <Toast title={toast} onClose={() => setToast(null)} />}
    </div>
  )
}

// 원문 위치에 보여 줄 칸 (주요성과 같은 긴 줄글은 제외)
const KEY_CELLS = ['프로젝트', '고객사', '수행역할', '보유기술', '시작일', '종료일']

function ContextRow({ row, dim }: { row: SourceRow | null; dim?: boolean }) {
  if (!row) return null
  const cells = KEY_CELLS.map(k => [k, row.cells[k]] as const).filter(([, v]) => v && v !== '-')
  return (
    <dl className={`${styles.row} ${dim ? styles.dim : ''}`}>
      <span className="small muted">{row.line}행</span>
      {(dim ? cells.slice(0, 3) : cells).map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{text(v)}</dd></div>
      ))}
    </dl>
  )
}
