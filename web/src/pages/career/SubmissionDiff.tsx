import { useRef, useState } from 'react'
import { sections, type Field } from '../../config/careerFields'
import type { DiffRow, SubmissionDiff as Diff } from '../../domain/career'
import styles from './SubmissionDiff.module.css'

const SIGN = { added: '+', deleted: '−', same: '' } as const

function DiffFields({ fields, row }: { fields: readonly Field[]; row: DiffRow }) {
  const names = [...fields.map(field => field.name), ...Object.keys(row.values).filter(name => !fields.some(field => field.name === name))]
  return (
    <dl className={styles.fields}>
      {names.map(name => row.values[name]?.trim() && (
        <div key={name} className={fields.find(field => field.name === name)?.kind === 'long' ? styles.wide : undefined}>
          <dt>{name}</dt>
          <dd>{row.values[name]}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * 팀원이 입력한 경력 전체를 입력 순서대로 보여 주고, 등록된 경력과 달라진 줄을 git diff처럼 표시한다.
 * 첫 제출은 비교 대상이 없어 강조 없이 보여 준다.
 */
export function SubmissionDiff({ diff }: { diff: Diff }) {
  const scroll = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  const total = diff.added + diff.deleted

  function move(step: number) {
    const rows = scroll.current?.querySelectorAll<HTMLElement>('[data-change]') ?? []
    if (!rows.length) return
    const next = (current + step + rows.length) % rows.length
    setCurrent(next)
    rows[next].scrollIntoView({ block: 'center', behavior: 'smooth' })
  }

  return (
    <div className={styles.diff}>
      <div className={styles.summary}>
        <strong>이번 제출</strong>
        {diff.first ? <>
          <span className={`${styles.chip} ${styles.first}`}>첫 제출</span>
          <span className="small muted">등록된 경력이 없어 비교 표시는 없어요</span>
        </> : <>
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
        </>}
      </div>
      <div ref={scroll} className={styles.scroll} tabIndex={0} aria-label="제출 내용">
        {diff.groups.map(({ group, rows }) => {
          const added = rows.filter(row => row.kind === 'added').length
          const deleted = rows.filter(row => row.kind === 'deleted').length
          const level = rows.some(row => row.levelFrom)
          const changed = added + deleted > 0
          return (
            <section key={group} className={styles.section}>
              <h3 className={changed ? styles.changedTitle : undefined}>
                {sections[group].title}
                <span className={styles.badges}>
                  {added > 0 && <span className={`${styles.chip} ${styles.addedChip}`}>+{added}</span>}
                  {deleted > 0 && <span className={`${styles.chip} ${styles.deletedChip}`}>−{deleted}</span>}
                  {level && <span className={`${styles.chip} ${styles.levelChip}`}>레벨 변경</span>}
                  {!diff.first && !changed && <span className={styles.chip}>변경 없음</span>}
                </span>
              </h3>
              {rows.map(row => (
                <div key={`${row.kind}:${row.id}`} className={`${styles.row} ${styles[row.kind]}`}
                  data-change={row.kind === 'same' ? undefined : row.kind}>
                  <span className={styles.sign} aria-label={row.kind === 'same' ? undefined : row.kind === 'added' ? '추가' : '삭제'}>{SIGN[row.kind]}</span>
                  <div>
                    {row.levelFrom && <p className={styles.level}>레벨 변경 <strong>{row.levelFrom} → {row.values['스킬셋 수준']}</strong></p>}
                    {row.kind === 'deleted' && group === 'jobs' && <p className={styles.history}>이전 레벨은 이력으로 남아요</p>}
                    <DiffFields fields={sections[group].fields} row={row} />
                  </div>
                </div>
              ))}
            </section>
          )
        })}
      </div>
    </div>
  )
}
