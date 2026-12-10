import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { revisionReasonOf, type Submission } from '../domain/career'
import { Toast } from './Feedback'
import { Modal } from './Modal'
import styles from './RevisionNotice.module.css'

// Figma G-05 보완 요청 건의 'MM.DD' 날짜
const shortDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('ko-KR', { month: '2-digit', day: '2-digit' }).format(new Date(value)).replace(/\.$/, '').replace(/\. /g, '.')
  : '–'

/**
 * Figma G-05: 다시 제출하지 않은 보완 요청이 있으면 로그인하거나 앱을 열 때마다 모달로 알려 준다.
 * Figma G-06: 로그인해 있는 동안 새로 온 보완 요청은 토스트로 알린다. 놓쳐도 프로필 아바타의 배지로 남는다.
 */
export function RevisionNotice({ initial, arrived, onCloseArrived }: { initial: Submission[] | null; arrived: Submission[]; onCloseArrived: () => void }) {
  const navigate = useNavigate()
  const [closed, setClosed] = useState(false)
  const notices = initial ?? []

  function close(revise: boolean) {
    setClosed(true)
    if (revise) navigate(`/career/upload?revision=${notices[0].id}`)
  }

  return (
    <>
      {!closed && notices.length > 0 && (
        <Modal title={`보완 요청이 ${notices.length}건 있어요`} onClose={() => close(false)}>
          <p className={styles.desc}>팀장이 제출한 경력에 보완을 요청했어요. 내용을 고쳐서 다시 제출해 주세요.</p>
          <ul className={styles.list}>
            {notices.map(item => (
              <li key={item.id}>
                <strong>{shortDate(item.createdAt)}</strong>
                <span>보완 요청 사유 · {revisionReasonOf(item) || '–'}</span>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <button type="button" className="btn" onClick={() => close(false)}>나중에</button>
            <button type="button" className="btn btn-primary" onClick={() => close(true)}>보완하기</button>
          </div>
        </Modal>
      )}
      {arrived.length > 0 && (
        <Toast key={arrived[0].id} title={arrived.length > 1 ? `보완 요청이 ${arrived.length}건 왔어요` : '보완 요청이 왔어요'}
          onClose={onCloseArrived}
          action={{ label: '보완하기', onClick: () => navigate(`/career/upload?revision=${arrived[0].id}`) }} />
      )}
    </>
  )
}
