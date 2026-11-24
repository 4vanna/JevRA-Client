import { groups, sections, type CareerEntries, type Section } from '../config/careerFields'

export const templateGroups: Section[] = groups.filter(group => group !== 'expertise')
const marker = '<!-- JevRA career template v1 -->'
const encode = (value: string) => value.replace(/&/g, '&amp;').replace(/\|/g, '&#124;').replace(/\r?\n/g, '<br>')
const decode = (value: string) => value.replace(/<br\s*\/?>/gi, '\n').replace(/&#124;/g, '|').replace(/&amp;/g, '&')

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
    const cells = line.slice(1, -1).split('|').map(value => decode(value.trim()))
    const fields = sections[active].fields.map(field => field.name)
    if (cells.length !== fields.length) throw new Error(`${sections[active].title} 표의 열 개수가 다릅니다.`)
    if (phase === 'header') {
      if (cells.some((cell, index) => cell !== fields[index])) throw new Error(`${sections[active].title} 표의 열 이름이 다릅니다.`)
      phase = 'divider'
    } else if (phase === 'divider') {
      if (!cells.every(cell => /^:?-{3,}:?$/.test(cell))) throw new Error('표 구분선을 확인해 주세요.')
      phase = 'rows'
    } else if (cells.some(Boolean)) {
      entries[active]!.push({ id: crypto.randomUUID(), values: Object.fromEntries(fields.map((field, index) => [field, cells[index]])) })
    }
  }
  if (seen.size !== templateGroups.length || phase !== 'rows') throw new Error('경력 템플릿의 섹션 또는 표가 누락되었습니다.')
  if ((entries.profile?.length ?? 0) > 1) throw new Error('프로필 요약은 한 행만 입력해 주세요.')
  return entries
}

export function sameCareerRow(a: Record<string, string>, b: Record<string, string>): boolean {
  const clean = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ')
  const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])]
  return fields.every(field => clean(a[field] ?? '') === clean(b[field] ?? ''))
}
