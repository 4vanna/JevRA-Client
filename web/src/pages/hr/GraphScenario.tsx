import { useState, type ReactNode } from 'react'
import { sections, type CareerEntries, type Section } from '../../config/careerFields'
import { templateGroups } from '../../domain/careerTemplate'
import styles from './GraphPage.module.css'
import { ProfileMarkdown } from '../../components/ProfileMarkdown'
import type { EvidenceTarget } from '../../domain/evidence'
import { careerOf, EXCLUDED, FUNNEL, holds, PEOPLE, PROJECT, QUERY, RULE } from './scenarioData'

/* 경력 입력 페이지에서 저장한 이력(template.md 섹션 구조)을 이력서처럼 그림. 섹션 이름·순서는 경력 입력과 같은 sections 정의를 씀 */
const period = (s?: string, e?: string) => [s, e].filter(Boolean).join(' – ')
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
const LINE: Partial<Record<Section, (v: Record<string, string>) => [title: string, meta?: string, body?: string]>> = {
  jobs: v => [join(v['직무'], v['직무등급']), join(`${v['스킬셋']} ${v['스킬셋 수준']}`, `직무 경력 ${v['직무별 경력']}`, v['스킬셋 부여일'] && `부여 ${v['스킬셋 부여일']}`), v['설명']],
  competencies: v => ['', '', v['핵심역량']],
  projects: v => [v['프로젝트명'], join(v['고객사'], v['도메인'], v['수행 역할'], period(v['시작일'], v['종료일'])), join(v['프로젝트 사용 기술'] && `기술 ${v['프로젝트 사용 기술']}`, v['주요성과 및 수행 내용'])],
  assignments: v => [v['팀 이름'], period(v['시작일'], v['종료일']), v['수행 업무 및 조직 맥락']],
  certificates: v => [v['자격증명'], join(v['구분'], v['발급기관'], v['취득일'])],
  activities: v => [v['활동명'], join(v['구분 · 유형'], v['활동 기간']), v['활동 설명']],
  awards: v => [v['포상명'], join(v['수여 주체'], v['수상일']), v['포상 사유']],
}
function Resume({ entries }: { entries: CareerEntries }) {
  return templateGroups.filter(g => entries[g]?.length).map(g => (
    <section className={styles.cv} key={g}>
      <h5>{sections[g].title}</h5>
      {g === 'skills'
        ? <p className={styles.skills}>{entries[g]!.map(r => <span key={r.id}>{r.values['보유 기술']} <small>{r.values['숙련도']}</small></span>)}</p>
        : entries[g]!.map(r => {
          const [title, meta, body] = LINE[g]?.(r.values) ?? [Object.values(r.values).join(' · ')]
          return <div key={r.id}>{title && <b>{title}</b>}{meta && <small>{meta}</small>}{body && <p>{body}</p>}</div>
        })}
    </section>
  ))
}

/* 추천 카드 (이력서형). 이력을 펼치면 오른쪽 위에 크게 보기 버튼 → 채팅창 전체로 (full)
   발표 시나리오(PEOPLE)와 챗봇 목업 API 결과가 같은 카드를 씀: 각자 Card 로 바꿔 넘김 */
export type Card = {
  id: string; name: string; rank: number | string; meta: string; score?: string
  fit?: [label: string, text: string]; chips: { t: string; l?: string; hit?: boolean; kind?: string; color?: string }[]
  jev?: { conf: number; route: string; title: string }
  basis: { title: string; rows: { kind: string; note: ReactNode; route?: string; text: ReactNode }[]; std?: [kind: string, id: string, name: string][] }
  career: CareerEntries
  profileId?: string   // local: 있으면 크게 보기(full)에서 경력 기술서 MD 전체 (서버). 카드 안 펼치기는 구조화 이력 그대로
  evidence?: EvidenceTarget[]   // 크게 보기 원문에서 하이라이트할 추천 근거 (조건별 근거 프로젝트·보유기술)
}
type Person = (typeof PEOPLE)[number]
const personCard = (p: Person): Card => ({
  id: p.id, name: p.name, rank: p.rank, meta: `${p.grade} · ${p.job} · ${p.skillset} Lv.${p.level} · 경력 ${p.years}년`, score: `적합도 ${p.score}`,
  fit: ['이 프로젝트', `${p.role} · ${PROJECT.period}`],
  chips: p.techs.filter(([t]) => holds(p).includes(t)).map(([t, l]) => ({ t, l, hit: t === 'Java' })),
  jev: { conf: p.conf, route: p.route, title: 'J10 프로젝트 판정의 확신도 (처리 경로를 가르는 값)' },
  // 추천 근거: 이 사람의 경력 기록이 J10·현대자동차로 묶인 판정 한 줄씩. 후보별 확률 분포는 정규화 검토 화면에서 봄
  basis: { title: '추천 근거 · 경력 기록 정규화', std: p.std,
    rows: p.judge.map(j => ({ kind: j.kind, note: `확신도 ${j.conf.toFixed(2)} · `, route: j.route, text: <>"{j.raw}" → <b>{j.std}</b></> })) },
  career: careerOf(p),
})
export function RecCard({ c, on, onSelect, onExpand, full }: { c: Card; on: boolean; onSelect: (id: string) => void; onExpand?: (c: Card) => void; full?: boolean }) {
  const [open, setOpen] = useState(!!full)
  return (
    // 카드 아무 곳이나 클릭 → 그래프 강조 (이력 펼치기 영역·크게 보기 버튼 제외). 키보드는 머리 버튼으로 (클릭이 카드로 올라옴)
    <article id={full ? undefined : `sc-${c.id}`} className={`${styles.rec} ${on ? styles.recOn : ''} ${full ? styles.recFull : ''}`}
      onClick={e => { if (!(e.target as HTMLElement).closest('details, [data-expand]')) onSelect(c.id) }}>
      {open && onExpand && (
        <button type="button" data-expand className={styles.expand} onClick={() => onExpand(c)} aria-label={`${c.name} 이력 크게 보기`} title="크게 보기">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
        </button>
      )}
      <button type="button" className={styles.recHead} aria-pressed={on}>
        <span className={styles.rank}>{c.rank}</span>
        <span className={styles.who}><b>{c.name}</b>{c.name !== c.id && <> <small>{c.id}</small></>}<br /><small>{c.meta}</small></span>
        {c.score && <strong>{c.score}</strong>}
      </button>
      {c.fit && <p className={styles.fit}><small>{c.fit[0]}</small> {c.fit[1]}</p>}
      {c.chips.length > 0 && <p className={styles.skills}>{c.chips.map(x => (
        // local: color 가 있으면 종류(고객사·기술 …)를 글자 대신 색으로. 종류는 툴팁·스크린리더로
        <span key={x.kind ? x.kind + x.t : x.t} className={x.hit && !x.color ? styles.hit : ''} title={x.kind}
          aria-label={x.kind ? `${x.kind} ${x.t}` : undefined}
          style={x.color ? { color: x.color, background: `${x.color}14`, boxShadow: `inset 0 0 0 1px ${x.color}33`, fontWeight: 600 } : undefined}>
          {x.t}{x.l && <> <small>{x.l}</small></>}</span>))}</p>}
      {c.jev && (
        <div className={styles.jev} title={c.jev.title}>
          <span>Jev 확신도</span>
          <i><i style={{ width: `${c.jev.conf * 100}%` }} /></i>
          <b>{c.jev.conf.toFixed(2)}</b><em>{c.jev.route}</em>
        </div>
      )}
      <details className={styles.more} open={open} onToggle={e => setOpen(e.currentTarget.open)}>
        <summary>이력 펼치기</summary>
        <section className={styles.cv}>
          <h5>{c.basis.title}</h5>
          {c.basis.rows.map(j => (
            <div className={styles.field} key={j.kind + String(j.note)}>
              <small>{j.kind}<em>{j.note}{j.route && <span className={j.route === '자동 반영' ? styles.auto : styles.recheck}>{j.route}</span>}</em></small>
              <p>{j.text}</p>
            </div>
          ))}
          {c.basis.std && <p className={styles.std}>{c.basis.std.map(([k, id, name]) => <span key={k + name}><small>{k}{id && ` ${id}`}</small>{name}</span>)}</p>}
        </section>
        {full && c.profileId ? <ProfileMarkdown id={c.profileId} evidence={c.evidence} fallback={<Resume entries={c.career} />} /> : <Resume entries={c.career} />}
      </details>
    </article>
  )
}

/* 발표 시나리오 답변 (데이터: scenarioData.ts, 근거 줄기는 그래프 iframe 이 그림)
   카드를 누르면 그래프에서 그 사람의 근거 줄기만 강조, 그래프에서 사람을 누르면 해당 카드가 선택됨 */
export function ScenarioAnswer({ sel, onSelect, onExpand }: { sel: string | null; onSelect: (id: string) => void; onExpand: (c: Card) => void }) {
  const recs = PEOPLE.filter(p => p.rank)
  return (
    <div className={styles.answer}>
      <section className={styles.block}>
        <h4>질의 해석 · Jev 정규화</h4>
        {QUERY.map(([k, raw, std, c]) => (  // 필드 이름을 위에, 내용을 아래에: 좁은 화면에서도 줄바꿈이 읽기 쉽게
          <div className={styles.field} key={k}>
            <small>{k}<em>{c}</em></small>
            <p>{raw} → <b>{std}</b></p>
          </div>
        ))}
      </section>
      <section className={styles.block}>
        <h4>그래프 탐색</h4>
        <p>{FUNNEL.join(' → ')}</p>
      </section>
      <section className={styles.block}>
        <h4>추천 결과 {recs.length}명 · 카드 선택 시 그래프 근거 경로 강조</h4>
        {recs.map(p => <RecCard key={p.id} c={personCard(p)} on={sel === p.id} onSelect={onSelect} onExpand={onExpand} />)}
      </section>
      <section className={`${styles.block} ${styles.excluded}`}>
        <h4>제외 후보</h4>
        {EXCLUDED.map(t => {
          const id = PEOPLE.find(p => !p.rank && t.startsWith(p.id))?.id
          return id
            ? <button type="button" key={t} id={`sc-${id}`} className={sel === id ? styles.recOn : ''} aria-pressed={sel === id} onClick={() => onSelect(id)}>{t}</button>
            : <p key={t}>{t}</p>
        })}
      </section>
      <p className={styles.rule}>{RULE}</p>
    </div>
  )
}
