import type { HTMLAttributes } from 'react'

export function Chip({ variant, className, ...props }: HTMLAttributes<HTMLSpanElement> & {
  variant?: 'done' | 'review' | 'failed' | 'hr'
}) {
  return <span {...props} className={['chip', variant && `chip-${variant}`, className].filter(Boolean).join(' ')} />
}
