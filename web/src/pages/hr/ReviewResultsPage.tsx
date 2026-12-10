import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getReviewList } from '../../services/reviews'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { EmptyState, RetryState, LoadingState } from '../../components/Feedback'
import { Icon } from '../../components/Icon'
import { ENTITY_LABEL, confidenceBadge, standardLabel } from './reviewLabels'
import { fileContext } from '../../domain/profileFiles'
import { getProfileFile } from '../../services/files'
import { Chip } from '../../components/Chip'
import { PageHeader } from '../../components/PageHeader'
import { useAuth } from '../../contexts/AuthContext'

// Figma 01-1 정규화 결과 (경력 파일 처리 · 읽기 전용)
export function ReviewResultsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const fileId = params.get('fileId')
  const file = useServiceQuery(useCallback(() => fileId ? getProfileFile(fileId) : Promise.resolve(null), [fileId]))
  const [query, setQuery] = useState('')
  const reviews = useServiceQuery(useCallback(() => getReviewList(fileId ?? undefined), [fileId]))
  const allItems = reviews.data ?? []
  const q = query.trim().toUpperCase()
  const items = q ? allItems.filter(r => r.memberIds.some(m => m.includes(q))) : allItems

  return (
    <div>
      <PageHeader spaced title="정규화 결과" description="원문 표기와 표준 후보를 비교하고 검토 대기 항목을 확인합니다." breadcrumb={"경력 파일 처리 / 정규화 결과"} actions={<>
        <button className="btn" onClick={() => navigate(`/career/extraction${fileId ? `?${fileContext(fileId)}` : ''}`)}><Icon name="arrow-left" /> 항목 추출 결과</button>
      </>} />

      {fileId && <div className="small muted">{file.loading ? <LoadingState inline /> : file.error ? <RetryState title="선택한 파일을 불러오지 못했습니다." onRetry={file.refresh} inline /> : file.data?.title ?? <EmptyState inline>파일을 찾을 수 없습니다.</EmptyState>}{/* HR 전용 화면 링크는 팀장에게 보이지 않는다 */}{user?.role === 'hr' && <> · <Link to={`/hr/processing?${fileContext(fileId)}`}>경력 처리 현황으로</Link> · <Link to={`/hr/review?${fileContext(fileId)}&status=pending`}>정규화 검토로</Link></>}</div>}
      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2 className="section-title">정규화 결과</h2>
          <input
            className="input" style={{ width: 240, height: 32 }} aria-label="사용자 ID 검색" placeholder="사용자 ID 검색"
            value={query} onChange={e => setQuery(e.target.value)}
          />
        </div>

        {reviews.loading ? <LoadingState /> : reviews.error ? <RetryState title="정규화 결과를 불러오지 못했습니다." onRetry={reviews.refresh} /> : items.length === 0 ? <EmptyState /> : (
          <table className="table">
            <thead>
              <tr><th>행</th><th>사용자 ID</th><th>유형</th><th>원문 표기</th><th>표준 엔티티</th><th>Jev 확신도</th><th>상태</th></tr>
            </thead>
            <tbody>
              {items.map(r => {
                const badge = confidenceBadge(r)
                const pending = r.status === 'pending'
                return (
                  <tr key={r.id}>
                    <td>{(fileId ? r.sources.find(source => source.fileId === fileId) : r.sources[0])?.line}</td>
                    <td>{file.data?.memberId ?? r.memberIds[0]}</td>
                    <td>{ENTITY_LABEL[r.entityType]}</td>
                    <td>{r.originalText}</td>
                    <td>{standardLabel(r, () => r.correctedStandardName)}</td>
                    <td><Chip variant={badge.variant}>{badge.text}</Chip></td>
                    <td><span className={`dot ${pending ? '' : 'dot-done'}`}>{pending ? '검토 대기' : '검토 완료'}</span></td>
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
