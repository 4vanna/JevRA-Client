export type QueryResult<T> = { data: T; error?: never } | { data?: never; error: Error }

/** 정리된 요청은 성공/실패 모두 통지하지 않는다. loader의 동기 예외도 Promise 실패로 처리한다. */
export function startQuery<T>(loader: () => Promise<T>, settle: (result: QueryResult<T>) => void) {
  let active = true
  Promise.resolve().then(loader).then(
    data => { if (active) settle({ data }) },
    error => { if (active) settle({ error: error instanceof Error ? error : new Error(String(error)) }) },
  )
  return () => { active = false }
}
