import { sections, type CareerEntries, type Section } from '../../config/careerFields'
import styles from './RegisteredCareer.module.css'

type Props = {
  entries: CareerEntries
  deletedRows: { group: Section; id: string }[]
  onToggle: (group: Section, id: string) => void
  disabled?: boolean
}

const registeredSections = [
  { title: '보유역량 및 기술 · 스킬셋', groups: ['jobs', 'expertise'] },
  { title: '프로젝트 수행이력', groups: ['projects'] },
  { title: '경력 및 이력', groups: ['assignments'] },
  { title: '보유기술', groups: ['skills'] },
  { title: '핵심역량', groups: ['competencies'] },
  { title: '자격 및 전문활동', groups: ['certificates', 'activities', 'awards'] },
]

function isSection(group: string): group is Section {
  return Object.hasOwn(sections, group)
}

export function RegisteredCareer({ entries, deletedRows, onToggle, disabled = false }: Props) {
  const hasRows = registeredSections.some(section => section.groups.some(group =>
    isSection(group) && Boolean(entries[group]?.length),
  ))

  return (
    <section className={styles.registered} aria-labelledby="registered-career-title">
      <header className={styles.header}>
        <h2 id="registered-career-title">등록된 경력</h2>
        <p>승인 완료된 내용이에요. 칸 단위로는 고칠 수 없어요. 잘못된 줄은 [삭제]하고 아래 입력창에서 새로 추가하세요. 삭제도 팀장 승인 후 반영돼요.</p>
      </header>
      <div className={styles.body}>
      {!hasRows ? (
        <p className={styles.empty}>아직 등록된 경력이 없어요. 첫 제출이 승인되면 여기에 줄 단위로 표시돼요.</p>
      ) : registeredSections.map(section => {
        const groups = section.groups.filter(isSection).filter(group => entries[group]?.length)
        if (!groups.length) return null

        return (
          <section key={section.title} className={styles.section}>
            <h3>{section.title}</h3>
            {groups.map(group => {
              const rows = entries[group] ?? []
              const configuredFields = sections[group].fields.map(field => field.name)
              const fieldNames = [...new Set([...configuredFields, ...rows.flatMap(row => Object.keys(row.values))])]
                .filter(name => rows.some(row => row.values[name]?.trim()))

              return (
                <div className={styles.tableWrap} key={group}>
                  <table className={styles.table}>
                    <caption className={styles.caption}>{sections[group].title}</caption>
                    <thead>
                      <tr>
                        {fieldNames.map(name => <th scope="col" key={name}>{name}</th>)}
                        <th scope="col" className={styles.actionColumn}>관리</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, index) => {
                        const removed = deletedRows.some(item => item.group === group && item.id === row.id)
                        const label = fieldNames.map(name => row.values[name]?.trim()).find(Boolean) ?? `${index + 1}번째 줄`

                        return (
                          <tr key={row.id} className={removed ? styles.removed : undefined}>
                            {fieldNames.map(name => <td key={name}><span className={styles.value}>{row.values[name]?.trim() || '–'}</span></td>)}
                            <td className={styles.actionColumn}>
                              <div className={styles.actions}>
                                {removed && <span className={styles.pending}>삭제 예정</span>}
                                <button type="button" disabled={disabled}
                                  aria-label={`${sections[group].title} ${label} ${removed ? '삭제 취소' : '삭제'}`}
                                  aria-pressed={removed}
                                  onClick={() => onToggle(group, row.id)}>
                                  {removed ? '삭제 취소' : '삭제'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            })}
          </section>
        )
      })}
      </div>
    </section>
  )
}
