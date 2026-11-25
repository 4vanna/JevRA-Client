import { useEffect, useRef, useState, type FormEvent } from 'react'
import styles from './GraphPage.module.css'
import { ScenarioAnswer } from './GraphScenario'
import { isScenario, SCENARIO_Q, scenarioGraph } from './scenarioData'

/* 인재 그래프 + 챗봇 (발표 시연용 시안)
   그래프: final_front/talent.html 2D 그래프를 public/graph 에 두고 iframe 으로 띄움. 질문 → postMessage 로 그래프 검색 → 결과 요약을 답변으로.
   ponytail: 답변은 그래프 검색 결과로 만든 템플릿 문장. 실제 LLM 답변은 백엔드 챗 API 붙일 때 reply() 만 교체 */

type Summary = { type: 'search' | 'node'; q: string; total: number; mags: { label: string; kind: string; via?: string; deg: number }[]; groups: Record<string, string[]> }
type Message = { role: 'user' | 'bot'; text: string; chips?: string[]; scenario?: boolean }

const SUGGESTIONS = [SCENARIO_Q, 'k8s 경험 있는 사람', 'SKT 프로젝트', 'Python LangChain', '제1금융 도메인']
const HELLO: Message = { role: 'bot', text: '안녕하세요, JevRA 인재 그래프 도우미예요. 찾는 기술·고객사·도메인·직무를 말씀해 주세요. 자유롭게 적은 표기(예: k8s, SKT)도 표준 항목으로 바꿔서 그래프에 보여드려요.', chips: SUGGESTIONS }
// 문장에서 검색어만 남김: 요청 말투와 조사를 뗀다
const STOP = /^(찾아줘|찾아|알려줘|보여줘|해줘|있는|사람|인재|직원|구성원|경험|프로젝트|누구|누가|어떤|관련|좀|중에)$/
const keywords = (text: string) => text.split(/[\s,?!.]+/)
  .map(w => w.replace(/(으로|에서|이랑|하고|을|를|은|는|이|가|의|와|과|로|에|도)$/, ''))
  .filter(w => w.length > 1 && !STOP.test(w)).join(' ')

function reply(s: Summary): Message {
  const groups = Object.entries(s.groups)
  const related = groups.map(([kind, list]) => `· ${kind} ${list.length}개 — ${list.slice(0, 3).join(', ')}${list.length > 3 ? ' 외' : ''}`).join('\n')
  if (s.type === 'node') {
    const [n] = s.mags
    return { role: 'bot', text: `${n.label} (${n.kind})를 중심으로 그래프를 펼쳤어요. 전체 연결 ${n.deg}개 중 관계가 강한 항목이에요.\n${related}`, chips: groups.flatMap(([, list]) => list.slice(0, 1)).slice(0, 3) }
  }
  if (!s.mags.length) return { role: 'bot', text: `'${s.q}'에 맞는 표준 항목을 찾지 못했어요. 기술명, 고객사, 도메인, 직무 이름으로 다시 물어봐 주세요.`, chips: SUGGESTIONS }
  const found = s.mags.map(m => m.via ? `'${m.via}' → ${m.label} (${m.kind}, 정규화)` : `${m.label} (${m.kind})`).join(', ')
  return {
    role: 'bot',
    text: `${found}${s.total > s.mags.length ? ` 등 ${s.total}개` : ''}를 찾았어요. 그래프에 직접 연결된 항목이에요.\n${related || '· 연결된 항목이 없어요'}\n\n점을 누르면 그 항목 중심으로 다시 보여드려요.`,
    chips: groups.flatMap(([, list]) => list.slice(0, 1)).slice(0, 3),
  }
}

export function GraphPage() {
  const frame = useRef<HTMLIFrameElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [messages, setMessages] = useState<Message[]>([HELLO])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    const onMessage = (e: MessageEvent<Summary>) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.type || (e.data.type === 'search' && !e.data.q)) return // 빈 검색 = 새 대화 초기화
      const { data } = e
      if (data.type === 'node') setMessages(list => [...list, { role: 'user', text: `${data.mags[0]?.label} 자세히 보기` }])
      setTimeout(() => { setMessages(list => [...list, reply(data)]); setWaiting(false) }, 500) // 답변하는 느낌만
    }
    addEventListener('message', onMessage)
    return () => removeEventListener('message', onMessage)
  }, [])
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }) }, [messages, waiting])

  function ask(text: string) {
    const q = text.trim()
    if (!q || waiting) return
    setMessages(list => [...list, { role: 'user', text: q }])
    setInput('')
    setWaiting(true)
    if (isScenario(q)) { // 발표용 고정 시나리오: 그래프에 근거 줄기를 펼치고 준비된 답변
      frame.current?.contentWindow?.postMessage({ type: 'scenario', ...scenarioGraph }, '*')
      setTimeout(() => { setMessages(list => [...list, { role: 'bot', text: '', scenario: true }]); setWaiting(false) }, 1200)
      return
    }
    frame.current?.contentWindow?.postMessage({ type: 'search', q: keywords(q) || q }, '*')
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input) }
  function reset() {
    setMessages([HELLO])
    frame.current?.contentWindow?.postMessage({ type: 'search', q: '' }, '*')
  }

  return (
    <div className={styles.page}>
      <iframe ref={frame} className={styles.graph} src="./graph/index.html" title="인재 관계 그래프" />
      <aside className={styles.chat} aria-label="인재 그래프 챗봇">
        <header className={styles.chatHead}>
          <h2 className="section-title">JevRA 어시스턴트</h2>
          <button className="btn" onClick={reset}>새 대화</button>
        </header>
        <div className={styles.log} ref={log} aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? styles.user : styles.bot}>
              {m.scenario ? <ScenarioAnswer /> : <p>{m.text}</p>}
              {m.chips && i === messages.length - 1 && (
                <div className={styles.chips}>{m.chips.map(c => <button key={c} onClick={() => ask(c)}>{c}</button>)}</div>
              )}
            </div>
          ))}
          {waiting && <div className={styles.bot}><p className={styles.typing}>Jev가 그래프에서 근거를 찾는 중…</p></div>}
        </div>
        <form className={styles.composer} onSubmit={submit}>
          <textarea rows={1} value={input} placeholder="인재 그래프에 물어보세요" aria-label="질문 입력"
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input) } }} />
          <button className="btn btn-primary" type="submit" disabled={!input.trim() || waiting}>전송</button>
        </form>
      </aside>
    </div>
  )
}
