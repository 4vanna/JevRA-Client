import { useNavigate } from 'react-router-dom'
import { mockFiles, mockReviewItems } from '../../mock/data'
import styles from './HrDashboard.module.css'

const FILE_BADGE: Record<string, string> = {
  done:       'badge badge-ok',
  processing: 'badge badge-warn',
  error:      'badge badge-bad',
}
const FILE_LABEL: Record<string, string> = {
  done: '완료', processing: '처리 중', error: '오류',
}
const REVIEW_BADGE: Record<string, string> = {
  pending:  'badge badge-vio',
  approved: 'badge badge-ok',
  rejected: 'badge badge-bad',
}
const REVIEW_LABEL: Record<string, string> = {
  pending: '검토 대기', approved: '승인', rejected: '반려',
}

export function HrDashboardPage() {
  const navigate = useNavigate()

  return (
    <div>
      <h2 className={styles.heading}>HR 대시보드</h2>

      <section className={styles.section}>
        <h3 className={styles.sectionHead}>경력 파일 목록</h3>
        <div className={styles.card}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>파일명</th>
                <th className={styles.th}>업로드 시각</th>
                <th className={styles.th}>처리 상태</th>
              </tr>
            </thead>
            <tbody>
              {mockFiles.map(f => (
                <tr key={f.id}>
                  <td className={styles.td}>{f.name}</td>
                  <td className={styles.td} style={{ color: 'var(--mute)' }}>{f.uploadedAt}</td>
                  <td className={styles.td}>
                    <span className={FILE_BADGE[f.status]}>{FILE_LABEL[f.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <h3 className={styles.sectionHead}>
          정규화 검토 대기&nbsp;
          <span className="badge badge-vio">
            {mockReviewItems.filter(r => r.status === 'pending').length}건
          </span>
        </h3>
        <div className={styles.card}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th className={styles.th}>유형</th>
                <th className={styles.th}>원본 표현</th>
                <th className={styles.th}>표준 후보</th>
                <th className={styles.th}>확신도</th>
                <th className={styles.th}>상태</th>
              </tr>
            </thead>
            <tbody>
              {mockReviewItems.map(item => (
                <tr
                  key={item.id}
                  className={`${styles.trClick}`}
                  onClick={() => navigate(`/hr/review/${item.id}`)}
                >
                  <td className={styles.td} style={{ color: 'var(--mute)' }}>{item.entityType}</td>
                  <td className={styles.td}>{item.originalText}</td>
                  <td className={styles.td}>{item.standardCandidate}</td>
                  <td className={styles.td}>
                    <div className={styles.confBar}>
                      <div className={styles.confFill} style={{ width: `${item.confidence * 100}%` }} />
                    </div>
                  </td>
                  <td className={styles.td}>
                    <span className={REVIEW_BADGE[item.status]}>{REVIEW_LABEL[item.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
