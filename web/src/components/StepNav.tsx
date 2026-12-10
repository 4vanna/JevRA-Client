import styles from './StepNav.module.css'

export function StepNav({ label, current, total, onMove }: {
  label: string; current: number; total: number; onMove: (offset: number) => void
}) {
  return <span className={styles.nav}>
    <span className="small muted">{label} {current} / {total}</span>
    <button type="button" className="btn" onClick={() => onMove(-1)}>↑ 이전</button>
    <button type="button" className="btn" onClick={() => onMove(1)}>↓ 다음</button>
  </span>
}
