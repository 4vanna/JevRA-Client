import { useEffect, useRef, useState, type FormEvent } from 'react'
import styles from './GraphPage.module.css'
import { Blocks, ScenarioAnswer } from './GraphScenario'
import { isScenario, nodeBlocks, personOf, SCENARIO_Q, scenarioGraph, type Block } from './scenarioData'

/* 인재 그래프 + 챗봇 (발표 시연용 시안)
   그래프: final_front/talent.html 2D 그래프를 public/graph 에 두고 iframe 으로 띄움. 질문 → postMessage 로 그래프 검색 → 결과 요약을 답변으로.
   답변은 Jev 처리 결과 형식(정규화 → 그래프 탐색 → 판정)의 블록으로 보여줌.
   ponytail: 블록 내용은 그래프 검색 결과로 만든 템플릿. 실제 Jev·추천 API 붙일 때 reply() 만 교체 */

type Summary = { type: 'search' | 'node' | 'scNode'; id?: string | null; q: string; total: number; mags: { label: string; kind: string; via?: string; deg: number }[]; groups: Record<string, string[]> }
type Message = { role: 'user' | 'bot'; text?: string; tag?: string; blocks?: Block[]; chips?: string[]; scenario?: boolean }

const SUGGESTIONS = [SCENARIO_Q, 'k8s 경험 있는 사람', 'SKT 프로젝트', 'Python LangChain', '제1금융 도메인']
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
  if (s.type === 'node') {
    const [n] = s.mags
    return { role: 'bot', tag: 'Jev 그래프 탐색', chips, blocks: [
      { h: `노드 선택 · ${n.label} (${n.kind})`, rows: [`전체 연결 ${n.deg}건 · 관계 강도 상위 항목 표시`] },
      { h: '연결 항목', rows: related.length ? related : ['연결 항목 없음'] },
    ] }
  }
  if (!s.mags.length) return { role: 'bot', tag: 'Jev 질의 해석', chips: SUGGESTIONS, blocks: [
    { h: 'Jev 정규화', rows: [`'${s.q}' → 일치 표준 항목 없음`] },
  ], text: '기술·고객사·도메인·직무 표준명 또는 별칭으로 재질의' }
  const norm = s.mags.map(m => m.via ? `'${m.via}' → ${m.label} · ${m.kind} · 별칭 정규화` : `${m.label} · ${m.kind} · 표준명 일치`)
  return { role: 'bot', tag: 'Jev 질의 해석', chips, blocks: [
    { h: 'Jev 정규화', rows: s.total > s.mags.length ? [...norm, `외 ${s.total - s.mags.length}건 일치 · 연결 많은 순 ${s.mags.length}건 표시`] : norm },
    { h: '그래프 탐색 · 직접 연결', rows: related.length ? related : ['연결 항목 없음'] },
  ], text: '노드 선택 시 해당 항목 기준으로 재탐색' }
}

export function GraphPage() {
  const frame = useRef<HTMLIFrameElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [messages, setMessages] = useState<Message[]>([HELLO])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [sel, setSel] = useState<string | null>(null) // 시나리오에서 고른 사람 (그래프 ↔ 카드 공유)

  useEffect(() => {
    const onMessage = (e: MessageEvent<Summary>) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.type || (e.data.type === 'search' && !e.data.q)) return // 빈 검색 = 새 대화 초기화
      const { data } = e
      if (data.type === 'scNode') { // 시나리오 노드 클릭: 사람·경력 → 카드 선택, 기술·프로젝트 → 근거 블록
        const person = data.id ? personOf(data.id) : undefined
        setSel(person ?? null)
        if (person) document.getElementById(`sc-${person}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        const blocks = data.id && !person ? nodeBlocks(data.id) : null
        if (blocks) setMessages(list => [...list, { role: 'user', text: `노드 선택 · ${data.id}` }, { role: 'bot', tag: 'Jev 그래프 탐색', blocks }])
        return
      }
      if (data.type === 'node') setMessages(list => [...list, { role: 'user', text: `노드 선택 · ${data.mags[0]?.label}` }])
      setTimeout(() => { setMessages(list => [...list, reply(data)]); setWaiting(false) }, 500) // 처리하는 느낌만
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
    setSel(null)
    if (isScenario(q)) { // 발표용 고정 시나리오: 그래프에 근거 줄기를 펼치고 준비된 답변
      frame.current?.contentWindow?.postMessage({ type: 'scenario', ...scenarioGraph }, '*')
      setTimeout(() => { setMessages(list => [...list, { role: 'bot', tag: 'Jev 인재 추천', scenario: true }]); setWaiting(false) }, 1200)
      return
    }
    frame.current?.contentWindow?.postMessage({ type: 'search', q: keywords(q) || q }, '*')
  }
  function select(id: string) { // 카드 클릭 → 그래프에서 그 사람 근거 줄기 강조 (다시 누르면 해제)
    const next = sel === id ? null : id
    setSel(next)
    frame.current?.contentWindow?.postMessage({ type: 'scFocus', id: next }, '*')
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input) }
  function reset() {
    setMessages([HELLO])
    setSel(null)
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
              {m.tag && <span className={styles.tag}>{m.tag}</span>}
              {m.scenario ? <ScenarioAnswer sel={sel} onSelect={select} /> : m.blocks && <Blocks blocks={m.blocks} />}
              {m.text && <p className={m.role === 'bot' ? styles.note : undefined}>{m.text}</p>}
              {m.chips && i === messages.length - 1 && (
                <div className={styles.chips}>{m.chips.map(c => <button key={c} onClick={() => ask(c)}>{c}</button>)}</div>
              )}
            </div>
          ))}
          {waiting && <div className={styles.bot}><span className={styles.tag}>Jev</span><p className={styles.typing}>정규화 · 그래프 탐색 중…</p></div>}
        </div>
        <form className={styles.composer} onSubmit={submit}>
          <textarea rows={1} value={input} placeholder="인재 조건을 입력하세요" aria-label="질문 입력"
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input) } }} />
          <button className="btn btn-primary" type="submit" disabled={!input.trim() || waiting}>전송</button>
        </form>
      </aside>
    </div>
  )
}
