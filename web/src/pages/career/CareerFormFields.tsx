import { sections, type Field, type Section } from '../../config/careerFields'
import type { Category } from '../../config/standards'
import type { CareerDraft } from '../../domain/career'
import type { CareerFieldError } from '../../domain/careerValidation'
import { fieldInputId, formMessageId, withObject, type Entry } from './careerDraft'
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

// 화면 이름과 안내 문구는 Figma E-01 기준. 저장되는 md의 열 이름(필드 이름)은 바꾸지 않는다.
const labels: Record<string, string> = {
  프로젝트명: '프로젝트', '수행 역할': '수행역할', '프로젝트 사용 기술': '보유기술 (활용 기술)', '주요성과 및 수행 내용': '주요성과',
  '수행 업무 및 조직 맥락': '수행업무 및 조직 맥락', 자격증명: '자격명',
}
const groupLabels: Partial<Record<Section, Record<string, string>>> = { skills: { '보유 기술': '기술' } }
const hints: Partial<Record<Section, Record<string, string>>> = {
  jobs: { 직무: '직무명', 스킬셋: '스킬셋명', '스킬셋 수준': 'Lv.1~5' },
  assignments: { '팀 이름': '소속 팀명', 종료일: 'YYYY-MM-DD 또는 현재', '수행 업무 및 조직 맥락': '담당 업무 및 조직 내 역할' },
  // 프로젝트 종료일은 '진행 중' 대신 예정 종료일을 받는다(검증 규칙).
  projects: { 프로젝트명: '프로젝트명', 도메인: '산업·업무 도메인', 고객사: '고객사명', '수행 역할': '프로젝트 내 역할', 종료일: 'YYYY-MM-DD (예정일 가능)', '프로젝트 사용 기술': '활용 기술명 (쉼표로 구분)', '주요성과 및 수행 내용': '수행 내용 및 주요 성과' },
  competencies: { 핵심역량: '핵심 전문 분야 및 이를 뒷받침하는 경험·성과' },
  skills: { '보유 기술': '기술명', 숙련도: '상/중/하' },
  activities: { 활동명: '활동명 / 활동 기간 / 역할 및 주요 내용' },
  awards: { 포상명: '포상명 (YYYY-MM-DD / 수여기관 또는 수여자)', '포상 사유': '수상 사유 또는 주요 성과' },
}
const placeholder = (group: Section, name: string, label: string, readOnly: boolean) => hints[group]?.[name]
  ?? (name.includes('경력') || name === '근속연수' ? 'N년 N개월' : name.includes('일') ? 'YYYY-MM-DD' : readOnly ? '표준에서 자동' : label)
/** 행 삭제: 회색 '−', 마우스를 올리면 빨강. 지운 뒤에는 되돌리기 토스트를 띄운다. */
export const RemoveButton = ({ label, onClick }: { label: string; onClick: () => void }) =>
  <button type="button" className={styles.remove} aria-label={label} title="삭제" onClick={onClick}>−</button>
/** 표준에서 자동으로 채우는 칸 오른쪽의 '자동' 표시 */
export const AutoTag = () => <span className={styles.autoTag} aria-hidden="true">자동</span>

export function CareerFieldInput({ editor, group, row, definition, readOnly }: {
  editor: CareerEditor; group: Section; row: Entry; definition: Field; readOnly?: string
}) {
  const { catalog, invalid, update } = editor
  const { name, kind, category, choices } = definition
  const label = groupLabels[group]?.[name] ?? labels[name] ?? name
  // 직무등급은 표준 목록에서 고른다. 표준이 아직 없으면 직접 입력한다.
  const grades = category === 'grade' ? (catalog.grade ?? []).map(([, grade]) => grade) : []
  const options = choices ?? (grades.length ? grades : undefined)
  const optionHint = choices ? (hints[group]?.[name] ?? '선택') : grades.length ? `${grades[0]}~${grades.at(-1)}` : '선택'
  const id = fieldInputId(group, row.id, name)
  const isInvalid = invalid?.group === group && invalid.entryId === row.id && invalid.field === name
  const value = readOnly ?? row.values[name] ?? ''
  const common = { id, 'aria-label': label, value, 'aria-invalid': isInvalid, 'aria-describedby': isInvalid ? formMessageId : undefined }
  const change = (next: string) => update(group, row.id, name, next)
  return <label className={`${styles.field} ${kind === 'long' ? styles.full : ''}`}>
    <span>{label}</span>
    {kind === 'long' ? <textarea {...common} placeholder={hints[group]?.[name]} onChange={event => change(event.target.value)} />
      : options ? <select {...common} className={value ? undefined : styles.unselected} onChange={event => change(event.target.value)}><option value="">{optionHint}</option>{value && !options.includes(value) && <option value={value}>{value}</option>}{options.map(choice => <option key={choice}>{choice}</option>)}</select>
      : readOnly !== undefined ? <span className={styles.auto}><input {...common} readOnly title={readOnly} placeholder="표준에서 자동" /><AutoTag /></span>
      : <input {...common} list={category ? `${id}-options` : undefined}
        placeholder={placeholder(group, name, label, false)} onChange={event => change(event.target.value)} />}
    {isInvalid && invalid.required && <span className={styles.fieldError}>{withObject(name)} 입력해 주세요</span>}
    {category && !options && <datalist id={`${id}-options`}>{(catalog[category] ?? []).map(([standardId, standardName]) => <option key={standardId} value={standardName} />)}</datalist>}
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
          {!locked && <RemoveButton label={`${heading || sections[group].title} ${index + 1} 입력 삭제`} onClick={() => remove(group, row.id)} />}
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
      const name = row.values['프로젝트명'] || `프로젝트 ${index + 1}`
      // 접힌 카드는 기간을 함께 보여 준다(Figma E-02).
      const period = [row.values['시작일'], row.values['종료일']].filter(Boolean).join(' – ')
      return <div key={row.id} className={`${styles.project} ${isCollapsed ? styles.collapsed : ''}`}>
        <div className={styles.entryHead}><strong>{isCollapsed && period ? `${name} · ${period}` : name}</strong>
          <button type="button" aria-expanded={!isCollapsed} onClick={() => onToggle(row.id)}>{isCollapsed ? '펼치기 ↓' : '접기 ↑'}</button>
          {!locked && <RemoveButton label={`프로젝트 ${index + 1} 입력 삭제`} onClick={() => remove('projects', row.id)} />}</div>
        {!isCollapsed && <fieldset disabled={busy} className={`${styles.fields} ${styles.projectFields}`}>
          {projectFields(row).map(definition => <CareerFieldInput key={definition.name} editor={editor} group="projects" row={row} definition={definition} />)}
        </fieldset>}
      </div>
    })}
    {!locked && <button type="button" className={styles.add} onClick={() => add('projects')}>+ 프로젝트 추가</button>}
  </div>
}
