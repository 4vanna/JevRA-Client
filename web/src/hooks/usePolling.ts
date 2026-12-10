import { useEffect, useRef } from 'react'
import { startPolling } from '../domain/polling'

export function usePolling(waiting: boolean, refresh: () => void, delay: number) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })
  useEffect(() => {
    if (waiting) return startPolling(() => latest.current(), delay, 'once')
  }, [waiting, delay])
}
