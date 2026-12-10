export function startPolling(check: () => void, delay: number, mode: 'once' | 'interval') {
  if (mode === 'once') {
    const timer = setTimeout(check, delay)
    return () => clearTimeout(timer)
  }
  const timer = setInterval(check, delay)
  return () => clearInterval(timer)
}
