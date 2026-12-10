import { groups, sections, type CareerEntries, type Field, type Section } from '../../config/careerFields'
import type { DeletionTarget } from '../../domain/career'
import styles from './SubmissionContent.module.css'

function RowFields({ fields, values, compare }: { fields: readonly Field[]; values: Record<string, string>; compare?: Record<string, string> }) {
  return (
    <dl className={styles.fields}>
      {fields.map(({ name, kind }) => {
        const value = values[name]
        return value && (
          <div key={name} className={kind === 'long' ? styles.wide : undefined}>
            <dt>{name}</dt>
            <dd className={compare && compare[name] !== value ? styles.changed : undefined}>{value}</dd>
          </div>
        )
      })}
    </dl>
  )
}

export function SubmissionContent({ entries, compare }: { entries: CareerEntries; compare?: CareerEntries }) {
  return (
    <div className={styles.sections}>
      {groups.map(group => {
        const rows = entries[group]
        if (!rows?.length) return null
        return (
          <section key={group}>
            <h3 className="section-title">{sections[group].title}</h3>
            {/* 비교 대상에 같은 행이 있을 때만 바뀐 값을 강조한다. 다른 제출에서 온 등록 행은 변경으로 보지 않는다. */}
            {rows.map(row => <RowFields key={row.id} fields={sections[group].fields} values={row.values}
              compare={compare?.[group]?.find(other => other.id === row.id)?.values} />)}
          </section>
        )
      })}
    </div>
  )
}

/** 이전 형식으로 저장된 행도 내용을 확인할 수 있도록 설정에 없는 필드까지 보여준다. */
function deletedFields(group: Section, values: Record<string, string>): Field[] {
  const fields: readonly Field[] = sections[group].fields
  return [...fields, ...Object.keys(values).filter(name => !fields.some(field => field.name === name)).map(name => ({ name }))]
}

/** 승인 전에 무엇이 지워지는지 알 수 있도록 삭제 요청 행의 기존 내용을 보여준다. */
export function DeletionRequests({ deletions, applied = false }: { deletions: DeletionTarget[]; applied?: boolean }) {
  if (!deletions.length) return null
  return (
    <section className={styles.deletions} aria-labelledby="deletion-requests-title">
      <h3 id="deletion-requests-title" className="section-title">삭제 요청 · {deletions.length}줄</h3>
      <p className={styles.deletionHelp}>{applied ? '등록된 경력에서 아래 줄을 삭제했어요.' : '승인되면 등록된 경력에서 아래 줄이 삭제돼요.'}</p>
      {groups.map(group => {
        const rows = deletions.filter(row => row.group === group)
        if (!rows.length) return null
        return (
          <section key={group}>
            <h4>{sections[group].title}</h4>
            {rows.map(({ id, values }) => values && Object.values(values).some(value => value.trim())
              ? <RowFields key={id} fields={deletedFields(group, values)} values={values} />
              : <p key={id} className={styles.missing}>등록된 경력에서 원래 내용을 찾을 수 없어요.</p>)}
          </section>
        )
      })}
    </section>
  )
}
