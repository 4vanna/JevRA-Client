import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'
import styles from './Feedback.module.css'

// Figma 예외 처리 · 공통 컴포넌트

const Warn = () => <Icon name="triangle-warning" />

/** 필드 오류: 입력란 바로 아래 */
export function FieldError({ children }: { children?: string | null }) {
  if (!children) return null
  return <p className={styles.fieldError} role="alert"><Warn />{children}</p>
}

/** to가 있으면 다른 화면으로 이동하는 링크, onClick이 있으면 같은 화면의 버튼(예: E-07 [다시 제출]). disabled면 잠시 누를 수 없다. */
type ToastAction = { label: string; to: string } | { label: string; onClick: () => void; disabled?: boolean }

/**
 * 알림 토스트: 저장·제출 실패 등(ok면 완료 알림). 3초 후 닫힘.
 * action이 있으면 링크를 누를 수 있도록 5초 동안 보여 주고, 마우스를 올리거나 키보드로 버튼을 선택한 동안은 닫지 않는다.
 */
export function Toast({ title, detail, ok, action, onClose }: { title: string; detail?: string; ok?: boolean; action?: ToastAction; onClose: () => void }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const paused = hovered || focused
  // 부모가 다시 그려져도 타이머가 처음부터 다시 시작되지 않도록 닫기 함수는 ref로 들고 있는다.
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  const actionable = Boolean(action)
  useEffect(() => {
    if (paused) return
    // 시간이 다 되면 밀려 나가는 움직임이 끝난 뒤 닫는다. 움직임을 줄인 설정에서는 바로 닫는다.
    const t = setTimeout(() => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) close.current()
      else setLeaving(true)
    }, actionable ? 5000 : 3000)
    return () => clearTimeout(t)
  }, [actionable, paused])
  return (
    <div className={`${styles.toast} ${action ? styles.actionable : ''} ${leaving ? styles.leaving : ''}`} role="status"
      onAnimationEnd={event => { if (leaving && event.target === event.currentTarget) close.current() }}
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
      {ok ? <Icon name="check" /> : <Warn />}
      <div>
        <div className={styles.toastTitle}>{title}</div>
        {detail && <div className={styles.toastDetail}>{detail}</div>}
        {action && 'to' in action && <Link className={styles.toastAction} to={action.to} onClick={onClose}>{action.label} →</Link>}
      </div>
      {action && 'onClick' in action && <button type="button" className={styles.toastButton} disabled={action.disabled} onClick={() => { onClose(); action.onClick() }}>{action.label}</button>}
    </div>
  )
}

/** 여러 토스트를 오른쪽 아래에 쌓는다. 새 토스트가 아래에 붙고 이전 것은 위로 올라간다. */
export function ToastStack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>
}

/** 조회 상태: 결과 없음 (목록·상세 영역) */
export function EmptyState({ children = '표시할 항목이 없습니다.', inline }: { children?: string; inline?: boolean }) {
  return inline ? <span className={styles.emptyInline}>{children}</span> : <div className={styles.empty}>{children}</div>
}

export function RetryState({ title, onRetry, retryLabel = '다시 시도', inline, role = 'alert' }: {
  title: string; onRetry?: () => void; retryLabel?: string; inline?: boolean; role?: 'alert' | 'status'
}) {
  const Tag = inline ? 'span' : 'div'
  return (
    <Tag className={inline ? styles.retryInline : styles.retry}>
      <span role={role}><Warn /> {title}</span>
      {onRetry && <button type="button" className="btn" onClick={onRetry}>{retryLabel}</button>}
    </Tag>
  )
}

export function LoadingState({ children = '불러오는 중…', inline, className, style }: {
  children?: ReactNode; inline?: boolean; className?: string; style?: CSSProperties
}) {
  const Tag = inline ? 'span' : 'p'
  return <Tag className={[styles.loading, inline && styles.inline, className].filter(Boolean).join(' ')} role="status" style={style}>
    <span className={styles.spinner} aria-hidden="true" />{children}
  </Tag>
}
