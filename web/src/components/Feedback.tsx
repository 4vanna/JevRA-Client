import { useEffect } from 'react'
import { Icon } from './Icon'
import styles from './Feedback.module.css'

// Figma 예외 처리 · 공통 컴포넌트

const Warn = () => <Icon name="triangle-warning" />

/** 필드 오류: 입력란 바로 아래 */
export function FieldError({ children }: { children?: string | null }) {
  if (!children) return null
  return <p className={styles.fieldError} role="alert"><Warn />{children}</p>
}

/** 알림 토스트: 저장·제출 실패 등(ok면 완료 알림). 3초 후 닫힘 */
export function Toast({ title, detail, ok, onClose }: { title: string; detail?: string; ok?: boolean; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000)
    return () => clearTimeout(t)
  }, [onClose])
  return (
    <div className={styles.toast} role="status">
      {ok ? <Icon name="check" /> : <Warn />}
      <div>
        <div className={styles.toastTitle}>{title}</div>
        {detail && <div className={styles.toastDetail}>{detail}</div>}
      </div>
    </div>
  )
}

/** 조회 상태: 결과 없음 (목록·상세 영역) */
export function EmptyState({ children = '표시할 항목이 없습니다.' }: { children?: string }) {
  return <div className={styles.empty}>{children}</div>
}

export function RetryState({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <div className={styles.retry}>
      <div role="alert"><Warn /> {title}</div>
      <button type="button" className="btn" onClick={onRetry}>다시 시도</button>
    </div>
  )
}
