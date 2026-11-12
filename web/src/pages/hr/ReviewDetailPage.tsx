import { useNavigate, useParams } from 'react-router-dom'
import { mockReviewItems } from '../../mock/data'

export function ReviewDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const item = mockReviewItems.find(r => r.id === id)

  if (!item) {
    return (
      <div>
        <button onClick={() => navigate('/hr')} style={backBtnStyle}>← 대시보드로 돌아가기</button>
        <p>항목을 찾을 수 없습니다.</p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <button onClick={() => navigate('/hr')} style={backBtnStyle}>← 대시보드로 돌아가기</button>
      <h2 style={{ margin: '0 0 24px' }}>정규화 검토 상세</h2>

      <div style={{ background: '#fff', borderRadius: 8, padding: 24, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
        <Row label="엔티티 유형" value={item.entityType} />
        <Row label="원본 표현" value={item.originalText} />
        <Row label="표준 후보" value={item.standardCandidate} />
        <Row label="확신도" value={`${Math.round(item.confidence * 100)}%`} />
        <Row label="현재 상태" value={item.status} />
        <div style={{ marginTop: 16, padding: 16, background: '#f8f9fa', borderRadius: 6, fontSize: 13, color: '#888', border: '1px dashed #ddd' }}>
          AI 판정 근거 — BE 연동 후 채워질 영역
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
        <button style={{ padding: '8px 24px', background: '#52c41a', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 14 }}>승인</button>
        <button style={{ padding: '8px 24px', background: '#ff4d4f', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 14 }}>반려</button>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', padding: '10px 0', borderBottom: '1px solid #f0f0f0' }}>
      <span style={{ width: 120, color: '#888', fontSize: 13, flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: 14 }}>{value}</span>
    </div>
  )
}

const backBtnStyle: React.CSSProperties = {
  marginBottom: 20,
  background: 'none',
  border: '1px solid #ddd',
  padding: '6px 14px',
  cursor: 'pointer',
  borderRadius: 4,
  fontSize: 13,
}
