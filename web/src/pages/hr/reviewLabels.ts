import type { EntityType, ReviewItem } from '../../types'

export const ENTITY_LABEL: Record<EntityType, string> = {
  project: '프로젝트', company: '고객사', skill: '기술', role: '수행역할',
  domain: '도메인', job: '직무', grade: '직무등급', skillset: '스킬셋', memberSkill: '보유기술', certificate: '자격증', team: '팀',
}
/** 유형 필터 버튼에 따로 두는 유형. 나머지는 '그 외'로 모은다. */
export const MAIN_ENTITY_TYPES = ['company', 'project', 'skill', 'role'] as const

/** Figma 01-1 Jev 확신도 배지. 검토가 끝나면 'HR 확인' */
export function confidenceBadge(r: Pick<ReviewItem, 'confidence' | 'status'>) {
  if (r.status !== 'pending') return { className: 'badge badge-hr', text: 'HR 확인' }
  const c = r.confidence.toFixed(2)
  if (r.confidence >= 0.9) return { className: 'badge badge-auto', text: `${c} 자동 반영` }
  if (r.confidence >= 0.6) return { className: 'badge badge-recheck', text: `${c} 재검토` }
  return { className: 'badge badge-human', text: `${c} 사람 확인` }
}

/** 표준 엔티티 표시: 검토 후 수정된 값 > AI 후보 > 신규 후보 */
export function standardLabel(r: ReviewItem, nameOf?: (id: string) => string | undefined) {
  if (r.status === 'excluded') return '엔티티로 만들지 않음'
  const id = r.correctedStandardId ?? r.standardId
  if (!id) return '신규 후보'
  const name = r.correctedStandardId ? nameOf?.(id) ?? '' : r.standardCandidate
  return `${id} ${name}`.trim()
}
