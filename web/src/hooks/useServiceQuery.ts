import { useEffect, useState } from 'react'
import { startQuery } from './queryTask'

/**
 * loader는 모듈 함수 또는 useCallback으로 고정한다. 이전 요청 결과는 화면을 덮어쓰지 않는다.
 * keepPrevious면 refresh 중에도 같은 loader의 이전 결과를 보여 주고(주기적으로 다시 불러올 때 '불러오는 중'으로 깜빡이지 않게),
 * initialData가 있으면 첫 렌더부터 표시하고, loader로 현재 값을 확인한다.
 * 다시 불러오다 실패하면 마지막으로 받은 결과를 그대로 둔다. 처음 불러오기 실패는 그대로 오류로 알린다.
 */
export function useServiceQuery<T>(loader: () => Promise<T>, { keepPrevious = false, initialData }: { keepPrevious?: boolean; initialData?: T } = {}) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{
    loader: typeof loader; revision: number; data?: T; error?: Error
  } | null>(() => initialData === undefined ? null : { loader, revision: 0, data: initialData })

  useEffect(() => startQuery(loader, response => {
    setResult(previous => keepPrevious && response.error && previous?.loader === loader && previous.data !== undefined
      ? { loader, revision, data: previous.data }
      : { loader, revision, ...response })
  }), [loader, revision, keepPrevious])

  const current = result?.loader === loader && (keepPrevious || result.revision === revision) ? result : null
  return {
    data: current?.data,
    error: current?.error,
    loading: current === null,
    /** refresh한 요청이 아직 끝나지 않았다(keepPrevious로 이전 결과를 보여 주는 중) */
    refreshing: current !== null && current.revision !== revision,
    refresh: () => setRevision(value => value + 1),
  }
}
