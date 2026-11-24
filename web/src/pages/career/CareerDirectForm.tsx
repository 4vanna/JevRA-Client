import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { FieldError, RetryState, Toast } from '../../components/Feedback'
import { getStandards } from '../../services/standards'
import { useServiceQuery } from '../../hooks/useServiceQuery'
import { groups, sections, type CareerEntries, type Field, type Section } from '../../config/careerFields'
import { getCareer, submitDirectCareer } from '../../services/career'
import type { CareerRecord } from '../../domain/career'
import styles from './CareerDirectForm.module.css'

const emptyProject = { id: 'first-project', values: {} }

function CareerField({ field, id, value, update }: {
  field: Field; id: string; value: string; update: (value: string) => void
}) {
  const query = useServiceQuery(useCallback(() => field.category ? getStandards(field.category) : Promise.resolve([]), [field.category]))
  const options = field.category ? query.data?.map(row => row[1]) : field.choices
  return (
    <label className={field.kind === 'long' ? styles.full : undefined}>
      {field.name}
      {field.kind === 'long' ? (
        <textarea className="input" value={value} onChange={event => update(event.target.value)} />
      ) : (
        <input className="input" type={field.kind ?? 'text'} value={value}
          list={options?.length ? id : undefined} onChange={event => update(event.target.value)} />
      )}
      {options?.length ? <datalist id={id}>{[...new Set(options)].map(name => <option key={name} value={name} />)}</datalist> : null}
    </label>
  )
}

export function CareerDirectForm({ userId, revisionId }: { userId: string; revisionId?: string }) {
  const query = useServiceQuery(useCallback(() => getCareer(userId), [userId]))
  if (query.loading) return <p role="status">불러오는 중…</p>
  if (!query.data) return <RetryState title="경력 내용을 불러오지 못했습니다." onRetry={query.refresh} />
  return <DirectForm key={`${userId}-${revisionId}`} userId={userId} revisionId={revisionId} record={query.data} />
}

function DirectForm({ userId, revisionId, record }: { userId: string; revisionId?: string; record: CareerRecord }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [entries, setEntries] = useState<CareerEntries>(() => {
    const revision = record.submissions.find(item => item.id === revisionId)
    const saved = revision?.kind === 'direct' ? revision.entries : record.entries
    return {
      projects: [emptyProject],
      ...saved,
      expertise: saved.expertise?.length ? saved.expertise : [{ id: 'expertise', values: {} }],
    }
  })
  const [collapsed, setCollapsed] = useState<string[]>([])
  const [issue, setIssue] = useState<{ message: string; group?: Section; id?: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [activeGroup, setActiveGroup] = useState<Section>('projects')
  const formRef = useRef<HTMLFormElement>(null)
  const jumpPosition = useRef<number | null>(null)

  useEffect(() => {
    const form = formRef.current
    const panel = form?.closest('main')
    if (!form || !panel) return

    function updateActive() {
      if (!form?.getClientRects().length || !panel) return
      if (jumpPosition.current === panel.scrollTop) return
      jumpPosition.current = null

      const viewport = panel.getBoundingClientRect()
      const focused = document.activeElement
      if (focused?.matches('input, textarea, select') && form.contains(focused)) {
        const bounds = focused.getBoundingClientRect()
        const section = focused.closest('section')
        const group = groups.find(item => section?.id === `career-${item}`)
        if (group && bounds.bottom > viewport.top && bounds.top < viewport.bottom) {
          setActiveGroup(group)
          return
        }
      }

      const guide = viewport.top + 72
      const current = groups.findLast(group =>
        (form.querySelector(`#career-${group}`)?.getBoundingClientRect().top ?? Infinity) <= guide,
      )
      const atBottom = panel.scrollTop > 0 && panel.scrollHeight - panel.clientHeight - panel.scrollTop <= 2
      setActiveGroup(atBottom ? 'awards' : current ?? 'projects')
    }

    panel.addEventListener('scroll', updateActive, { passive: true })
    return () => panel.removeEventListener('scroll', updateActive)
  }, [])

  function goToGroup(group: Section) {
    const form = formRef.current
    const panel = form?.closest('main')
    form?.querySelector(`#career-${group}`)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    jumpPosition.current = panel?.scrollTop ?? null
    setActiveGroup(group)
  }

  function update(group: Section, id: string, name: string, value: string) {
    setEntries(current => ({
      ...current, [group]: current[group]?.map(entry => entry.id === id
        ? { ...entry, values: { ...entry.values, [name]: value } } : entry),
    }))
    setIssue(null)
  }

  function add(group: Section) {
    setEntries(current => ({ ...current, [group]: [...(current[group] ?? []), { id: crypto.randomUUID(), values: {} }] }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data: CareerEntries = {}
    let hasValues = false
    for (const group of groups) {
      data[group] = []
      for (const entry of entries[group] ?? []) {
        const values = Object.fromEntries(Object.entries(entry.values).map(([name, value]) => [name, value.trim()]))
        if (!Object.values(values).some(Boolean)) continue

        const heading = sections[group].fields[0].name
        const missingName = group !== 'expertise' && !values[heading]
        const invalidPeriod = group === 'projects' && values['시작일'] && values['종료일'] && values['종료일'] < values['시작일']
        if (missingName || invalidPeriod) {
          setIssue({ group, id: entry.id, message: missingName ? `${heading}을(를) 입력해 주세요.` : '종료일은 시작일 이후여야 합니다.' })
          setCollapsed(current => current.filter(id => id !== entry.id))
          goToGroup(group)
          return
        }
        hasValues = true
        data[group].push({ ...entry, values })
      }
    }
    // Allow clearing a previously submitted record by removing all its entries.
    if (saving) return
    setSaving(true)
    try {
      if (!hasValues && (revisionId || !Object.values((await getCareer(userId)).entries).some(rows => rows.length))) {
        setIssue({ message: '제출할 경력 항목을 하나 이상 입력해 주세요.' })
        return
      }
      if (params.get('scenario') === 'submit-error') {
        const next = new URLSearchParams(params)
        next.delete('scenario')
        setParams(next, { replace: true })
        throw new Error('Demo submission failure')
      }
      await submitDirectCareer(userId, data, revisionId)
      if (revisionId) {
        navigate('/me', { replace: true, state: { revised: true } })
        return
      }
      setIssue(null)
      setSaved(true)
    } catch {
      setSaveError(true)
    } finally { setSaving(false) }
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={submit}>
      <nav className={styles.contents} aria-label="경력 입력 항목">
        <strong>입력 항목</strong>
        {groups.map(group => (
          <button type="button" key={group} aria-current={activeGroup === group ? 'location' : undefined} onClick={() => goToGroup(group)}>
            {sections[group].title}
          </button>
        ))}
      </nav>
      <div className={styles.sections}>
        {groups.map(group => {
          const { title, detail, item, fields } = sections[group]
          const rows = entries[group] ?? []
          return (
            <section key={group} id={`career-${group}`} className={styles.section} onFocus={() => setActiveGroup(group)}>
              <h2 className="section-title">{title}</h2>
              <p className="page-sub">{detail}</p>
              {rows.map((entry, index) => (
                <div key={entry.id} className={styles.entry}>
                  {group !== 'expertise' && (
                    <header className={styles.entryHead}>
                      <strong>{entry.values[fields[0].name]?.trim() || `${item} ${index + 1}`}</strong>
                      <button type="button" className="btn" aria-expanded={!collapsed.includes(entry.id)}
                        aria-controls={`fields-${entry.id}`}
                        onClick={() => setCollapsed(current => current.includes(entry.id)
                          ? current.filter(id => id !== entry.id) : [...current, entry.id])}>
                        {collapsed.includes(entry.id) ? '펼치기' : '접기'}
                      </button>
                      <button type="button" className="btn" aria-label={`${item} ${index + 1} 삭제`}
                        onClick={() => {
                          setEntries(current => ({ ...current, [group]: current[group]?.filter(row => row.id !== entry.id) }))
                          setIssue(null)
                        }}>삭제</button>
                    </header>
                  )}
                  <div id={`fields-${entry.id}`} hidden={collapsed.includes(entry.id)}>
                    <div className={styles.fields}>
                      {fields.map((field, fieldIndex) => (
                        <CareerField key={field.name} field={field} id={`options-${entry.id}-${fieldIndex}`}
                          value={entry.values[field.name] ?? ''}
                          update={value => update(group, entry.id, field.name, value)} />
                      ))}
                    </div>
                    {issue?.id === entry.id && <FieldError>{issue.message}</FieldError>}
                  </div>
                </div>
              ))}
              {group !== 'expertise' && <button type="button" className={`btn ${styles.add}`} onClick={() => add(group)}>+ {item} 추가</button>}
            </section>
          )
        })}
      </div>
      <footer className={styles.submit}>
        {!issue?.group && <FieldError>{issue?.message}</FieldError>}
        <button type="submit" className="btn btn-primary" disabled={saving}>제출</button>
      </footer>
      {saveError && <Toast title="경력 내용을 저장하지 못했습니다." detail="입력한 내용은 유지됩니다." onClose={() => setSaveError(false)} />}
      {saved && <Toast title="경력 입력 내용을 이 기기에 저장했습니다." ok onClose={() => setSaved(false)} />}
    </form>
  )
}
