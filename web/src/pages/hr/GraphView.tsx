import type { CareerEntries } from '../../config/careerFields'
import styles from './GraphPage.module.css'
import { RecCard, type Card } from './GraphScenario'
import { LevelAnswer } from './SkillLevel'
import { levelResult, type Holder } from './skillLevelData'
import { Treemap } from './Treemap'
import type { Score, ScoreRow } from '../../services/chat'

/* 챗봇 응답 하나를 그대로 그림 (JEV-141). 응답 모양은 public/graph/api.js 목업 = AI POST /api/v1/chat(query·clarify·notice) + BE 그래프 검색
   질문 종류별 화면이 따로 없고, 응답 칸(resolved · results · aggregate · compare · clarify)이 있으면 그 칸을 그림 */
export type Option = { label: string; other?: boolean; where?: Record<string, unknown>; [k: string]: unknown }
export type Reply = {
  type: 'query' | 'clarify' | 'notice'
  label?: string; reason?: string; question?: string; options?: Option[]; pending?: unknown; total?: number
  query?: { searchType: string; expand: string[]; view: string; limit: number }
  resolved?: { text: string; field: string | null; name?: string; status: string; color?: string; kind?: string }[]
  results?: Result[]
  recommend?: string   // local: 추천 1명 (산점도 ◆, 카드 '추천')
  score?: Score        // local: 조건별 적합도 (순위·근거·프롬프트·Jev 원본 답)
  aggregates?: { kind: string; field: string; name: string; items: { id: string; label: string; n: number; pct: number; group?: string }[] }[]   // 끝난 프로젝트 점검: 기술·역할 두 개
  compare?: { skillset: { id: string; name: string; job: string }; target: Holder; holders: Holder[] }
}

type Result = {
  employeeId: string; label: string; sub: string; reasons: string[]; state: string; career: CareerEntries
  chips?: { t: string; kind: string; color?: string }[]   // local: 제목 없이 색으로 종류 구분
  basis: { kind: string; name: string; n: number; projects: string[] }[]
}
const f2 = (v: number | null | undefined) => v == null ? '자료 없음' : v.toFixed(2)
// local: 조건 한 줄 요약 = Jev 적합 확률 (프롬프트·원본 답은 분석 로그에만)
const summary = (v: ScoreRow['scores'][string] | undefined) => v?.value == null ? 'Jev 판정 실패' : `적합 ${f2(v.value)}`
// local: 조건별 Jev 적합도 카드 — 추천 표시, 축 값, 조건마다 한 줄
function scoreCard(c: Card, s: Score, row: ScoreRow, rec?: string): Card {
  const axes = new Set(s.axes.map(a => a.key))
  return {
    ...c,
    score: row.employeeId === rec ? '추천' : undefined,
    chips: [...(row.recommend != null ? [{ t: `추천도 ${f2(row.recommend)}`, kind: '추천도', hit: true }] : []),
      ...s.axes.map(a => ({ t: `${a.label} ${f2(Number(row.axisRaw[a.key]))}`, kind: '순위 축', hit: true }))],
    basis: { title: '조건별 적합도 (Jev)', rows: s.conditions.map(k => ({
      kind: `${k.kind} · ${k.label}`, note: axes.has(k.key) ? '순위 축' : '', text: summary(row.scores[k.key]),
    })) },
  }
}

// API 결과 한 명 → 발표 시나리오와 같은 추천 카드 (만족한 조건 = 칩, 추천 근거 = 조건마다 근거 프로젝트)
const resultCard = (p: Result, i: number, rec?: string): Card => ({
  id: p.employeeId, name: p.label, rank: i + 1, meta: p.sub, fit: ['현재', p.state], score: p.employeeId === rec ? '추천' : undefined,
  chips: p.chips?.map(x => ({ t: x.t, kind: x.kind, color: x.color, hit: true })) ?? p.reasons.map(t => ({ t, hit: true })),
  basis: { title: '추천 근거 · 만족한 조건', rows: p.basis.map(b => ({
    kind: b.kind, note: b.n ? `근거 프로젝트 ${b.n}건` : '', text: <><b>{b.name}</b>{b.projects.length > 0 && <> · {b.projects.join(', ')}{b.n > b.projects.length && ' …'}</>}</>,
  })) },
  career: p.career,
  profileId: p.employeeId,   // local: 펼치면 경력 기술서 MD
})

const NOTICE: Record<string, string> = {
  OUT_OF_SCOPE: '인재 탐색과 관련 없는 질문이라 답할 수 없어요. 채용·교육 판단, 급여·평가·근태·개인정보는 다루지 않아요.',
  NOT_FOUND: '질문 속 조건을 표준 항목에서 찾지 못했어요. 기술·고객사·프로젝트 이름을 다시 적어 주세요.',
  INVALID_INPUT: '질문은 2자 이상 500자 이하로 적어 주세요.',
  NO_TEAM: '로그인한 계정에 연결된 팀이 없어 팀원 안에서 찾을 수 없어요.',
}
// local: 트리맵 색 = 그래프 노드·칩 색 (public/graph/index.html --n-*, services/chat.ts CHIP_COLOR)
const KIND_COLOR: Record<string, string> = { tech: '#2f6fed', role: '#b45309', domain: '#db2777', client: '#7c3aed', proj: '#3f3f3f' }
const EXPAND: Record<string, string> = { tech: '보유 기술', role: '역할', domain: '도메인', client: '고객사', proj: '프로젝트' }

export function ReplyCard({ r, sel, onSelect, onExpand, onOption }: {
  r: Reply; sel: string | null; onSelect: (id: string) => void; onExpand: (c: Card) => void; onOption: (o: Option, pending: unknown) => void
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
        <h4>핵심 태그</h4>
        <p className={styles.std}>
          {r.resolved?.map((x, i) => x.color && x.status === 'linked'
            // local: 연결된 조건은 제목 없이 색으로 (고객사 보라 · 기술 파랑 · 도메인 분홍 · 역할 갈색 …). 종류는 툴팁·스크린리더로
            ? <span key={i} title={x.kind} aria-label={`${x.kind} ${x.name}`}
                style={{ color: x.color, background: `${x.color}14`, boxShadow: `inset 0 0 0 1px ${x.color}33`, fontWeight: 600 }}>{x.name}</span>
            : <span key={i}><small>{x.status === 'linked' ? x.text : '확인 못 함'}</small>{x.status === 'linked' ? x.name : x.text}</span>
          )}
          {q.expand.length > 0 && <span><small>펼칠 정보</small>{q.expand.map(k => EXPAND[k]).join(' · ')}</span>}
        </p>
      </section>
      {lv && <LevelAnswer r={lv} />}
      {r.aggregates?.map(ag => (
        <section key={ag.kind} className={styles.block}>
          <h4>{r.total}명이 쓴 {ag.name}{ag.field && ` · 막대를 누르면 그 ${ag.name}를 가진 사람`}</h4>
          {/* local: 분포 = 트리맵 (면적 = 사람 수, 기술은 종류별 색). 막대 목록 대신 */}
          <Treemap items={ag.items} color={KIND_COLOR[ag.kind] ?? '#2f6fed'} onPick={ag.field
            ? c => onOption({ label: c.label, searchType: 'employee_search', view: 'graph', expand: [], where: { [ag.field]: [c.id] } }, q) : undefined} />
        </section>
      ))}
      {!r.aggregates && !lv && (
        <section className={styles.block}>
          <h4>{results.length ? `조건에 맞는 ${r.total}명${r.total! > results.length ? ` 중 ${results.length}명` : ''}` : '조건에 맞는 사람이 없어요'}</h4>
          {results.map((p, i) => {
            const row = r.score?.ranked.find(x => x.employeeId === p.employeeId), c = resultCard(p, i, r.recommend)
            return <RecCard key={p.employeeId} c={row ? scoreCard(c, r.score!, row, r.recommend) : c} on={sel === p.employeeId} onSelect={onSelect} onExpand={onExpand} />
          })}
        </section>
      )}
      {<p className={styles.rule}>그래프의 노드를 누르면 근거 경로를 강조하고, 한 번 더 누르면 그 노드로 이어서 물어봐요.</p>}
    </div>
  )
}
