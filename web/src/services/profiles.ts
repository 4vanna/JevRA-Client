import { USE_MOCK_AUTH } from '../config/api'
import { mergeLines, nameLines, type EvidenceLine, type EvidenceTarget } from '../domain/evidence'
import { apiFetch } from './api'

/** 승인된 경력 기술서. fileId는 원문 행(source-rows)이 이 파일의 것인지 맞춰 보는 데 쓴다. */
export interface ProfileMarkdown { markdown: string; fileId: string | null }

/** 구성원의 승인된 경력 기술서(Markdown). 목업 모드(dev:mock)는 서버가 없어 null */
export async function getProfileMarkdown(employeeId: string): Promise<ProfileMarkdown | null> {
  if (USE_MOCK_AUTH) return null
  const { markdown, fileId } = await apiFetch<{ markdown: string | null; fileId: string | null }>(`/api/v1/employees/${encodeURIComponent(employeeId)}/profile`)
  return markdown ? { markdown, fileId } : null
}

type Participation = { projectId: string | null; sourceRowId: string | null }
type SourceRow = { line: number; fileId: string }

/** 원문 근거 조회 결과. 상세 조회나 원문 행 조회가 실패해도 원문에서 찾은 이름 근거는 유지한다. */
export interface EvidenceResult { lines: EvidenceLine[]; projectLookupFailed: boolean }

/**
 * 추천 근거가 원문 몇째 줄인지 찾는다.
 * 근거 프로젝트: 정규화된 경력(API-035)의 프로젝트 참여 → 원문 행 ID → 원문 행(API-041)의 줄. 지금 보이는 원문 파일의 행만 쓴다.
 * 보유기술처럼 원문 행 ID가 없는 근거는 원문 표에서 같은 이름이 있는 행을 찾는다.
 * 구성원 상세 조회나 원문 행 조회가 실패해도 실패한 부분만 표시하고 원문에서 찾은 나머지 근거는 보여 준다.
 */
export async function getEvidenceResult(employeeId: string, profile: ProfileMarkdown, targets: EvidenceTarget[]): Promise<EvidenceResult> {
  const byRow = new Map<number, EvidenceTarget[]>()
  let projectLookupFailed = false
  if (profile.fileId && targets.some(target => target.projectIds.length)) {
    try {
      const { participations } = await apiFetch<{ participations?: Participation[] | null }>(`/api/v1/employees/${encodeURIComponent(employeeId)}`)
      const rows = new Map<string, EvidenceTarget[]>()
      for (const { projectId, sourceRowId } of participations ?? []) {
        if (!projectId || !sourceRowId) continue
        const hit = targets.filter(target => target.projectIds.includes(projectId))
        if (hit.length) rows.set(sourceRowId, [...new Set([...(rows.get(sourceRowId) ?? []), ...hit])])
      }
      const found = await Promise.all([...rows].map(([id, hit]) =>
        apiFetch<SourceRow>(`/api/v1/source-rows/${encodeURIComponent(id)}`).then(
          row => ({ row, hit }),
          () => { projectLookupFailed = true; return null },
        )))
      for (const item of found) {
        if (!item || item.row.fileId !== profile.fileId || !(item.row.line > 0)) continue
        byRow.set(item.row.line, [...new Set([...(byRow.get(item.row.line) ?? []), ...item.hit])])
      }
    } catch {
      projectLookupFailed = true
    }
  }
  // 한 줄의 조건은 카드에 보이는 조건 순서대로 (색 막대 순서)
  const lines = mergeLines(byRow, nameLines(profile.markdown, targets))
    .map(({ line, targets: hit }) => ({ line, targets: targets.filter(target => hit.includes(target)) }))
  return { lines, projectLookupFailed }
}

export async function getEvidenceLines(employeeId: string, profile: ProfileMarkdown, targets: EvidenceTarget[]): Promise<EvidenceLine[]> {
  return (await getEvidenceResult(employeeId, profile, targets)).lines
}
