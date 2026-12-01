import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import styles from './GraphPage.module.css'
import { RecCard, ScenarioAnswer } from './GraphScenario'
import { PEOPLE, REQUERY_A, SCENARIO_Q, scenarioGraph } from './scenarioData'
import { LevelAnswer } from './SkillLevel'
import { LEVEL, LEVEL_Q, type LevelResult } from './skillLevelData'

/* 인재 그래프 + 챗봇 (발표 시연용 시안)
   그래프: final_front/talent.html 2D 그래프를 public/graph 에 두고 iframe 으로 띄움.
   목업: 고정 질문 2개(추천 시나리오, 스킬셋 평균 비교)만 답하고 나머지 질문은 모두 재질의.
   ponytail: 실제 Jev·추천 API 붙일 때 ask() 의 답변 고르기만 교체 */

type Message = { role: 'user' | 'bot'; text?: string; scenario?: boolean; level?: LevelResult }

// 입력칸 placeholder 로 차례대로 타이핑되는 예시 질문 (그대로 입력하면 해당 기능이 동작)
const EXAMPLES = [SCENARIO_Q, LEVEL_Q]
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
export function GraphPage() {
  const frame = useRef<HTMLIFrameElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [sel, setSel] = useState<string | null>(null) // 시나리오에서 고른 사람 (그래프 ↔ 카드 공유)
  const [open, setOpen] = useState(false) // 처음엔 그래프만, 말풍선 버튼으로 채팅을 그래프 위에 띄움
  const [width, setWidth] = useState(400) // 왼쪽 손잡이로 넓혀 이력서 보기
  const [full, setFull] = useState<string | null>(null) // 채팅창 전체로 크게 본 사람 카드
  const placeholder = useExamplePlaceholder(open && !input && !messages.length) // 첫 질문 전까지만 예시
  const answer = useRef<number | undefined>(undefined) // 답변 대기 타이머. 새 대화·화면 이탈 때 이전 답변이 끼어들지 않게 정리
  useEffect(() => () => clearTimeout(answer.current), [])

  useEffect(() => { // 채팅창이 열리면 그래프를 살짝 왼쪽으로
    frame.current?.contentWindow?.postMessage({ type: 'inset', right: open ? width : 0 }, '*')
  }, [open, width])
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }) }, [messages, waiting])

  function ask(text: string) {
    const q = text.trim()
    if (!q || waiting) return
    setMessages(list => [...list, { role: 'user', text: q }])
    setInput('')
    setWaiting(true)
    setSel(null)
    const scenario = q === SCENARIO_Q, level = q === LEVEL_Q // 목업: 정확히 같은 문장만, 그 외는 재질의
    answer.current = window.setTimeout(() => {
      if (scenario) frame.current?.contentWindow?.postMessage({ type: 'scenario', ...scenarioGraph }, '*') // 그래프에 근거 줄기
      setMessages(list => [...list, scenario ? { role: 'bot', scenario: true } : level ? { role: 'bot', level: LEVEL } : { role: 'bot', text: REQUERY_A }])
      setWaiting(false)
    }, scenario ? 1800 : 1350)
  }
  function select(id: string) { // 카드 클릭 → 그래프에서 그 사람 근거 줄기 강조 (다시 누르면 해제)
    const next = sel === id ? null : id
    setSel(next)
    frame.current?.contentWindow?.postMessage({ type: 'scFocus', id: next }, '*')
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input) }
  function expand(id: string) { // 크게 보기: 그 사람 근거 줄기도 함께 강조
    setFull(id)
    if (sel !== id) select(id)
  }
  function reset() {
    clearTimeout(answer.current)
    setWaiting(false)
    setFull(null)
    setMessages([])
    setSel(null)
    frame.current?.contentWindow?.postMessage({ type: 'search', q: '' }, '*')
  }

  function drag(e: PointerEvent<HTMLDivElement>) { // 손잡이를 왼쪽으로 끌면 넓어짐 (포인터 캡처라 iframe 위에서도 이어짐)
    const h = e.currentTarget, page = h.closest(`.${styles.page}`)!.getBoundingClientRect()
    h.setPointerCapture(e.pointerId)
    h.onpointermove = ev => setWidth(Math.min(page.width - 24, Math.max(320, page.right - 12 - ev.clientX)))
    h.onpointerup = () => { h.onpointermove = null }
  }

  const fullP = full ? PEOPLE.find(p => p.id === full) : undefined
  return (
    <div className={styles.page}>
      <iframe ref={frame} className={styles.graph} src="./graph/index.html" title="인재 관계 그래프" />
      <button className={`${styles.fab} ${open ? styles.fabHide : ''}`} onClick={() => setOpen(true)} aria-label="챗봇 열기" title="JevRA 어시스턴트">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12Z" /></svg>
      </button>
      <aside className={`${styles.chat} ${open ? styles.chatOpen : ''}`} style={{ width }} aria-label="인재 그래프 챗봇" aria-hidden={!open} inert={!open}>
        <div className={styles.handle} onPointerDown={drag} role="separator" aria-orientation="vertical" aria-label="채팅창 너비 조절" title="끌어서 너비 조절" />
        <header className={styles.chatHead}>
          <button className={styles.icon} onClick={reset} aria-label="새 대화" title="새 대화">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
          </button>
          <button className={styles.icon} onClick={() => setOpen(false)} aria-label="챗봇 닫기" title="닫기">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div className={styles.log} ref={log} aria-live="polite">
          {!messages.length && (
            <div className={styles.empty}>
              <strong>어떤 인재를 찾고 있나요?</strong>
              <p>기술, 고객사, 프로젝트, 연차 조건으로 물어보세요.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? styles.user : styles.bot}>
              {m.text && <p>{m.text}</p>}
              {m.scenario ? <ScenarioAnswer sel={sel} onSelect={select} onExpand={expand} /> : m.level && <LevelAnswer r={m.level} />}
            </div>
          ))}
          {waiting && <div className={`${styles.bot} ${styles.typing}`} role="status" aria-label="답변 작성 중"><i /><i /><i /></div>}
        </div>
        {fullP && (
          <div className={styles.fullView}>
            <button className={`${styles.icon} ${styles.shrink}`} onClick={() => setFull(null)} aria-label="작게 보기" title="작게 보기">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /></svg>
            </button>
            <RecCard key={fullP.id} p={fullP} on={sel === fullP.id} onSelect={select} full />
          </div>
        )}
        <form className={styles.composer} onSubmit={submit}>
          <textarea rows={1} value={input} placeholder={placeholder} aria-label="질문 입력"
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input) } }} />
          <button className={styles.send} type="submit" disabled={!input.trim() || waiting} aria-label="전송" title="전송">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4Z" /></svg>
          </button>
        </form>
      </aside>
    </div>
  )
}
