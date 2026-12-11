import { groups, sections, type CareerEntries, type Field } from '../../config/careerFields'
import styles from './SubmissionContent.module.css'

function RowFields({ fields, values }: { fields: readonly Field[]; values: Record<string, string> }) {
  return (
    <dl className={styles.fields}>
      {fields.map(({ name, kind }) => {
        const value = values[name]
        return value && (
          <div key={name} className={kind === 'long' ? styles.wide : undefined}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        )
      })}
    </dl>
  )
}

export function SubmissionContent({ entries }: { entries: CareerEntries }) {
  return (
    <div className={styles.sections}>
      {groups.map(group => {
        const rows = entries[group]
        if (!rows?.length) return null
        return (
          <section key={group}>
            <h3 className="section-title">{sections[group].title}</h3>
            {rows.map(row => <RowFields key={row.id} fields={sections[group].fields} values={row.values} />)}
          </section>
        )
      })}
    </div>
  )
}
