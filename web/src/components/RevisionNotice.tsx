import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getRevisionNotices, markRevisionNoticesSeen, takeNewRevisionNotices, watchRevisionNotices } from '../services/career'
import { useServiceQuery } from '../hooks/useServiceQuery'
import { revisionReasonOf, submissionTitle, type Submission } from '../domain/career'
import { Toast } from './Feedback'
import { Modal } from './Modal'
import styles from './RevisionNotice.module.css'

/**
 * Figma G-05: 접속했을 때 확인하지 않은 보완 요청이 있으면 모달로 한 번 알려 준다. 확인한 건은 다시 띄우지 않는다.
 * Figma G-06: 로그인해 있는 동안 새로 온 보완 요청은 토스트로 알리고, 알린 건은 확인한 것으로 처리한다.
 */
export function RevisionNotice({ userId }: { userId: string }) {
  const navigate = useNavigate()
  const [closed, setClosed] = useState(false)
  // 토스트가 떠 있는 동안 또 오면 합쳐서 건수로 알린다. [보완하기]는 가장 최근 건으로 간다.
  const [arrived, setArrived] = useState<Submission[]>([])
  const query = useServiceQuery(useCallback(() => getRevisionNotices(userId), [userId]))
  const notices = query.data ?? []
  const { loading, data: initial } = query

  // 접속 모달의 조회가 끝난 뒤부터 확인한다. 모달로 알릴 건은 토스트로 한 번 더 띄우지 않는다.
  // 토스트로 알린 건은 확인 처리하므로, 화면이 가려져 있는 동안은 확인하지 않고 다시 보일 때 확인한다.
  useEffect(() => {
    if (loading) return
    const known = (initial ?? []).map(item => item.id)
    let active = true
    const check = () => {
      if (document.visibilityState !== 'visible') return
      void takeNewRevisionNotices(userId, known).then(fresh => {
        known.push(...fresh.map(item => item.id))
        if (active && fresh.length) setArrived(shown => [...fresh, ...shown])
      }).catch(() => { /* 다음 확인 때 다시 시도한다 */ })
    }
    const stop = watchRevisionNotices(userId, check)
    document.addEventListener('visibilitychange', check)
    return () => {
      active = false
      stop()
      document.removeEventListener('visibilitychange', check)
    }
  }, [userId, loading, initial])

  async function close(revise: boolean) {
    setClosed(true)
    // 확인 처리에 실패해도 이번 화면에서는 닫는다. 다음 접속 때 다시 알려 준다.
    await markRevisionNoticesSeen(userId, notices.map(item => item.id)).catch(() => {})
    if (revise) navigate(`/career/upload?revision=${notices[0].id}`)
  }

  return (
    <>
      {!closed && notices.length > 0 && (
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
      )}
      {arrived.length > 0 && (
        <Toast key={arrived[0].id} title={arrived.length > 1 ? `보완 요청이 ${arrived.length}건 왔어요` : '보완 요청이 왔어요'}
          onClose={() => setArrived([])}
          action={{ label: '보완하기', onClick: () => navigate(`/career/upload?revision=${arrived[0].id}`) }} />
      )}
    </>
  )
}
