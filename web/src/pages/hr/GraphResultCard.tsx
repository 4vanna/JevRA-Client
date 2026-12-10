import { Icon } from '../../components/Icon'
import { useState, type ReactNode } from 'react'
import { sections, type CareerEntries, type Section } from '../../config/careerFields'
import { templateGroups } from '../../domain/careerTemplate'
import styles from './GraphPage.module.css'
import { ProfileMarkdown } from '../../components/ProfileMarkdown'
import type { EvidenceTarget } from '../../domain/evidence'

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

/* 추천 카드 (이력서형). 이력을 펼치면 오른쪽 위에 크게 보기 버튼이 표시된다. */
export type Card = {
  id: string; name: string; rank: number | string; meta: string; score?: string
  fit?: [label: string, text: string]; chips: { t: string; l?: string; hit?: boolean; kind?: string; color?: string }[]
  jev?: { conf: number; route: string; title: string }
  basis: { title: string; rows: { kind: string; note: ReactNode; route?: string; text: ReactNode }[]; std?: [kind: string, id: string, name: string][] }
  career: CareerEntries
  profileId?: string   // local: 있으면 크게 보기(full)에서 경력 기술서 MD 전체 (서버). 카드 안 펼치기는 구조화 이력 그대로
  evidence?: EvidenceTarget[]   // 크게 보기 원문에서 하이라이트할 추천 근거 (조건별 근거 프로젝트·보유기술)
}
export function RecCard({ c, on, onSelect, onExpand, full }: { c: Card; on: boolean; onSelect: (id: string) => void; onExpand?: (c: Card) => void; full?: boolean }) {
  const [open, setOpen] = useState(!!full)
  return (
    // 카드 아무 곳이나 클릭 → 그래프 강조 (이력 펼치기 영역·크게 보기 버튼 제외). 키보드는 머리 버튼으로 (클릭이 카드로 올라옴)
    <article id={full ? undefined : `sc-${c.id}`} className={`${styles.rec} ${on ? styles.recOn : ''} ${full ? styles.recFull : ''}`}
      onClick={e => { if (!(e.target as HTMLElement).closest('details, [data-expand]')) onSelect(c.id) }}>
      {open && onExpand && (
        <button type="button" data-expand className={styles.expand} onClick={() => onExpand(c)} aria-label={`${c.name} 이력 크게 보기`} title="크게 보기">
          <Icon name="expand" size={15} />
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
          style={x.color ? { color: `color-mix(in srgb, ${x.color} var(--graph-tag-color-weight), var(--ink))`, background: `${x.color}14`, boxShadow: `inset 0 0 0 1px ${x.color}33`, fontWeight: 600 } : undefined}>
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
