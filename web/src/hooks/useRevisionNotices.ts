import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { CareerNotLinkedError, getRevisionNotices, watchRevisionNotices } from '../services/career'
import type { Submission } from '../domain/career'

type Notices = { userId: string; initial: Submission[]; current: Submission[]; arrived: Submission[] }

/**
 * 다시 제출하지 않은 보완 요청을 로그인해 있는 동안 계속 확인한다.
 * initial은 접속했을 때 있던 건(모달), arrived는 접속 중에 새로 온 건(토스트), current는 지금 남은 건(배지)이다.
 * 화면을 옮길 때도 다시 확인해 재제출하면 배지가 바로 줄어든다.
 */
export function useRevisionNotices(userId: string | undefined) {
  const { pathname } = useLocation()
  const [notices, setNotices] = useState<Notices | null>(null)
  const check = useRef(() => {})

  useEffect(() => {
    if (!userId) return
    let active = true
    let pending = false
    let known: string[] | null = null
    check.current = () => {
      if (pending) return
      pending = true
      getRevisionNotices(userId).then(list => {
        if (!active) return
        if (known === null) {
          known = list.map(item => item.id)
          setNotices({ userId, initial: list, current: list, arrived: [] })
          return
        }
        const seen = known
        const fresh = list.filter(item => !seen.includes(item.id))
        seen.push(...fresh.map(item => item.id))
        setNotices(state => state && { ...state, current: list, arrived: fresh.length ? [...fresh, ...state.arrived] : state.arrived })
      }).catch(error => {
        // 팀원 번호가 없는 계정은 보완 요청을 받을 수 없으니 더 확인하지 않는다. 그 밖의 실패는 다음 확인 때 다시 시도한다.
        if (active && error instanceof CareerNotLinkedError) stopChecking()
      }).finally(() => { pending = false })
    }
    const stop = watchRevisionNotices(userId, () => check.current())
    const visible = () => { if (document.visibilityState === 'visible') check.current() }
    document.addEventListener('visibilitychange', visible)
    function stopChecking() {
      active = false
      check.current = () => {}
      stop()
      document.removeEventListener('visibilitychange', visible)
    }
    check.current()
    return stopChecking
  }, [userId])

  useEffect(() => { check.current() }, [pathname])

  const current = notices?.userId === userId ? notices : null
  return {
    /** 접속 조회가 끝나기 전에는 null */
    initial: current?.initial ?? null,
    current: current?.current ?? [],
    arrived: current?.arrived ?? [],
    clearArrived: () => setNotices(state => state && { ...state, arrived: [] }),
  }
}
