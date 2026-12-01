import { useLayoutEffect, useRef, useState } from 'react'
import type { Section } from '../../config/careerFields'
import type { DiffRow, SubmissionDiff as Diff } from '../../domain/career'
import styles from './SubmissionDiff.module.css'

type Values = Record<string, string>
type Column = { label: string; width: number; value?: (values: Values) => string }
/** 표 줄(table) 또는 이름·값 쌍 줄(pairs)로 보여 주는 하위 항목 (Figma 08-1) */
type Part = { group: Section; title?: string; table?: Column[]; pairs?: Column[][] }

const today = new Date().toISOString().slice(0, 10)
const period = (values: Values, planned = false) => {
  const [start, end] = [values['시작일']?.trim(), values['종료일']?.trim()]
  if (!start && !end) return values['발령 기간'] ?? ''
  return `${start ?? ''} ~ ${end ?? ''}${planned && end && end > today ? ' (예정)' : ''}`
}
const col = (label: string, width: number, value?: Column['value']): Column => ({ label, width, value })

const areas: { title: string; count?: Section; parts: Part[] }[] = [
  { title: '프로필', parts: [
    { group: 'profile', title: '프로필 요약', pairs: [[col('전체 경력', 330), col('근속연수', 330)]] },
    { group: 'jobs', title: '직무 및 스킬셋', table: [col('직무', 190), col('직무등급', 70), col('스킬셋', 190), col('스킬셋 수준', 70), col('스킬셋 부여일', 110)] },
  ] },
  { title: '경력 및 이력', parts: [
    { group: 'assignments', title: '발령 이력', table: [col('팀 이름', 150), col('기간', 200, period), col('수행 업무 및 조직 맥락', 420)] },
  ] },
  { title: '프로젝트 수행이력', count: 'projects', parts: [
    { group: 'projects', pairs: [
      [col('프로젝트명', 330), col('고객사', 330)], [col('도메인', 330), col('수행 역할', 330)],
      [col('기간', 330, values => period(values, true)), col('사용 기술', 330, values => values['프로젝트 사용 기술'] ?? '')],
      [col('고객 커버 범위', 330), col('주요성과', 330, values => values['주요성과 및 수행 내용'] ?? '')],
    ] },
  ] },
  { title: '보유역량 및 기술', parts: [
    { group: 'competencies', title: '핵심역량', pairs: [[col('핵심역량', 700)]] },
    { group: 'skills', title: '보유기술', table: [col('보유 기술', 220), col('숙련도', 80)] },
    { group: 'expertise', title: '이전 제출의 전문성·보유 기술', table: [col('스킬셋', 190), col('보유 기술', 190), col('숙련도', 80), col('핵심 역량', 300)] },
  ] },
  { title: '자격 및 전문활동', parts: [
    { group: 'certificates', title: '자격증', table: [col('자격증명', 200), col('발급기관', 180), col('구분', 100), col('취득일', 120)] },
    { group: 'activities', title: '전문가 활동', table: [col('활동명', 220), col('구분 · 유형', 120), col('활동 기간', 140), col('활동 설명', 300)] },
    { group: 'awards', title: '포상', table: [col('포상명', 200), col('수여 주체', 160), col('수상일', 120), col('포상 사유', 300)] },
  ] },
]

const SIGN = { added: '+', deleted: '−', same: '' } as const
const cell = (column: Column, values: Values) => (column.value ? column.value(values) : values[column.label]) ?? ''
// 넓으면 Figma 열 너비, 좁으면 비율대로 줄어든다. 가로 스크롤이 생기지 않게 한다.
const columns = (table: Column[]) => ({ gridTemplateColumns: `26px ${table.map(column => `minmax(0, ${column.width}px)`).join(' ')} auto` })

function Row({ row, part }: { row: DiffRow; part: Part }) {
  const change = row.kind === 'same' ? undefined : row.kind
  const sign = <span className={styles.sign} aria-label={change && (change === 'added' ? '추가' : '삭제')}>{SIGN[row.kind]}</span>
  if (part.table) return (
    <div className={`${styles.row} ${styles[row.kind]}`} style={columns(part.table)} data-change={change}>
      {sign}
      {part.table.map(column => <span key={column.label} className={styles.cell}>{cell(column, row.values)}</span>)}
      {row.levelFrom && <span className={styles.level}>레벨 변경 <strong>{row.levelFrom} → {row.values['스킬셋 수준']}</strong></span>}
      {row.kind === 'deleted' && part.group === 'jobs' && <span className={styles.history}>이전 레벨은 이력으로 남아요</span>}
    </div>
  )
  return (
    <div className={`${styles.item} ${styles[row.kind]}`} data-change={change}>
      {part.pairs!.map((pair, index) => (
        <div key={index} className={styles.line}>
          {index === 0 ? sign : <span className={styles.sign} />}
          {pair.map(column => (
            <span key={column.label} className={styles.pair} style={{ flexBasis: 104 + column.width }}>
              <span className={styles.label}>{column.label}</span><span className={styles.value}>{cell(column, row.values)}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

function Empty({ title }: { title: string }) {
  return (
    <div className={`${styles.item} ${styles.same}`}>
      <div className={styles.line}><span className={styles.sign} /><span className={styles.pair} style={{ flexBasis: 434 }}>
        <span className={styles.label}>{title}</span><span className={styles.value}>입력 없음</span>
      </span></div>
    </div>
  )
}

/**
 * 팀원이 입력한 경력 전체를 입력 순서대로 보여 주고, 승인된 md와 달라진 줄을 git diff처럼 표시한다.
 * 스크롤바 옆에 변경 위치를 표시하고, 누르면 그 줄로 이동한다. 첫 제출은 강조·요약 없이 전체만 보여 준다(08-3).
 */
export function SubmissionDiff({ diff }: { diff: Diff }) {
  const scroll = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  const [marks, setMarks] = useState<{ top: number; kind: string; index: number }[]>([])
  const total = diff.added + diff.deleted
  const rowsOf = new Map(diff.groups.map(({ group, rows }) => [group, rows]))

  // 변경 줄의 위치를 스크롤 전체 높이에 대한 비율로 계산해 스크롤바 표시를 만든다.
  useLayoutEffect(() => {
    const box = scroll.current
    if (!box || diff.first) return
    const measure = () => setMarks([...box.querySelectorAll<HTMLElement>('[data-change]')].map((row, index) => ({
      top: row.offsetTop / Math.max(box.scrollHeight, 1), kind: row.dataset.change ?? '', index,
    })))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [diff])

  function move(step: number) {
    const rows = scroll.current?.querySelectorAll<HTMLElement>('[data-change]') ?? []
    if (!rows.length) return
    go((current + step + rows.length) % rows.length)
  }
  function go(index: number) {
    const rows = scroll.current?.querySelectorAll<HTMLElement>('[data-change]') ?? []
    if (!rows[index]) return
    setCurrent(index)
    rows[index].scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  return (
    <div className={`${styles.diff} ${diff.first ? styles.firstDiff : ''}`}>
      {!diff.first && <div className={styles.summary}>
        <strong>이번 제출</strong>
        <span className={`${styles.chip} ${styles.addedChip}`}>+ 추가 {diff.added}줄</span>
        <span className={`${styles.chip} ${styles.deletedChip}`}>− 삭제 {diff.deleted}줄</span>
        {diff.levelChanges > 0 && <span className={`${styles.chip} ${styles.levelChip}`}>레벨 변경 {diff.levelChanges}</span>}
        <span className="small muted">삭제·레벨 변경은 HR 전송 후 반영돼요</span>
        {total > 0 && (
          <span className={styles.nav}>
            <span className="small muted">변경 {current + 1} / {total}</span>
            <button type="button" className="btn" onClick={() => move(-1)}>↑ 이전</button>
            <button type="button" className="btn" onClick={() => move(1)}>↓ 다음</button>
          </span>
        )}
      </div>}
      <div className={styles.scrollArea}>
        <div ref={scroll} className={styles.scroll} tabIndex={0} aria-label="제출 내용">
          {areas.map(area => {
            const parts = area.parts.map(part => ({ part, rows: rowsOf.get(part.group) ?? [] }))
              .filter(({ part, rows }) => part.group !== 'expertise' || rows.length)
            const all = parts.flatMap(({ rows }) => rows)
            const added = all.filter(row => row.kind === 'added').length
            const deleted = all.filter(row => row.kind === 'deleted').length
            const level = all.some(row => row.levelFrom)
            const changed = added + deleted > 0
            const count = area.count && (rowsOf.get(area.count) ?? []).filter(row => row.kind !== 'deleted').length
            return (
              <section key={area.title} className={styles.section}>
                <h3 className={changed ? styles.changedTitle : undefined}>
                  {area.title}{count ? ` · ${count}건` : ''}
                  {!diff.first && <span className={styles.badges}>
                    {added > 0 && <span className={`${styles.chip} ${styles.addedChip}`}>+{added}</span>}
                    {deleted > 0 && <span className={`${styles.chip} ${styles.deletedChip}`}>−{deleted}</span>}
                    {level && <span className={`${styles.chip} ${styles.levelChip}`}>레벨 변경</span>}
                    {!changed && <span className={`${styles.chip} ${styles.sameChip}`}>변경 없음</span>}
                  </span>}
                </h3>
                {parts.map(({ part, rows }) => (
                  <div key={part.group}>
                    {part.title && <h4 className={styles.partTitle}>{part.title}</h4>}
                    {rows.length > 0 && part.table && <div className={`${styles.row} ${styles.head}`} style={columns(part.table)}>
                      <span />{part.table.map(column => <span key={column.label}>{column.label}</span>)}
                    </div>}
                    {rows.length ? rows.map(row => <Row key={`${row.kind}:${row.id}`} row={row} part={part} />) : <Empty title={part.title ?? area.title} />}
                  </div>
                ))}
              </section>
            )
          })}
        </div>
        {marks.length > 0 && <div className={styles.rail} aria-label="변경 위치">
          {marks.map(mark => (
            <button key={mark.index} type="button" className={`${styles.mark} ${styles[`${mark.kind}Mark`]}`} style={{ top: `${mark.top * 100}%` }}
              aria-label={`변경 ${mark.index + 1}로 이동`} onClick={() => go(mark.index)} />
          ))}
        </div>}
      </div>
    </div>
  )
}
