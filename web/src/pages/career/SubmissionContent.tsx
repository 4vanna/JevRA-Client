import { groups, sections, type CareerEntries } from '../../config/careerFields'
import styles from './SubmissionContent.module.css'

export function SubmissionContent({ entries, compare }: { entries: CareerEntries; compare?: CareerEntries }) {
  return (
    <div className={styles.sections}>
      {groups.map(group => {
        const rows = entries[group]
        if (!rows?.length) return null
        return (
          <section key={group}>
            <h3 className="section-title">{sections[group].title}</h3>
            {rows.map(row => (
              <dl className={styles.fields} key={row.id}>
                {sections[group].fields.map(({ name }, index) => {
                  const field = sections[group].fields[index]
                  const value = row.values[name]
                  const different = compare && compare[group]?.find(other => other.id === row.id)?.values[name] !== value
                  return value && (
                    <div key={name} className={('kind' in field && field.kind === 'long') ? styles.wide : undefined}>
                      <dt>{name}</dt>
                      <dd className={different ? styles.changed : undefined}>{value}</dd>
                    </div>
                  )
                })}
              </dl>
            ))}
          </section>
        )
      })}
    </div>
  )
}
