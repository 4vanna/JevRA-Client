import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import styles from './Menu.module.css'

export function Menu({ children, anchor, onClose, position, closeOnOutsideEscape }: {
  children: ReactNode; anchor: HTMLButtonElement | null; onClose: () => void; position?: CSSProperties; closeOnOutsideEscape?: boolean
}) {
  const menu = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  // 표의 스크롤 영역 밖에서도 메뉴가 보이도록 버튼 위치를 화면 좌표로 맞춘다.
  useLayoutEffect(() => {
    if (position || !anchor) return
    const panel = menu.current
    if (!panel) return
    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const below = rect.bottom + 4
      const top = below + panel.offsetHeight <= window.innerHeight - 8
        ? below : Math.max(8, rect.top - panel.offsetHeight - 4)
      panel.style.top = `${top}px`
      panel.style.left = `${Math.max(8, rect.right - panel.offsetWidth)}px`
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [anchor, position])
  useEffect(() => {
    const panel = menu.current
    const items = () => Array.from(panel?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])
    items()[0]?.focus()
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !panel?.contains(event.target) && !anchor?.contains(event.target)) close.current()
    }
    function closeAndFocus() {
      close.current()
      anchor?.focus()
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      closeAndFocus()
    }
    function escapeOutside(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) closeAndFocus()
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        escape(event)
      } else if (panel?.contains(document.activeElement)) {
        const entries = items()
        const index = entries.findIndex(item => item === document.activeElement)
        const target = { ArrowDown: (index + 1) % entries.length, ArrowUp: (index + entries.length - 1) % entries.length, Home: 0, End: entries.length - 1 }[event.key]
        if (target !== undefined) {
          event.preventDefault()
          entries[target]?.focus()
        }
      }
    }
    document.addEventListener('pointerdown', outside)
    panel?.addEventListener('keydown', keyboard)
    anchor?.addEventListener('keydown', escape)
    if (closeOnOutsideEscape) document.addEventListener('keydown', escapeOutside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      panel?.removeEventListener('keydown', keyboard)
      anchor?.removeEventListener('keydown', escape)
      if (closeOnOutsideEscape) document.removeEventListener('keydown', escapeOutside)
    }
  }, [anchor, closeOnOutsideEscape])
  return <div ref={menu} className={styles.menu} style={position} role="menu">{children}</div>
}

export function MenuButton({ children, danger, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
  return <button {...props} type="button" role="menuitem" className={danger ? styles.danger : undefined}>{children}</button>
}
