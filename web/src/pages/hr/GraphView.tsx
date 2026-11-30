import styles from './GraphPage.module.css'
import { LevelAnswer } from './SkillLevel'
import { levelResult, type Holder } from './skillLevelData'

/* 챗봇 응답 하나를 그대로 그림 (JEV-141). 응답 모양은 public/graph/api.js 목업 = AI POST /api/v1/chat(query·clarify·notice) + BE 그래프 검색
   질문 종류별 화면이 따로 없고, 응답 칸(resolved · results · aggregate · compare · clarify)이 있으면 그 칸을 그림 */
export type Option = { label: string; other?: boolean; where?: Record<string, unknown>; [k: string]: unknown }
export type Reply = {
  type: 'query' | 'clarify' | 'notice'
  label?: string; reason?: string; question?: string; options?: Option[]; pending?: unknown; total?: number
  query?: { searchType: string; expand: string[]; view: string; limit: number }
  resolved?: { text: string; field: string | null; name?: string; status: string }[]
  results?: { employeeId: string; label: string; sub: string; reasons: string[]; state: string }[]
  aggregate?: { kind: string; field: string; name: string; items: { id: string; label: string; n: number; pct: number }[] }
  compare?: { skillset: { id: string; name: string; job: string }; target: Holder; holders: Holder[] }
}

const NOTICE: Record<string, string> = {
  OUT_OF_SCOPE: '인재 탐색과 관련 없는 질문이라 답할 수 없어요. 채용·교육 판단, 급여·평가·근태·개인정보는 다루지 않아요.',
  NOT_FOUND: '질문 속 조건을 표준 항목에서 찾지 못했어요. 기술·고객사·프로젝트 이름을 다시 적어 주세요.',
  INVALID_INPUT: '질문은 2자 이상 500자 이하로 적어 주세요.',
}
const EXPAND: Record<string, string> = { tech: '보유 기술', role: '역할', domain: '도메인', client: '고객사', proj: '프로젝트' }

export function ReplyCard({ r, sel, onPick, onOption }: {
  r: Reply; sel: string | null; onPick: (id: string) => void; onOption: (o: Option, pending: unknown) => void
}) {
  if (r.type === 'notice') return <p>{NOTICE[r.reason ?? ''] ?? '잠시 후 다시 물어봐 주세요.'}</p>
  if (r.type === 'clarify') return (
    <div className={styles.answer}>
      <p>{r.question}</p>
      {r.options?.map(o => <button type="button" key={o.label} className={styles.item} onClick={() => onOption(o, r.pending)}>{o.label}</button>)}
    </div>
  )
  const q = r.query!, results = r.results ?? []
  const lv = r.compare && (() => {
    const t = r.compare.target  // 보유자 목록 안의 본인 점은 빨간 점(target)으로 바꿔 끼움
    return levelResult(r.compare.skillset, t, r.compare.holders.map(h => h.id === t.id && h.level === t.level ? t : h))
  })()
  return (
    <div className={styles.answer}>
      <section className={styles.block}>
        <h4>{r.label} · 이렇게 이해했어요</h4>
        <p className={styles.std}>
          {r.resolved?.map((x, i) => (
            <span key={i}><small>{x.status === 'linked' ? x.text : '확인 못 함'}</small>{x.status === 'linked' ? x.name : x.text}</span>
          ))}
          {q.expand.length > 0 && <span><small>펼칠 정보</small>{q.expand.map(k => EXPAND[k]).join(' · ')}</span>}
        </p>
      </section>
      {lv && <LevelAnswer r={lv} />}
      {r.aggregate && (
        <section className={styles.block}>
          <h4>{r.total}명의 {r.aggregate.name} · 막대를 누르면 그 {r.aggregate.name}를 가진 사람</h4>
          {r.aggregate.items.map(c => (
            <button type="button" key={c.id} className={styles.bar}
              onClick={() => onOption({ label: c.label, searchType: 'employee_search', view: 'graph', expand: [], where: { [r.aggregate!.field]: [c.id] } }, q)}>
              <span>{c.label}</span><i><i style={{ width: `${c.pct * 100}%` }} /></i><b>{c.n}명 · {Math.round(c.pct * 100)}%</b>
            </button>
          ))}
        </section>
      )}
      {!r.aggregate && !lv && (
        <section className={styles.block}>
          <h4>{results.length ? `조건에 맞는 ${r.total}명${r.total! > results.length ? ` 중 ${results.length}명` : ''}` : '조건에 맞는 사람이 없어요'}</h4>
          {results.map((p, i) => (
            <button type="button" key={p.employeeId} className={`${styles.item} ${sel === p.employeeId ? styles.recOn : ''}`}
              aria-pressed={sel === p.employeeId} onClick={() => onPick(p.employeeId)}>
              <b>{i + 1}. {p.label}</b> <small>{p.sub}</small>
              <span className={styles.skills}>{p.reasons.map(c => <span key={c} className={styles.hit}>{c}</span>)}<span>{p.state}</span></span>
            </button>
          ))}
        </section>
      )}
      {!r.aggregate && <p className={styles.rule}>그래프의 노드를 누르면 근거 경로를 강조하고, 한 번 더 누르면 그 노드로 이어서 물어봐요.</p>}
    </div>
  )
}
