import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { mockReviewDetails, mockReviewItems } from '../../mock'
import { EmptyState } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import { ENTITY_LABEL, confidenceBadge, standardLabel } from './reviewLabels'

const nameOf = (reviewId: string) => (id: string) =>
  mockReviewDetails[reviewId]?.candidates.find(c => c.standardId === id)?.name

// Figma 01-1 정규화 검토
export function ReviewListPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const q = query.trim().toUpperCase()
  const items = q ? mockReviewItems.filter(r => r.memberIds.some(m => m.includes(q))) : mockReviewItems

  return (
    <div>
      <div className="crumb">HR 대시보드 / 정규화 검토</div>
      <div className="page-head">
        <div>
          <h1 className="page-title">정규화 검토</h1>
          <p className="page-sub">원문 표기와 표준 후보를 비교하고 검토 대기 항목을 확인합니다.</p>
        </div>
        <button className="btn" onClick={() => navigate('/hr')}><Icon name="arrow-left" /> HR 대시보드</button>
      </div>

      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 className="section-title">정규화 결과</h2>
          <input
            className="input" style={{ width: 240, height: 32 }} placeholder="사용자 ID 검색"
            value={query} onChange={e => setQuery(e.target.value)}
          />
        </div>

        {items.length === 0 ? <EmptyState /> : (
          <table className="table">
            <thead>
              <tr><th>행</th><th>사용자 ID</th><th>유형</th><th>원문 표기</th><th>표준 엔티티</th><th>Jev 확신도</th><th>상태</th><th aria-label="이동" /></tr>
            </thead>
            <tbody>
              {items.map(r => {
                const badge = confidenceBadge(r)
                const pending = r.status === 'pending'
                return (
                  <tr
                    key={r.id}
                    className={pending ? 'clickable' : ''}
                    onClick={pending ? () => navigate(`/hr/review/${r.id}`) : undefined}
                  >
                    <td>{r.sources[0]?.line}</td>
                    <td>{r.memberIds[0]}</td>
                    <td>{ENTITY_LABEL[r.entityType]}</td>
                    <td>{r.originalText}</td>
                    <td>{standardLabel(r, nameOf(r.id))}</td>
                    <td><span className={badge.className}>{badge.text}</span></td>
                    <td><span className={`dot ${pending ? '' : 'dot-done'}`}>{pending ? '검토 대기' : '검토 완료'}</span></td>
                    <td style={{ textAlign: 'right' }}>{pending && <Icon name="arrow-right" />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
