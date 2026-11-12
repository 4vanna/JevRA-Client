import { useNavigate, useParams } from 'react-router-dom'
import { mockReviewItems } from '../../mock/data'
import styles from './ReviewDetail.module.css'

export function ReviewDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const item = mockReviewItems.find(r => r.id === id)

  if (!item) {
    return (
      <div>
        <button className={styles.back} onClick={() => navigate('/hr')}>← 대시보드로</button>
        <p style={{ color: 'var(--mute)' }}>항목을 찾을 수 없습니다.</p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <button className={styles.back} onClick={() => navigate('/hr')}>← 대시보드로 돌아가기</button>
      <h2 className={styles.heading}>정규화 검토 상세</h2>

      <div className={styles.card}>
        <Row label="엔티티 유형"  value={item.entityType} />
        <Row label="원본 표현"    value={item.originalText} />
        <Row label="표준 후보"    value={item.standardCandidate} />
        <Row label="확신도"       value={`${Math.round(item.confidence * 100)}%`} />
        <Row label="현재 상태"    value={item.status} />
        <div className={styles.placeholder}>AI 판정 근거 — BE 연동 후 채워질 영역</div>
      </div>

      <div className={styles.actions}>
        <button className={styles.btnOk}>승인</button>
        <button className={styles.btnBad}>반려</button>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.row}>
      <span className={styles.rowLabel}>{label}</span>
      <span>{value}</span>
    </div>
  )
}
