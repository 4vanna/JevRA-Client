import { useNavigate } from 'react-router-dom'
import { mockFiles, mockReviewItems } from '../../mock/data'

const FILE_STATUS_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  done:       { bg: '#e6f7ee', color: '#389e6e', label: '완료' },
  processing: { bg: '#fff7e6', color: '#d46b08', label: '처리 중' },
  error:      { bg: '#fff1f0', color: '#cf1322', label: '오류' },
}

const REVIEW_STATUS_LABEL: Record<string, string> = {
  pending:  '검토 대기',
  approved: '승인',
  rejected: '반려',
}

const TH = { padding: '10px 16px', textAlign: 'left' as const, fontSize: 13, color: '#555' }
const TD = { padding: '10px 16px', fontSize: 14 }

export function HrDashboardPage() {
  const navigate = useNavigate()

  return (
    <div>
      <h2 style={{ margin: '0 0 24px' }}>HR 대시보드</h2>

      <section style={{ marginBottom: 32 }}>
        <h3 style={{ margin: '0 0 12px' }}>경력 파일 목록</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', borderRadius: 6, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <thead>
            <tr style={{ background: '#f0f2f5' }}>
              <th style={TH}>파일명</th>
              <th style={TH}>업로드 시각</th>
              <th style={TH}>처리 상태</th>
            </tr>
          </thead>
          <tbody>
            {mockFiles.map(f => {
              const s = FILE_STATUS_STYLE[f.status]
              return (
                <tr key={f.id} style={{ borderTop: '1px solid #eee' }}>
                  <td style={TD}>{f.name}</td>
                  <td style={{ ...TD, color: '#888' }}>{f.uploadedAt}</td>
                  <td style={TD}>
                    <span style={{ fontSize: 12, padding: '2px 8px', borderRadius: 10, background: s.bg, color: s.color }}>
                      {s.label}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <section>
        <h3 style={{ margin: '0 0 12px' }}>
          정규화 검토 대기 목록 ({mockReviewItems.filter(r => r.status === 'pending').length}건)
        </h3>
        <table style={{ width: '100%', borderCollapse: 'collapse', background: '#fff', borderRadius: 6, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' }}>
          <thead>
            <tr style={{ background: '#f0f2f5' }}>
              <th style={TH}>유형</th>
              <th style={TH}>원본 표현</th>
              <th style={TH}>표준 후보</th>
              <th style={TH}>확신도</th>
              <th style={TH}>상태</th>
            </tr>
          </thead>
          <tbody>
            {mockReviewItems.map(item => (
              <tr
                key={item.id}
                onClick={() => navigate(`/hr/review/${item.id}`)}
                style={{ borderTop: '1px solid #eee', cursor: 'pointer' }}
                onMouseEnter={e => (e.currentTarget.style.background = '#f5f7ff')}
                onMouseLeave={e => (e.currentTarget.style.background = '')}
              >
                <td style={{ ...TD, color: '#888', fontSize: 13 }}>{item.entityType}</td>
                <td style={TD}>{item.originalText}</td>
                <td style={TD}>{item.standardCandidate}</td>
                <td style={TD}>{Math.round(item.confidence * 100)}%</td>
                <td style={{ ...TD, color: '#888', fontSize: 13 }}>{REVIEW_STATUS_LABEL[item.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
