import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import styles from './ScrollMarks.module.css'

type Mark = { top: number; className?: string; colors?: string[] }

/** '[data-change]' → ['data-change'] (속성 선택자에서 지켜볼 속성 이름) */
const selectorAttributes = (selector: string) => [...selector.matchAll(/\[([\w-]+)/g)].map(match => match[1])

/**
 * 스크롤바 옆 위치 표시 (팀장 경력 검토 diff, 추천 근거 원문).
 * scroll 안에서 selector에 맞는 요소의 위치를 스크롤 전체 높이에 대한 비율로 표시하고, 누르면 onGo(순서)를 부른다.
 * 감싼 요소(position: relative)의 오른쪽 스크롤바 자리에 그린다. 내용이 바뀌거나 크기가 바뀌면 다시 잰다.
 */
export function ScrollMarks({ scroll, selector, label, markLabel, markStyle, onGo }: {
  scroll: RefObject<HTMLElement | null>
  selector: string
  label: string
  markLabel: (index: number) => string
  markStyle: (element: HTMLElement) => Omit<Mark, 'top'>
  onGo: (index: number) => void
}) {
  const [marks, setMarks] = useState<Mark[]>([])
  const style = useRef(markStyle)
  useLayoutEffect(() => { style.current = markStyle })

  useLayoutEffect(() => {
    const box = scroll.current
    if (!box) return
    const measure = () => {
      const base = box.getBoundingClientRect().top - box.scrollTop
      const height = Math.max(box.scrollHeight, 1)
      setMarks([...box.querySelectorAll<HTMLElement>(selector)].map(element => ({
        top: (element.getBoundingClientRect().top - base) / height, ...style.current(element),
      })))
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(box)
    const change = new MutationObserver(measure)
    // 행이 새로 생길 때뿐 아니라, 이미 그린 행에 표시 속성이 나중에 붙을 때도 다시 잰다 (근거 줄은 원문보다 늦게 도착)
    change.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: selectorAttributes(selector) })
    return () => { resize.disconnect(); change.disconnect() }
  }, [scroll, selector])

  if (!marks.length) return null
  return (
    <div className={styles.rail} aria-label={label}>
      {marks.map((mark, index) => (
        <button key={index} type="button" className={`${styles.mark} ${mark.className ?? ''}`} style={{ top: `${mark.top * 100}%` }}
          aria-label={markLabel(index)} onClick={() => onGo(index)}>
          {mark.colors?.map(color => <i key={color} style={{ background: color }} />)}
        </button>
      ))}
    </div>
  )
}
