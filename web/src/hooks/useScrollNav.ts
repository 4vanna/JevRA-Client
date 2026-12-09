import { useEffect, useState, type RefObject } from 'react'

/** index번째 표시 줄이 스크롤 상자 위쪽 35% 자리에 오게 스크롤한다. 줄이 없으면 false */
function scrollToMark(box: HTMLElement | null, selector: string, index: number, behavior: ScrollBehavior) {
  const target = box?.querySelectorAll<HTMLElement>(selector)[index]
  if (!box || !target) return false
  const offset = target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
  box.scrollTo({ top: offset - box.clientHeight * 0.35, behavior })
  return true
}

/**
 * 스크롤 상자(scroll) 안에서 selector에 맞는 줄(팀장 검토 diff의 변경 줄, 추천 근거 원문의 근거 줄)을
 * [↑ 이전]·[↓ 다음]과 스크롤바 옆 표시(ScrollMarks onGo)로 오간다.
 * 표시할 내용(content)이 바뀌면 첫 번째 줄로 바로 옮겨, 'n / N' 표시와 화면 위치를 처음부터 맞춘다(#127).
 * content는 내용이 바뀔 때만 바뀌는 값(메모한 목록, 고정 문자열)을 넘긴다. null이면 처음 위치로 옮기지 않는다.
 */
export function useScrollNav(scroll: RefObject<HTMLElement | null>, selector: string, content: unknown) {
  const [position, setPosition] = useState({ content, index: 0 })
  const current = position.content === content ? position.index : 0

  useEffect(() => { if (content !== null) scrollToMark(scroll.current, selector, 0, 'auto') }, [scroll, selector, content])

  function go(index: number) {
    if (scrollToMark(scroll.current, selector, index, 'smooth')) setPosition({ content, index })
  }
  function move(step: number) {
    const total = scroll.current?.querySelectorAll(selector).length ?? 0
    if (total) go((current + step + total) % total)
  }
  return { current, go, move }
}
