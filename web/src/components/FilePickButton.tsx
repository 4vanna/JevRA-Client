import { useRef, type ChangeEvent, type ReactNode } from 'react'

export function FilePickButton({ accept, multiple, busy, busyLabel, disabled, primary, onChange, children }: {
  accept: string; multiple?: boolean; busy?: boolean; busyLabel?: string; disabled?: boolean; primary?: boolean
  onChange: (event: ChangeEvent<HTMLInputElement>) => void; children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  return <>
    <button type="button" className={primary ? 'btn btn-primary' : 'btn'} disabled={disabled || busy} onClick={() => input.current?.click()}>
      {busy && busyLabel ? busyLabel : children}
    </button>
    <input ref={input} type="file" accept={accept} multiple={multiple} hidden onChange={onChange} />
  </>
}
