import { sections, type Field, type Section } from '../../config/careerFields'
import type { Category } from '../../config/standards'
import type { CareerDraft } from '../../domain/career'
import type { CareerFieldError } from '../../domain/careerValidation'
import { fieldInputId, formMessageId, type Entry } from './careerDraft'
import styles from './CareerDirectForm.module.css'

export type Catalog = Partial<Record<Category, string[][]>>
/** 입력 필드가 초안을 읽고 고칠 때 쓰는 값과 동작. */
export type CareerEditor = {
  draft: CareerDraft
  catalog: Catalog
  invalid: CareerFieldError | null
  busy: boolean
  /** 승인 대기 중에는 행 추가·삭제 버튼을 숨긴다(E-08). */
  locked: boolean
  update: (group: Section, id: string, field: string, value: string) => void
  add: (group: Section) => void
  remove: (group: Section, id: string) => void
}

/** 받침에 맞춰 '을/를'을 붙인다. */
const withObject = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return `${word}${code >= 0 && code <= 11171 && code % 28 ? '을' : '를'}`
}
const labels: Record<string, string> = { 프로젝트명: '프로젝트', '프로젝트 사용 기술': '보유기술 (활용 기술)', '주요성과 및 수행 내용': '주요성과' }
const placeholder = (group: Section, name: string, label: string, readOnly: boolean) => name.includes('경력') || name === '근속연수' ? 'N년 N개월'
  : group === 'projects' && name === '종료일' ? 'YYYY-MM-DD (예정일 가능)'
  : name.includes('일') ? 'YYYY-MM-DD' : readOnly ? '표준에서 자동' : label

export function CareerFieldInput({ editor, group, row, definition, readOnly }: {
  editor: CareerEditor; group: Section; row: Entry; definition: Field; readOnly?: string
}) {
  const { catalog, invalid, update } = editor
  const { name, kind, category, choices } = definition
  const label = labels[name] ?? name
  const id = fieldInputId(group, row.id, name)
  const isInvalid = invalid?.group === group && invalid.entryId === row.id && invalid.field === name
  const value = readOnly ?? row.values[name] ?? ''
  const common = { id, 'aria-label': label, value, 'aria-invalid': isInvalid, 'aria-describedby': isInvalid ? formMessageId : undefined }
  const change = (next: string) => update(group, row.id, name, next)
  return <label className={`${styles.field} ${kind === 'long' ? styles.full : ''}`}>
    <span>{label}</span>
    {kind === 'long' ? <textarea {...common} onChange={event => change(event.target.value)} />
      : choices ? <select {...common} onChange={event => change(event.target.value)}><option value="">선택</option>{value && !choices.includes(value) && <option value={value}>{value}</option>}{choices.map(choice => <option key={choice}>{choice}</option>)}</select>
      : <input {...common} readOnly={readOnly !== undefined} title={readOnly} list={category ? `${id}-options` : undefined}
        placeholder={placeholder(group, name, label, readOnly !== undefined)} onChange={event => change(event.target.value)} />}
    {isInvalid && invalid.required && <span className={styles.fieldError}>{withObject(name)} 입력해 주세요</span>}
    {category && <datalist id={`${id}-options`}>{(catalog[category] ?? []).map(([standardId, standardName]) => <option key={standardId} value={standardName} />)}</datalist>}
  </label>
}

/** 값이 없으면 숨기는 필드는 이미 값이 있을 때만 보여준다. */
function visibleFields(group: Section, row: Entry, omit: readonly string[] = []) {
  const fields: readonly Field[] = sections[group].fields
  return fields.filter(definition => !omit.includes(definition.name) || !!row.values[definition.name])
}

export function RepeatGroup({ editor, group, heading, addLabel, columns, omit, compact = false }: {
  editor: CareerEditor; group: Exclude<Section, 'projects'>; heading?: string; addLabel: string; columns?: string; omit?: readonly string[]; compact?: boolean
}) {
  const { draft, busy, locked, add, remove } = editor
  return <div className={styles.group}>
    {heading && <h3>{heading}</h3>}
    {(draft.entries[group] ?? []).map((row, index) => {
      return <div key={row.id} className={styles.entry}>
        <fieldset disabled={busy} className={`${styles.fields} ${compact ? styles.compact : ''}`} style={columns ? { gridTemplateColumns: columns } : undefined}>
          {visibleFields(group, row, omit).map(definition => <CareerFieldInput key={definition.name} editor={editor} group={group} row={row} definition={definition} />)}
          {!locked && <button type="button" className={styles.remove} onClick={() => remove(group, row.id)} aria-label={`${heading || sections[group].title} ${index + 1} 입력 삭제`}>삭제</button>}
        </fieldset>
      </div>
    })}
    {!locked && <button type="button" className={styles.add} onClick={() => add(group)}>+ {addLabel}</button>}
  </div>
}

const projectOrder = ['프로젝트명', '도메인', '고객사', '수행 역할', '시작일', '종료일', '프로젝트 사용 기술', '고객 커버 범위', '주요성과 및 수행 내용']
const projectFields = (row: Entry) => visibleFields('projects', row, ['고객 커버 범위'])
  .sort((a, b) => projectOrder.indexOf(a.name) - projectOrder.indexOf(b.name))

export function ProjectGroup({ editor, collapsed, onToggle }: { editor: CareerEditor; collapsed: string[]; onToggle: (id: string) => void }) {
  const { draft, busy, locked, add, remove } = editor
  return <div className={styles.group}>
    {(draft.entries.projects ?? []).map((row, index) => {
      const isCollapsed = collapsed.includes(row.id)
      return <div key={row.id} className={styles.project}>
        <div className={styles.entryHead}><strong>{row.values['프로젝트명'] || `프로젝트 ${index + 1}`}</strong>
          <button type="button" aria-expanded={!isCollapsed} onClick={() => onToggle(row.id)}>{isCollapsed ? '펼치기 ↓' : '접기 ↑'}</button>
          {!locked && <button type="button" onClick={() => remove('projects', row.id)} aria-label={`프로젝트 ${index + 1} 입력 삭제`}>삭제</button>}</div>
        {!isCollapsed && <fieldset disabled={busy} className={`${styles.fields} ${styles.projectFields}`}>
          {projectFields(row).map(definition => <CareerFieldInput key={definition.name} editor={editor} group="projects" row={row} definition={definition} />)}
        </fieldset>}
      </div>
    })}
    {!locked && <button type="button" className={styles.add} onClick={() => add('projects')}>+ 프로젝트 추가</button>}
  </div>
}
