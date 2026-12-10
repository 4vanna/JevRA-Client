import { graphNodeColor } from '../../domain/graphNodeColor'
import type { CareerEntries } from '../../config/careerFields'
import styles from './GraphPage.module.css'
import { RecCard, type Card } from './GraphResultCard'
import { LevelAnswer } from './SkillLevel'
import { levelResult, type CompareAverage, type CompareBasis, type Holder } from './skillLevelData'
import { Treemap } from './Treemap'
import type { Score, ScoreCond, ScoreRow } from '../../services/chat'
import type { EvidenceTarget } from '../../domain/evidence'

/* 챗봇 응답 하나를 그대로 그림 (JEV-141 · JEV-223). 응답 모양은 AI 에이전트 + BE POST /api/v1/chat(answer·clarify·notice)
   질문 종류별 화면이 따로 없고, 응답 칸(resolved · results · aggregates · compare · clarify)이 있으면 그 칸을 그림 */
export type Option = { label: string; other?: boolean; where?: Record<string, unknown>; [k: string]: unknown }
export type Reply = {
  type: 'query' | 'clarify' | 'notice'
  label?: string; reason?: string; message?: string; question?: string; options?: Option[]; pending?: unknown; total?: number
  query?: { searchType: string; expand: string[]; view: string; limit: number }
  resolved?: { text: string; field: string | null; name?: string; status: string; color?: string; kind?: string }[]
  unapplied?: { field: string; reason: string }[]
  results?: Result[]
  recommend?: string   // 추천 1명 (산점도 ◆, 카드 '추천')
  score?: Score        // AI 조건별 평가 (룰베이스 축 값: 순위·근거·산점도 축·안내)
  aggregates?: { kind: string; field: string; name: string; items: { id: string; label: string; n: number; pct: number; group?: string }[] }[]
  compare?: { basis?: CompareBasis; skillset: { id: string; name: string; job: string }; target: Holder; holders: Holder[]; average?: CompareAverage; evidenceNames?: string[] }
  compareNotice?: string
}

type Result = {
  employeeId: string; label: string; sub: string; reasons: string[]; state: string; career: CareerEntries
  profileAvailable?: boolean
  chips?: { t: string; kind: string; color?: string }[]   // 제목 없이 색으로 종류 구분
  basis: { kind: string; name: string; n: number; projects: string[] }[]
  evidence?: EvidenceTarget[]   // 크게 보기 원문에서 하이라이트할 근거
}
const f2 = (v: number | null | undefined) => v == null ? '자료 없음' : v.toFixed(2)
// 조건 한 줄 요약: 일반 조건 = 등급 · 관련 프로젝트 수 (AI detail), 경력 = 후보 중 최대 대비, 투입 가능 = 가능·불가
function summary(c: ScoreCond, row: ScoreRow): string {
  const v = row.scores[c.key], d = row.detail?.[c.key]
  if (d) return `${d.grade} · 관련 프로젝트 ${d.rows}건`
  if (v == null) return '자료 없음'
  if (c.kind === '투입 가능') return v >= .5 ? '기간 안에 투입 가능' : '기간 안에 투입 어려움'
  if (c.kind === '경력') return `후보 중 최대 경력 대비 ${f2(v)}`
  return f2(v)
}
// 조건별 평가 카드 — 추천 표시, 순위 축 값(등급), 조건마다 한 줄
function scoreCard(c: Card, s: Score, row: ScoreRow, rec?: string): Card {
  const axes = new Set(s.axes)
  const condByKey = new Map(s.conditions.map(k => [k.key, k]))
  return {
    ...c,
    rank: row.rank ?? '-',
    score: row.employeeId === rec ? '추천' : undefined,
    chips: [
      ...(row.recommend != null ? [{ t: `추천도 ${f2(row.recommend)}`, kind: '추천도', hit: true }] : []),
      ...s.axes.map(key => {
        const cond = condByKey.get(key)
        const val = row.detail?.[key]?.grade ?? f2(row.scores[key])
        return { t: `${cond?.label ?? key} ${val}`, kind: '순위 축', hit: true }
      }),
    ],
    basis: {
      title: '조건별 평가 · 등급과 관련 프로젝트 수',
      rows: s.conditions.map(k => ({
        kind: `${k.kind} · ${k.label}`,
        note: axes.has(k.key) ? '순위 축' : '',
        text: summary(k, row),
      })),
    },
  }
}

// API 결과 한 명을 추천 카드로 변환 (만족한 조건 = 칩, 추천 근거 = 조건마다 근거 프로젝트)
const resultCard = (p: Result, i: number, rec?: string): Card => ({
  id: p.employeeId, name: p.label, rank: i + 1, meta: p.sub, fit: ['현재', p.state], score: p.employeeId === rec ? '추천' : undefined,
  chips: p.chips?.map(x => ({ t: x.t, kind: x.kind, color: x.color, hit: true })) ?? p.reasons.map(t => ({ t, hit: true })),
  basis: {
    title: '추천 근거 · 만족한 조건',
    rows: p.basis.map(b => ({
      kind: b.kind, note: b.n ? `근거 프로젝트 ${b.n}건` : '',
      text: <><b>{b.name}</b>{b.projects.length > 0 && <> · {b.projects.join(', ')}{b.n > b.projects.length && ' …'}</>}</>,
    })),
  },
  career: p.career,
  profileId: p.profileAvailable === false ? undefined : p.employeeId,   // 크게 보기(full)에서 경력 기술서 MD
  evidence: p.evidence,
})

const NOTICE: Record<string, string> = {
  OUT_OF_SCOPE: '인재 탐색과 관련 없는 질문이라 답할 수 없어요. 채용·교육 판단, 급여·평가·근태·개인정보는 다루지 않아요.',
  NOT_FOUND: '질문 속 조건을 표준 항목에서 찾지 못했어요. 기술·고객사·프로젝트 이름을 다시 적어 주세요.',
  INVALID_INPUT: '질문은 2자 이상 500자 이하로 적어 주세요.',
  NO_TEAM: '로그인한 계정에 연결된 팀이 없어 팀원 안에서 찾을 수 없어요.',
  TOO_MANY_CLARIFY: '질문을 이해하지 못했어요. 조건을 바꿔 다시 질문해 주세요.',
  PLANNED: '아직 지원 예정인 질문 유형이에요. 다른 조건으로 물어봐 주세요.',
  TIMEOUT: '답변 생성 시간이 초과되었어요. 조건을 줄이거나 잠시 후 다시 물어봐 주세요.',
  NETWORK_ERROR: '서버에 연결할 수 없어요. 네트워크 상태를 확인한 뒤 다시 시도해 주세요.',
  AI_UNAVAILABLE: 'AI 답변 서버에 일시적인 오류가 발생했어요. 잠시 후 다시 시도해 주세요.',
  GRAPH_UNAVAILABLE: '그래프 데이터베이스에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.',
  UNAUTHORIZED: '로그인이 만료되었어요. 다시 로그인해 주세요.',
  CLIENT_ERROR: '응답 데이터를 화면에 표시하는 중 오류가 발생했어요.',
}
// 트리맵 색 = 그래프 노드·칩 색 (public/graph/index.html --n-*, services/chat.ts CHIP_COLOR)
const KIND_COLOR: Record<string, string> = { tech: graphNodeColor('tech'), role: graphNodeColor('role'), domain: graphNodeColor('domain'), client: graphNodeColor('client'), proj: graphNodeColor('proj'), job: graphNodeColor('job') }
const EXPAND: Record<string, string> = { tech: '보유 기술', role: '역할', domain: '도메인', client: '고객사', proj: '프로젝트', job: '직무' }

export function ReplyCard({ r, sel, onSelect, onExpand, onOption }: {
  r: Reply; sel: string | null; onSelect: (id: string) => void; onExpand: (c: Card) => void; onOption: (o: Option, pending: unknown) => void
}) {
  if (r.type === 'notice') return <p>{r.message || NOTICE[r.reason ?? ''] || '잠시 후 다시 물어봐 주세요.'}</p>
  if (r.type === 'clarify') return (
    <div className={styles.answer}>
      <p>{r.question}</p>
      {r.options?.map(o => <button type="button" key={o.label} className={styles.item} onClick={() => onOption(o, r.pending)}>{o.label}</button>)}
    </div>
  )
  const q = r.query!, results = r.results ?? [], aggregates = r.aggregates ?? []
  const hasAggregates = aggregates.length > 0
  const isAggregateView = q.view === 'aggregate'
  const lv = r.compare && (() => {
    const t = r.compare.target  // 보유자 목록 안의 본인 점은 빨간 점(target)으로 바꿔 끼움
    const hasSelf = r.compare.holders.some(h => h.id === t.id)
    const hs = hasSelf
      ? r.compare.holders.map(h => h.id === t.id ? t : h)
      : [...r.compare.holders, t]
    return levelResult(r.compare.skillset, t, hs, r.compare.basis ?? 'SKILLSET', r.compare.average ?? null, r.compare.evidenceNames)
  })()
  const hasUnapplied = (r.unapplied?.length ?? 0) > 0 || (r.resolved?.some(x => x.status === 'unresolved') ?? false)
  const showBanner = Boolean(r.message && (hasUnapplied || (isAggregateView && !hasAggregates) || (!results.length && !hasAggregates && !lv && !r.compareNotice)))
  return (
    <div className={styles.answer}>
      {((r.resolved?.length ?? 0) > 0 || q.expand.length > 0) && (
        <section className={styles.block}>
          <h4>핵심 태그</h4>
          <p className={styles.std}>
            {r.resolved?.map((x, i) => x.color && x.status === 'linked'
              // 연결된 조건은 제목 없이 색으로 (고객사 보라 · 기술 파랑 · 도메인 분홍 · 역할 갈색 …). 종류는 툴팁·스크린리더로
              ? <span key={i} title={x.kind} aria-label={`${x.kind} ${x.name}`}
                  style={{ color: `color-mix(in srgb, ${x.color} var(--graph-tag-color-weight), var(--ink))`, background: `${x.color}14`, boxShadow: `inset 0 0 0 1px ${x.color}33`, fontWeight: 600 }}>{x.name}</span>
              : <span key={i}><small>{x.status === 'linked' || x.status === 'name' ? (x.kind ?? x.text) : '확인 못 함'}</small>{x.status === 'linked' || x.status === 'name' ? (x.name ?? x.text) : x.text}</span>
            )}
            {q.expand.length > 0 && <span><small>펼칠 정보</small>{q.expand.map(k => EXPAND[k] ?? k).join(' · ')}</span>}
          </p>
        </section>
      )}
      {showBanner && <p className={styles.chatNotice}>{r.message}</p>}
      {r.compareNotice && <p className={styles.chatNotice}>{r.compareNotice}</p>}
      {lv && <LevelAnswer r={lv} onExpand={onExpand} />}
      {aggregates.map(ag => (
        <section key={ag.kind} className={styles.block}>
          <h4>{r.total}명의 {ag.name} 분포{ag.field && ` · 막대를 누르면 그 ${ag.name}를 가진 사람`}</h4>
          {/* 분포 = 트리맵 (면적 = 사람 수, 기술·고객사는 분류별 색) */}
          <Treemap items={ag.items} color={KIND_COLOR[ag.kind] ?? graphNodeColor('tech')} onPick={ag.field
            ? c => onOption({ label: c.label, searchType: 'employee_search', view: 'graph', expand: [], where: { [ag.field]: [c.id] } }, q) : undefined} />
        </section>
      ))}
      {isAggregateView && !hasAggregates && !showBanner && (
        <p className={styles.chatNotice}>{r.total ? '표시할 분포 항목이 없어요.' : '조건에 맞는 사람이 없어요.'}</p>
      )}
      {!hasAggregates && !isAggregateView && !lv && !r.compareNotice && (
        <section className={styles.block}>
          <h4>{results.length ? `조건에 맞는 ${r.total}명${r.total! > results.length ? ` 중 ${results.length}명` : ''}` : '조건에 맞는 사람이 없어요'}</h4>
          {results.map((p, i) => {
            const row = r.score?.rows.find(x => x.employeeId === p.employeeId), c = resultCard(p, i, r.recommend)
            return <RecCard key={p.employeeId} c={row ? scoreCard(c, r.score!, row, r.recommend) : c} on={sel === p.employeeId} onSelect={onSelect} onExpand={onExpand} />
          })}
          {r.score?.notes?.map((note, i) => <p key={i} className={styles.note}>{note}</p>)}
        </section>
      )}
    </div>
  )
}
