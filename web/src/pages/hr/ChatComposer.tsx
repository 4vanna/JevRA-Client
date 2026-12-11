import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { Icon } from '../../components/Icon'
import styles from './GraphPage.module.css'

// 입력칸 placeholder 로 차례대로 타이핑되는 예시 질문 (그대로 입력하면 해당 기능이 동작)
const EXAMPLES = ['Java 쓰는 PL', '한국철도공사 프로젝트 해 본 사람', '5월에 투입 가능한 자바 개발자', '금융 도메인 인력 기술 구성']
const DEFAULT_PH = '찾는 인재 조건을 입력하세요'
// 입력이 비어 있는 동안 예시를 한 글자씩 쓰고, 잠시 보여준 뒤 다음 예시로
function useExamplePlaceholder(active: boolean) {
  const [ph, setPh] = useState(DEFAULT_PH)
  useEffect(() => {
    if (!active) return
    let n = 0, c = 0, t: number
    const tick = () => {
      const ex = EXAMPLES[n % EXAMPLES.length]
      if (c <= ex.length) { setPh(ex.slice(0, c++) || ' '); t = window.setTimeout(tick, 55) }
      else { t = window.setTimeout(() => { n++; c = 0; tick() }, 2200) }
    }
    t = window.setTimeout(tick, 600)
    return () => clearTimeout(t)
  }, [active])
  return active ? ph : DEFAULT_PH
}
export type ChatComposerHandle = { focus: () => void; clear: () => void }

export function ChatComposer({ ref, waiting, exampleActive, customPending, onSend }: {
  ref: Ref<ChatComposerHandle>; waiting: boolean; exampleActive: boolean; customPending: boolean
  onSend: (text: string) => void
}) {
  const [input, setInput] = useState('')
  const textarea = useRef<HTMLTextAreaElement>(null)
  const placeholder = useExamplePlaceholder(exampleActive && !input)
  useImperativeHandle(ref, () => ({ focus: () => textarea.current?.focus(), clear: () => setInput('') }), [])
  return <form className={styles.composer} onSubmit={event => { event.preventDefault(); onSend(input) }}>
    <textarea ref={textarea} rows={1} value={input}
      placeholder={customPending ? '원하는 조건이나 대상을 직접 입력해 주세요' : placeholder} aria-label="질문 입력"
      onChange={event => setInput(event.target.value)}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault()
          onSend(input)
        }
      }} />
    <button className={styles.send} type="submit" disabled={!input.trim() || waiting} aria-label="전송" title="전송">
      <Icon name="paper-plane" size={17} />
    </button>
  </form>
}
