import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getRevisionNotices, markRevisionNoticesSeen } from '../services/career'
import { useServiceQuery } from '../hooks/useServiceQuery'
import { revisionReasonOf, submissionTitle } from '../domain/career'
import { Modal } from './Modal'
import styles from './RevisionNotice.module.css'

/** Figma G-05: 접속했을 때 확인하지 않은 보완 요청이 있으면 한 번 알려 준다. 확인한 건은 다시 띄우지 않는다. */
export function RevisionNotice({ userId }: { userId: string }) {
  const navigate = useNavigate()
  const [closed, setClosed] = useState(false)
  const query = useServiceQuery(useCallback(() => getRevisionNotices(userId), [userId]))
  const notices = query.data ?? []
  if (closed || !notices.length) return null

  async function close(revise: boolean) {
    setClosed(true)
    // 확인 처리에 실패해도 이번 화면에서는 닫는다. 다음 접속 때 다시 알려 준다.
    await markRevisionNoticesSeen(userId, notices.map(item => item.id)).catch(() => {})
    if (revise) navigate(`/career/upload?revision=${notices[0].id}`)
  }

  return (
    <Modal title={`보완 요청이 ${notices.length}건 있어요`} onClose={() => void close(false)}>
      <p className={styles.desc}>팀장이 제출한 경력에 보완을 요청했어요. 내용을 고쳐서 다시 제출해 주세요.</p>
      <ul className={styles.list}>
        {notices.map(item => (
          <li key={item.id}>
            <strong>{submissionTitle(item)}</strong>
            <span>보완 요청 사유 · {revisionReasonOf(item) || '–'}</span>
          </li>
        ))}
      </ul>
      <p className="small muted">확인한 보완 요청은 다시 띄우지 않아요. 마이페이지에서 언제든 다시 볼 수 있어요.</p>
      <div className={styles.actions}>
        <button type="button" className="btn" onClick={() => void close(false)}>나중에</button>
        <button type="button" className="btn btn-primary" onClick={() => void close(true)}>보완하기</button>
      </div>
    </Modal>
  )
}
