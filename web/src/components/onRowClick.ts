import type { MouseEvent } from 'react'

export function onRowClick(event: MouseEvent<HTMLTableRowElement>, select: () => void) {
  if (!(event.target as HTMLElement).closest('a, button')) select()
}
