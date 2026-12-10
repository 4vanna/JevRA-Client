import type { ReactNode } from 'react'
import { Icon } from './Icon'
import styles from './Pager.module.css'

export function Pager({ page, pages, onPage, children, selectLabel, atBottom }: {
  page: number; pages: number; onPage: (page: number) => void; children?: ReactNode; selectLabel?: string; atBottom?: boolean
}) {
  return <div className={atBottom ? `${styles.pager} ${styles.bottom}` : styles.pager}>
    {children}
    <div className={styles.pages}>
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={selectLabel ? '이전 페이지' : '이전'}><Icon name="angle-left" /></button>
      {pages > 5 && selectLabel ? <select aria-label={selectLabel} value={page} onChange={event => onPage(Number(event.target.value))}>
        {Array.from({ length: pages }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} / {pages}</option>)}
      </select> : Array.from({ length: pages }, (_, index) => index + 1).map(number =>
        <button type="button" key={number} aria-current={number === page ? 'page' : undefined} onClick={() => onPage(number)}>{number}</button>)}
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={selectLabel ? '다음 페이지' : '다음'}><Icon name="angle-right" /></button>
    </div>
  </div>
}
