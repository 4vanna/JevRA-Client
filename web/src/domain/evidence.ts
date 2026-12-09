/** 추천 근거 한 조건: 원문에서 찾을 근거 프로젝트(ID)와 이름(보유기술처럼 원문 행 ID가 없는 근거) */
export interface EvidenceTarget { kind: string; label: string; color?: string; projectIds: string[]; names: string[] }
/** 원문 한 줄과 그 줄을 근거로 쓰는 조건들 (줄 번호는 1부터, 서버 원문 행과 같은 기준) */
export interface EvidenceLine { line: number; targets: EvidenceTarget[] }

/** 원문을 줄로 나눈다. 주석은 지우되 줄 수는 그대로 둬서 서버가 준 줄 번호와 맞춘다. */
export const markdownLines = (markdown: string) =>
  markdown.replace(/<!--[\s\S]*?-->/g, comment => comment.replace(/[^\n]/g, '')).split(/\r?\n/)

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())
const isTableRow = (line: string) => line.trim().startsWith('|') && !/^\|?\s*:?-{3,}/.test(line.trim())

/**
 * 이름으로 찾는 근거: 표 행의 칸(쉼표·<br>로 나눈 값 하나)이 이름과 같으면 그 줄. 대소문자는 가리지 않는다.
 * 표 머리 행은 빼고, 이름이 없는 조건은 찾지 않는다.
 */
export function nameLines(markdown: string, targets: EvidenceTarget[]): Map<number, EvidenceTarget[]> {
  const out = new Map<number, EvidenceTarget[]>()
  const lines = markdownLines(markdown)
  lines.forEach((line, index) => {
    if (!isTableRow(line) || !lines[index + 1] || /^\|?\s*:?-{3,}/.test(lines[index + 1].trim())) return
    const values = new Set(cells(line).flatMap(cell => cell.split(/,|<br\s*\/?>/i)).map(value => value.trim().toLowerCase()).filter(Boolean))
    const hit = targets.filter(target => target.names.some(name => values.has(name.trim().toLowerCase())))
    if (hit.length) out.set(index + 1, hit)
  })
  return out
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
