import { careerStorageKey } from './careerStorageKeys'
import { mockReviewDetails, mockReviewItems } from './index'
import { readCareer } from './career'
import { markdownRows, profileFilesKey, type StoredProfileFile } from './profileFiles'
import { careerTemplate } from '../domain/careerTemplate'
import type { FileStage } from '../domain/profileFiles'
import type { ReviewDetail } from '../types'

const marker = 'jevra.mock.processing-samples.2026-12-01'
const ids = ['sample-import-review', 'sample-import-running', 'sample-import-parse-error', 'sample-import-done', 'sample-import-retry-error', 'sample-import-ai-error']
const markdown = careerTemplate({ projects: Array.from({ length: 24 }, (_, i) => ({ id: `p${i + 1}`, values: {
  프로젝트명: `처리 확인 프로젝트 ${i + 1}`, 고객사: '검증용 고객사', '수행 역할': '개발', 시작일: '2025-01-01', 종료일: '2025-12-31',
} })) })
const stages = (overrides: Partial<Record<FileStage['key'], FileStage['status']>>): FileStage[] =>
  (['upload', 'extract', 'normalize', 'hrReview', 'graph'] as const).map(key => ({ key, status: overrides[key] ?? 'done' }))

const samples: StoredProfileFile[] = ids.map((id, i) => ({
  id, source: 'bulk', memberId: `sample-import-${i + 1}`, name: `처리확인_${i + 1}.md`, title: `처리확인_${i + 1}.md`,
  receivedAt: `2026-12-01T0${8 - i}:00:00.000Z`, actor: 'HR 테스트 계정',
  // 검증 데이터임을 이름에 표시한다. 실제 파일의 해시나 처리 결과로 사용하지 않는다.
  duplicate: false, markdown, rows: i === 2 ? [] : markdownRows(markdown, id),
  stages: stages(i === 0 ? { hrReview: 'running', graph: 'waiting' } : i === 1 ? { extract: 'running', normalize: 'waiting', hrReview: 'waiting', graph: 'waiting' }
    : i === 2 ? { extract: 'failed', normalize: 'waiting', hrReview: 'waiting', graph: 'waiting' }
    : i === 4 ? { graph: 'failed' } : i === 5 ? { normalize: 'failed', hrReview: 'waiting', graph: 'waiting' } : {}),
  retries: [4, 5].includes(i) ? 3 : 0, manualRetries: 0, retryAllowed: [4, 5].includes(i), pendingReviewCount: i === 0 ? 1 : 0,
  ...(i === 2 ? { failure: { stage: 'extract' as const, reason: '표 열 개수가 달라요. 원문을 수정한 뒤 다시 업로드해 주세요.' } }
    : i === 4 ? { failure: { stage: 'graph' as const, reason: '그래프 연결에 실패했어요.' }, retryOutcome: 'failure' as const }
    : i === 5 ? { failure: { stage: 'normalize' as const, reason: '정규화 요청 시간이 초과됐어요.' } } : {}),
}))

/** dev:mock 전용. 기존 입력·제출·등록 경력은 보존하고 전용 검증 데이터만 한 번 추가한다. */
export function seedProcessingSamples() {
  try {
    if (localStorage.getItem(marker) !== 'done') {
      const stored: StoredProfileFile[] = JSON.parse(localStorage.getItem(profileFilesKey) ?? '[]')
      localStorage.setItem(profileFilesKey, JSON.stringify([...stored, ...samples.filter(sample => !stored.some(file => file.id === sample.id))]))
      const key = careerStorageKey('employee')
      const record = readCareer('employee')
      if (!record.submissions.some(item => item.id === 'sample-processing-failed')) {
        const entries = record.registered ?? {}
        const raw = JSON.parse(localStorage.getItem(key) ?? '{}')
        localStorage.setItem(key, JSON.stringify({ ...raw, version: 1, entries: record.entries, registered: entries,
          submissions: [{ id: 'sample-processing-failed', kind: 'direct', createdAt: '2026-12-01T08:30:00.000Z',
            status: 'approved', approvedAt: '2026-12-01T08:40:00.000Z', approvedBy: '팀장 테스트 계정',
            entries, markdown: careerTemplate(entries), normalized: entries, levelReason: '처리 현황 검증용 승인 건',
            processing: { stages: { normalize: 'done', hrReview: 'skipped', store: 'done', graph: 'failed' },
              retries: 3, retryAllowed: true, failure: { stage: 'graph', reason: '그래프 연결에 실패했어요.' } } }, ...record.submissions] }))
      }
      localStorage.setItem(marker, 'done')
    }
    const source = samples[0].rows[0]
    const review: ReviewDetail = {
      id: 'sample-processing-review', entityType: 'company', originalText: '검증용 고객사', standardCandidate: '', confidence: .45,
      status: 'pending', standardId: null, reviewReason: 'new', correctedStandardId: null, occurrenceCount: 1,
      memberIds: [samples[0].memberId], sources: [{ fileId: samples[0].id, line: source.line, rowId: source.rowId, decisionId: 'sample-processing-decision' }],
      createdAt: '2026-12-01T08:00:00.000Z', reviewedAt: null, candidates: [], reason: '검증용 신규 고객사예요. 표준을 등록하거나 엔티티로 만들지 않음을 선택해 주세요.',
      context: { fileId: samples[0].id, fileName: samples[0].name, previousRow: null, row: source, nextRow: samples[0].rows[1] }, history: [],
    }
    if (!mockReviewItems.some(item => item.id === review.id)) { mockReviewItems.push(structuredClone(review)); mockReviewDetails[review.id] = review }
  } catch {
    // 저장소 오류는 실행을 막지 않는다. 화면 조회는 서비스 경계에서 실패를 표시한다.
  }
}
