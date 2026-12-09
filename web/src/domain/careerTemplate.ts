import { groups, sections, type CareerEntries, type Section } from '../config/careerFields'
import { trimDateFields } from './careerValidation'

export const templateGroups: Section[] = groups.filter(group => group !== 'expertise')
const marker = '<!-- JevRA career template v1 -->'
const encode = (value: string) => value.replace(/&/g, '&amp;').replace(/\|/g, '&#124;').replace(/\r?\n/g, '<br>')
const decode = (value: string) => value.replace(/<br\s*\/?>/gi, '\n').replace(/&#124;/g, '|').replace(/&amp;/g, '&')

// Callers first check that the row has both outer pipes.
export const careerTemplateCells = (line: string) => line.slice(1, -1).split('|').map(cell => decode(cell.trim()))
export const isCareerTemplateDivider = (cells: string[]) => cells.every(cell => /^:?-{3,}:?$/.test(cell))

export function careerTemplate(entries: CareerEntries = {}): string {
  return [marker, '# JevRA 경력 템플릿', '표의 열 이름과 섹션을 유지해 주세요. 행은 추가할 수 있습니다.',
    ...templateGroups.flatMap(group => {
      const fields = sections[group].fields.map(field => field.name)
      const rows = entries[group]?.length ? entries[group]! : [{ id: '', values: {} as Record<string, string> }]
      return ['', `## ${sections[group].title} [${group}]`,
        `| ${fields.join(' | ')} |`, `| ${fields.map(() => '---').join(' | ')} |`,
        ...rows.map(row => `| ${fields.map(field => encode(row.values[field] ?? '')).join(' | ')} |`)]
    }), ''].join('\n')
}

export function parseCareerTemplate(source: string): CareerEntries {
  if (!source.includes(marker)) throw new Error('내려받은 JevRA 경력 템플릿을 사용해 주세요.')
  const entries: CareerEntries = {}
  let active: Section | null = null
  let phase: 'header' | 'divider' | 'rows' = 'header'
  const seen = new Set<Section>()
  for (const raw of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim()
    if (line.startsWith('## ')) {
      if (active && phase !== 'rows') throw new Error(`${sections[active].title} 표가 누락되었거나 완성되지 않았습니다.`)
      const match = /^## (.+) \[([^\]]+)\]$/.exec(line)
      const group = match?.[2] as Section
      if (!match || !templateGroups.includes(group) || match[1] !== sections[group].title || seen.has(group)) {
        throw new Error('경력 템플릿의 섹션 형식이 올바르지 않습니다.')
      }
      active = group
      seen.add(group)
      phase = 'header'
      entries[group] = []
      continue
    }
    if (!active || !line) continue
    if (!line.startsWith('|') || !line.endsWith('|')) throw new Error(`${sections[active].title} 표 형식을 확인해 주세요.`)
    const cells = careerTemplateCells(line)
    const fields = sections[active].fields.map(field => field.name)
    if (cells.length !== fields.length) throw new Error(`${sections[active].title} 표의 열 개수가 다릅니다.`)
    if (phase === 'header') {
      if (cells.some((cell, index) => cell !== fields[index])) throw new Error(`${sections[active].title} 표의 열 이름이 다릅니다.`)
      phase = 'divider'
    } else if (phase === 'divider') {
      if (!isCareerTemplateDivider(cells)) throw new Error('표 구분선을 확인해 주세요.')
      phase = 'rows'
    } else if (cells.some(Boolean)) {
      entries[active]!.push({ id: crypto.randomUUID(), values: Object.fromEntries(fields.map((field, index) => [field, cells[index]])) })
    }
  }
  const missing = templateGroups.find(group => !seen.has(group))
  if (missing) throw new Error(`‘## ${sections[missing].title}’ 표를 찾을 수 없어요.`)
  if (phase !== 'rows') throw new Error('경력 템플릿의 섹션 또는 표가 누락되었습니다.')
  if ((entries.profile?.length ?? 0) > 1) throw new Error('프로필 요약은 한 행만 입력해 주세요.')
  return entries
}

/** 내용이 있는 행만 남긴다. 입력창의 빈 행은 md에 넣지 않는다. */
export const populatedEntries = (entries: CareerEntries): CareerEntries => Object.fromEntries(Object.entries(entries).flatMap(([group, rows]) => {
  const filled = rows?.filter(row => Object.values(row.values).some(value => value.trim()))
  return filled?.length ? [[group, filled]] : []
}))

/** 입력 내용을 제출할 md 전체로 만든다. 같은 내용이면 같은 md가 나와 승인된 md와 비교할 수 있다. */
export const submissionMarkdown = (entries: CareerEntries) => careerTemplate(trimDateFields(populatedEntries(entries)))
