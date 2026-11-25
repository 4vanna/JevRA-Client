import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import styles from './GraphPage.module.css'
import { Blocks, RecCard, ScenarioAnswer } from './GraphScenario'
import { isScenario, PEOPLE, SCENARIO_Q, scenarioGraph, type Block } from './scenarioData'
import { LevelAnswer } from './SkillLevel'
import { isLevelQuestion, LEVEL_Q, levelAnswer, type LevelResult } from './skillLevelData'

/* 인재 그래프 + 챗봇 (발표 시연용 시안)
   그래프: final_front/talent.html 2D 그래프를 public/graph 에 두고 iframe 으로 띄움. 질문 → postMessage 로 그래프 검색 → 결과 요약을 답변으로.
   답변은 Jev 처리 결과 형식(정규화 → 그래프 탐색 → 판정)의 블록으로 보여줌.
   ponytail: 블록 내용은 그래프 검색 결과로 만든 템플릿. 실제 Jev·추천 API 붙일 때 reply() 만 교체 */

type Summary = { type: 'search'; q: string; total: number; mags: { label: string; kind: string; via?: string; deg: number }[]; groups: Record<string, string[]> }
type Message = { role: 'user' | 'bot'; text?: string; tag?: string; blocks?: Block[]; chips?: string[]; scenario?: boolean; level?: LevelResult }

const SUGGESTIONS = [SCENARIO_Q, LEVEL_Q, 'k8s 경험 있는 사람', 'SKT 프로젝트', 'Python LangChain', '제1금융 도메인']
const HELLO: Message = {
  role: 'bot', tag: 'JevRA',
  blocks: [{ h: '인재 그래프 질의', rows: ['자연어 조건 → Jev 정규화(기술·고객사·도메인·직무 표준 항목) → 그래프 근거 경로 탐색', '자유 표기도 표준 항목으로 변환 (예: k8s → Kubernetes, SKT → SK텔레콤)'] }],
  chips: SUGGESTIONS,
}
// 문장에서 검색어만 남김: 요청 말투와 조사를 뗀다
const STOP = /^(찾아줘|찾아|알려줘|보여줘|해줘|있는|사람|인재|직원|구성원|경험|프로젝트|누구|누가|어떤|관련|좀|중에)$/
const keywords = (text: string) => text.split(/[\s,?!.]+/)
  .map(w => w.replace(/(으로|에서|이랑|하고|을|를|은|는|이|가|의|와|과|로|에|도)$/, ''))
  .filter(w => w.length > 1 && !STOP.test(w)).join(' ')

function reply(s: Summary): Message {
  const groups = Object.entries(s.groups)
  const related = groups.map(([kind, list]) => `${kind} ${list.length} — ${list.slice(0, 3).join(', ')}${list.length > 3 ? ' 외' : ''}`)
  const chips = groups.flatMap(([, list]) => list.slice(0, 1)).slice(0, 3)
  if (!s.mags.length) return { role: 'bot', tag: 'Jev 질의 해석', chips: SUGGESTIONS, blocks: [
    { h: 'Jev 정규화', rows: [`'${s.q}' → 일치 표준 항목 없음`] },
  ], text: '기술·고객사·도메인·직무 표준명 또는 별칭으로 재질의' }
  const norm = s.mags.map(m => m.via ? `'${m.via}' → ${m.label} · ${m.kind} · 별칭 정규화` : `${m.label} · ${m.kind} · 표준명 일치`)
  return { role: 'bot', tag: 'Jev 질의 해석', chips, blocks: [
    { h: 'Jev 정규화', rows: s.total > s.mags.length ? [...norm, `외 ${s.total - s.mags.length}건 일치 · 연결 많은 순 ${s.mags.length}건 표시`] : norm },
    { h: '그래프 탐색 · 직접 연결', rows: related.length ? related : ['연결 항목 없음'] },
  ] }
}

export function GraphPage() {
  const frame = useRef<HTMLIFrameElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [messages, setMessages] = useState<Message[]>([HELLO])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [sel, setSel] = useState<string | null>(null) // 시나리오에서 고른 사람 (그래프 ↔ 카드 공유)
  const [open, setOpen] = useState(false) // 처음엔 그래프만, 말풍선 버튼으로 채팅을 그래프 위에 띄움
  const [width, setWidth] = useState(400) // 왼쪽 손잡이로 넓혀 이력서 보기
  const [full, setFull] = useState<string | null>(null) // 채팅창 전체로 크게 본 사람 카드

  useEffect(() => {
    const onMessage = (e: MessageEvent<Summary>) => {
      if (e.source !== frame.current?.contentWindow || e.data?.type !== 'search' || !e.data.q) return // 채팅 → 그래프 방향만: 질문에 대한 검색 결과만 답변으로 // 빈 검색 = 새 대화 초기화
      const { data } = e
      setMessages(list => [...list, reply(data)]); setWaiting(false)
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [])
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
    if (isLevelQuestion(q)) { // 연차별 스킬셋 수준 비교 (목업): 채팅 안 산점도 + 동일 연차대 통계. 그래프는 그대로
      const r = levelAnswer(q)
      setTimeout(() => {
        setMessages(list => [...list, 'missing' in r
          ? { role: 'bot', tag: 'Jev 질의 해석', blocks: [{ h: 'Jev 정규화', rows: [`'${r.missing}' → 일치 구성원 없음`] }], chips: [LEVEL_Q] }
          : { role: 'bot', tag: 'Jev 스킬셋 비교', level: r }])
        setWaiting(false)
      }, 900)
      return
    }
    if (isScenario(q)) { // 발표용 고정 시나리오: 그래프에 근거 줄기를 펼치고 준비된 답변
      setTimeout(() => {
        frame.current?.contentWindow?.postMessage({ type: 'scenario', ...scenarioGraph }, '*')
        setMessages(list => [...list, { role: 'bot', tag: 'Jev 인재 추천', scenario: true }]); setWaiting(false)
      }, 1200)
      return
    }
    // 처리하는 느낌만: 로딩이 끝난 뒤 그래프 검색 → 결과 요약이 오면 바로 답변
    setTimeout(() => frame.current?.contentWindow?.postMessage({ type: 'search', q: keywords(q) || q }, '*'), 500)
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
    setFull(null)
    setMessages([HELLO])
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
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? styles.user : styles.bot}>
              {m.tag && <span className={styles.tag}>{m.tag}</span>}
              {m.scenario ? <ScenarioAnswer sel={sel} onSelect={select} onExpand={expand} /> : m.level ? <LevelAnswer r={m.level} /> : m.blocks && <Blocks blocks={m.blocks} />}
              {m.text && <p className={m.role === 'bot' ? styles.note : undefined}>{m.text}</p>}
              {m.chips && i === messages.length - 1 && (
                <div className={styles.chips}>{m.chips.map(c => <button key={c} onClick={() => ask(c)}>{c}</button>)}</div>
              )}
            </div>
          ))}
          {waiting && <div className={styles.bot}><span className={styles.tag}>Jev</span><p className={styles.typing}>정규화 · 그래프 탐색 중…</p></div>}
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
          <textarea rows={1} value={input} placeholder="인재 조건을 입력하세요" aria-label="질문 입력"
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
