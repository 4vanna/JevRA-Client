import * as local from '../mock/career'
import { managerReports } from '../mock/accounts'
import type { User } from '../types'
import type { CareerEntries } from '../config/careerFields'
import { statusOf, type CareerRecord, type CareerStatus, type Submission } from '../domain/career'

export async function getCareer(userId: string): Promise<CareerRecord> {
  return structuredClone(local.readCareer(userId))
}

export async function getSubmission(userId: string, id: string): Promise<Submission | null> {
  return (await getCareer(userId)).submissions.find(item => item.id === id) ?? null
}

export async function submitDirectCareer(userId: string, entries: CareerEntries, revisionId?: string): Promise<void> {
  local.saveDirectCareer(userId, entries, revisionId)
}

export async function submitFileCareer(userId: string, file: File, revisionId?: string): Promise<void> {
  local.saveFileSubmission(userId, file, revisionId)
}

export async function updateSubmission(userId: string, id: string, status: CareerStatus, note?: string): Promise<Submission> {
  return structuredClone(local.transitionSubmission(userId, id, status, note))
}

export type QueueItem = { person: User; submission: Submission }

export async function getManagerReports(): Promise<User[]> {
  return structuredClone(managerReports)
}

export async function getManagerQueue(): Promise<QueueItem[]> {
  const people = await getManagerReports()
  const queues = await Promise.all(people.map(async person =>
    (await getCareer(person.id)).submissions.map(submission => ({ person, submission })),
  ))
  return queues.flat()
}

export async function getAppliedCandidates() {
  const queue = await getManagerQueue()
  return queue.flatMap(({ person, submission }) => statusOf(submission) === 'applied'
    ? (submission.normalized?.projects ?? []).map(({ id, values }) => ({
      id: `${submission.id}-${id}`, name: person.name, project: values['프로젝트명'], company: values['고객사'],
      skills: values['프로젝트 사용 기술'], role: values['수행 역할'],
      period: [values['시작일'], values['종료일']].filter(Boolean).join('–') || '기간 없음',
      status: '반영 완료', reference: '저장된 경력 · 프로젝트 수행이력',
    })) : [])
}
