import { useEffect, useId, useRef, type ReactNode } from 'react'
import styles from './Modal.module.css'
import { Watermark } from './Watermark'

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose() }}>
      <h2 id={titleId}>{title}</h2>
      {children}
      {/* showModal 은 맨 위 레이어라 화면 워터마크를 덮으므로 모달 안에도 그린다 (#108) */}
      <Watermark />
    </dialog>
  )
}

export function ModalActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>
}
