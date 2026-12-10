import { useRef, useState } from 'react'

/** One operation at a time per mounted hook, even across different action labels. */
export function useSingleFlight<Action extends string>() {
  const lock = useRef(false)
  const [busy, setBusy] = useState<Action | null>(null)

  async function run(action: Action, operation: () => Promise<void>, canStart?: () => boolean) {
    if (lock.current || canStart?.() === false) return
    lock.current = true
    setBusy(action)
    try {
      await operation()
    } finally {
      lock.current = false
      setBusy(null)
    }
  }

  return { busy, run }
}
