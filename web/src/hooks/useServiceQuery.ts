import { useEffect, useState } from 'react'
import { startQuery } from './queryTask'

/**
 * loader는 모듈 함수 또는 useCallback으로 고정한다. 이전 요청 결과는 화면을 덮어쓰지 않는다.
 * keepPrevious면 refresh 중에도 같은 loader의 이전 결과를 보여 준다(주기적으로 다시 불러올 때 '불러오는 중'으로 깜빡이지 않게).
 */
export function useServiceQuery<T>(loader: () => Promise<T>, { keepPrevious = false } = {}) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    loader: typeof loader; revision: number; data?: T; error?: Error
  } | null>(null)

  useEffect(() => startQuery(loader, response => {
    setResult({ loader, revision, ...response })
  }), [loader, revision])

  const current = result?.loader === loader && (keepPrevious || result.revision === revision) ? result : null
  return {
    data: current?.data,
    error: current?.error,
    loading: current === null,
    refresh: () => setRevision(value => value + 1),
  }
}
