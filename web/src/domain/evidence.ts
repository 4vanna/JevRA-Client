/** 추천 근거 한 조건: 원문에서 찾을 근거 프로젝트(ID)와 이름(보유기술처럼 원문 행 ID가 없는 근거) */
export interface EvidenceTarget { kind: string; label: string; color?: string; projectIds: string[]; names: string[] }
/** 원문 한 줄과 그 줄을 근거로 쓰는 조건들 (줄 번호는 1부터, 서버 원문 행과 같은 기준) */
export interface EvidenceLine { line: number; targets: EvidenceTarget[] }
/** 성장 비교(평균 대비) 채팅 카드에 보여 줄 원문 산정 근거 한 줄 */
export interface CompareEvidenceItem {
  line: number
  section: string
  pairs?: { label: string; value: string }[]
  text: string
}

/** 원문을 줄로 나눈다. 주석은 지우되 줄 수는 그대로 둬서 서버가 준 줄 번호와 맞춘다. */
export const markdownLines = (markdown: string) =>
  markdown.replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, '')).split(/\r?\n/)

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())
const isDivider = (line: string) => /^\|?\s*:?-{3,}/.test(line.trim())
// Profile Markdown accepts consecutive pipe-prefixed lines, including rows without a trailing pipe.
export function readMarkdownTable(lines: string[], start: number) {
  const rows: { cells: string[]; line: number }[] = []
  let next = start
  for (; next < lines.length && lines[next].trim().startsWith('|'); next++) {
    if (!isDivider(lines[next])) rows.push({ cells: cells(lines[next]), line: next + 1 })
  }
  return { rows, next }
}
const isTableRow = (line: string) => line.trim().startsWith('|') && !isDivider(line)
export const decodeProfileEntities = (value: string) => value
  .replace(/&#124;/g, '|')
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&amp;/g, '&')

const cleanCell = (value: string) => decodeProfileEntities(value.replace(/<br\s*\/?>/gi, ' · '))
  .replace(/\*\*([^*]+)\*\*/g, '$1')
  .replace(/(?<!\w)_([^_]+)_(?!\w)/g, '$1')
  .replace(/\s+/g, ' ')
  .trim()
const norm = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim()
const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** 보조 매칭용 단어 경계 정규식: Java가 JavaScript에, C가 C++·C#에 잘못 매칭되지 않도록 막는다. */
const boundaryPattern = (raw: string): RegExp | null => {
  const key = norm(raw)
  if (key.length < 1) return null
  const first = key[0], last = key[key.length - 1]
  const pre = /[가-힣]/.test(first) ? '(?<![A-Za-z0-9가-힣_])' : /[A-Za-z0-9]/.test(first) ? '(?<![A-Za-z0-9_])' : '(?<![A-Za-z0-9_+#])'
  const post = /[가-힣]/.test(last) ? '(?![A-Za-z0-9가-힣_])' : /[A-Za-z0-9]/.test(last) ? '(?![A-Za-z0-9_+#])' : '(?![A-Za-z0-9_+#])'
  return new RegExp(`${pre}${escapeRe(key)}${post}`, 'i')
}

/**
 * 이름으로 찾는 근거: 표 행의 칸(쉼표·<br>로 나눈 값 하나)이 이름과 같으면 그 줄. 대소문자는 가리지 않는다.
 * 표 머리 행은 빼고, 이름이 없는 조건은 찾지 않는다.
 */
export function nameLines(markdown: string, targets: EvidenceTarget[]): Map<number, EvidenceTarget[]> {
  const out = new Map<number, EvidenceTarget[]>()
  const lines = markdownLines(markdown)
  lines.forEach((line, index) => {
    const next = lines[index + 1] ?? ''
    if (!isTableRow(line) || isDivider(next)) return
    const values = new Set(cells(line).flatMap(cell => cell.split(/,|<br\s*\/?>/i)).map(value => value.trim().toLowerCase()).filter(Boolean))
    const hit = targets.filter(target => target.names.some(name => values.has(name.trim().toLowerCase())))
    if (hit.length) out.set(index + 1, hit)
  })
  return out
}

/**
 * 성장 비교(스킬셋 수준·보유기술 숙련도)의 산정 근거를 사용자 경력 기술서 원문에서 추출한다.
 * - SKILLSET: 직무/스킬셋 섹션에서 해당 스킬셋 행을 우선 추출(없으면 원문 전체에서 검색), 경력이 없으면 프로필 행 보충
 * - MEMBER_SKILL: 보유기술/전문성 행 + 프로필(총 경력) 행 + 관련 프로젝트 이력 행(최대 3건) 추출
 */
export function extractCompareEvidence(
  markdown: string,
  options: { basis: 'SKILLSET' | 'MEMBER_SKILL'; name: string; job?: string; extraNames?: string[] },
): CompareEvidenceItem[] {
  const lines = markdownLines(markdown)
  const isSkill = options.basis === 'MEMBER_SKILL'
  const cleanName = options.name.replace(/\s*숙련도$/, '').trim()
  const rawNames = [...new Set([cleanName, options.name.trim(), ...(options.extraNames ?? [])].map(s => s.trim()).filter(Boolean))]
  const exactSet = new Set(rawNames.map(norm))
  const boundaryPatterns = rawNames.map(boundaryPattern).filter((re): re is RegExp => re !== null)

  const matchKind = (raw: string, allowLoose: boolean): 'exact' | 'loose' | null => {
    const cleaned = cleanCell(raw)
    if (!cleaned) return null
    const tokens = cleaned.split(/,|·|\//).map(norm).filter(Boolean)
    if (tokens.some(t => exactSet.has(t)) || exactSet.has(norm(cleaned))) return 'exact'
    if (allowLoose) {
      const normalized = norm(cleaned)
      if (boundaryPatterns.some(re => re.test(normalized))) return 'loose'
    }
    return null
  }

  let section = ''
  const profileItems: CompareEvidenceItem[] = []
  const primaryExact: CompareEvidenceItem[] = []
  const primaryLoose: CompareEvidenceItem[] = []
  const projectItems: CompareEvidenceItem[] = []
  const fallbackItems: CompareEvidenceItem[] = []
  const seen = new Set<number>()

  const isProfileSec = (sec: string) => /프로필|기본\s*정보|요약/i.test(sec)
  const isJobSec = (sec: string) => /직무|스킬셋|전문성/i.test(sec)
  const isSkillSec = (sec: string) => /보유\s*기술|기술\s*스택|전문성/i.test(sec)
  const isProjectSec = (sec: string) => /프로젝트|수행\s*이력/i.test(sec)

  const pushUnique = (bucket: CompareEvidenceItem[], item: CompareEvidenceItem) => {
    if (seen.has(item.line)) return
    seen.add(item.line)
    bucket.push(item)
  }

  for (let i = 0; i < lines.length;) {
    const trimmed = lines[i].trim()
    if (!trimmed) { i++; continue }
    const heading = /^#{1,6}\s+(.*)$/.exec(trimmed)
    if (heading) {
      section = cleanCell(heading[1].replace(/\s*\[[^\]]+\]\s*$/, ''))
      i++
      continue
    }
    if (trimmed.startsWith('|')) {
      const { rows: tableRows, next } = readMarkdownTable(lines, i)
      i = next
      if (tableRows.length < 2) continue
      const headers = tableRows[0].cells.map(cleanCell)
      const body = tableRows.slice(1)
      const hasCareerHeader = headers.some(h => /전체\s*경력|총\s*경력/i.test(h))
      const hasSkillsetHeader = headers.some(h => /스킬셋/i.test(h))
      const hasSkillHeader = headers.some(h => /보유\s*기술|숙련도/i.test(h))
      for (const row of body) {
        const cleanedCells = row.cells.map(cleanCell)
        if (!cleanedCells.some(Boolean)) continue
        const pairs = headers
          .map((label, idx) => ({ label, value: cleanedCells[idx] ?? '' }))
          .filter(p => p.label && p.value)
        const text = pairs.map(p => `${p.label}: ${p.value}`).join(' · ') || cleanedCells.filter(Boolean).join(' · ')
        const item: CompareEvidenceItem = { line: row.line, section: section || '경력 원문', pairs, text }

        if (isProfileSec(section) || hasCareerHeader) {
          if (isSkill || pairs.some(p => /경력/i.test(p.label))) pushUnique(profileItems, item)
        }
        const matchedStrict = row.cells.some(c => matchKind(c, false) === 'exact')
        const matchedLoose = !matchedStrict && (isJobSec(section) || hasSkillsetHeader || isSkillSec(section) || hasSkillHeader)
          && row.cells.some(c => matchKind(c, true) === 'loose')
        if (matchedStrict || matchedLoose) {
          if (isSkill) {
            if (isSkillSec(section) || hasSkillHeader) pushUnique(matchedStrict ? primaryExact : primaryLoose, item)
            else if (isProjectSec(section)) pushUnique(projectItems, item)
            else pushUnique(fallbackItems, item)
          } else {
            if (isJobSec(section) || hasSkillsetHeader) pushUnique(matchedStrict ? primaryExact : primaryLoose, item)
            else pushUnique(fallbackItems, item)
          }
        }
      }
      continue
    }
    // 목록·문단 (비템플릿 원문)
    const cleaned = cleanCell(trimmed.replace(/^[-*]\s+/, ''))
    if (cleaned) {
      const item: CompareEvidenceItem = { line: i + 1, section: section || '경력 원문', text: cleaned }
      if (isSkill && /(전체\s*경력|총\s*경력)\s*[:：]/.test(cleaned)) {
        pushUnique(profileItems, item)
      }
      const allowSub = isJobSec(section) || isSkillSec(section) || !isProjectSec(section)
      const hit = matchKind(cleaned, allowSub)
      if (hit) {
        if (isProjectSec(section)) pushUnique(projectItems, item)
        else pushUnique(hit === 'exact' ? primaryExact : primaryLoose, item)
      }
    }
    i++
  }

  const primaryItems = primaryExact.length ? primaryExact : primaryLoose

  // SKILLSET: 스킬셋 행이 없으면 같은 직무의 직무/스킬셋 행이라도 보조로 찾아 준다
  if (!isSkill && !primaryItems.length && !fallbackItems.length && options.job) {
    const jobNorm = norm(options.job)
    section = ''
    for (let i = 0; i < lines.length;) {
      const trimmed = lines[i].trim()
      const heading = /^#{1,6}\s+(.*)$/.exec(trimmed)
      if (heading) { section = cleanCell(heading[1].replace(/\s*\[[^\]]+\]\s*$/, '')); i++; continue }
      if (trimmed.startsWith('|')) {
        const { rows: tableRows, next } = readMarkdownTable(lines, i)
        i = next
        if (tableRows.length >= 2 && (isJobSec(section) || tableRows[0].cells.some(h => /스킬셋|직무/i.test(h)))) {
          const headers = tableRows[0].cells.map(cleanCell)
          for (const row of tableRows.slice(1)) {
            const cleanedCells = row.cells.map(cleanCell)
            if (cleanedCells.some(c => norm(c) === jobNorm || norm(c).includes(jobNorm))) {
              const pairs = headers.map((label, idx) => ({ label, value: cleanedCells[idx] ?? '' })).filter(p => p.label && p.value)
              pushUnique(fallbackItems, { line: row.line, section: section || '직무 및 스킬셋', pairs, text: pairs.map(p => `${p.label}: ${p.value}`).join(' · ') })
            }
          }
        }
        continue
      }
      i++
    }
  }

  if (isSkill) {
    return [...primaryItems, ...profileItems.slice(0, 1), ...projectItems.slice(0, 3), ...fallbackItems.slice(0, 2)]
  }
  const matched = primaryItems.length ? primaryItems : fallbackItems
  const hasCareerInMatched = matched.some(item => item.pairs?.some(p => /경력/i.test(p.label)) || /경력/.test(item.text))
  return hasCareerInMatched ? matched : [...matched, ...profileItems.slice(0, 1)]
}

/** 줄별 근거를 합친다. 같은 줄의 조건은 처음 넣은 순서대로, 한 번씩만. */
export function mergeLines(...sources: Map<number, EvidenceTarget[]>[]): EvidenceLine[] {
  const merged = new Map<number, EvidenceTarget[]>()
  for (const source of sources) {
    for (const [line, targets] of source) {
      const list = merged.get(line) ?? []
      for (const target of targets) if (!list.includes(target)) list.push(target)
      merged.set(line, list)
    }
  }
  return [...merged].sort(([a], [b]) => a - b).map(([line, targets]) => ({ line, targets }))
}
