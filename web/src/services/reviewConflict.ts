/** 검토 대상이 먼저 처리되었거나 사라져 목록을 다시 불러와야 한다. */
export class ReviewConflictError extends Error {
  name = 'ReviewConflictError'
}
