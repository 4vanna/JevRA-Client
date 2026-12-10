import type { ReactNode } from 'react'
import { Icon } from './Icon'
import styles from './Pager.module.css'

export function Pager({ page, pages, onPage, children, selectLabel = '페이지', atBottom }: {
  page: number; pages: number; onPage: (page: number) => void; children?: ReactNode; selectLabel?: string; atBottom?: boolean
}) {
  function move(next: number) {
    if (next !== page) onPage(next)
  }
  return <div className={atBottom ? `${styles.pager} ${styles.bottom}` : styles.pager}>
    {children}
    <div className={styles.pages}>
      <button type="button" disabled={page <= 1} onClick={() => move(page - 1)} aria-label="이전 페이지"><Icon name="angle-left" /></button>
      {pages > 5 ? <select aria-label={selectLabel} value={page} onChange={event => move(Number(event.target.value))}>
        {Array.from({ length: pages }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} / {pages}</option>)}
      </select> : Array.from({ length: pages }, (_, index) => index + 1).map(number =>
        <button type="button" key={number} aria-current={number === page ? 'page' : undefined} onClick={() => move(number)}>{number}</button>)}
      <button type="button" disabled={page >= pages} onClick={() => move(page + 1)} aria-label="다음 페이지"><Icon name="angle-right" /></button>
    </div>
  </div>
}
