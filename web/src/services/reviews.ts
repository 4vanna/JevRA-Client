import { mockReviewItems, mockReviewDetails, loadMember } from '../mock'
import { restoreReviews, saveReview } from '../mock/reviews'
import { completeReviewedFiles } from '../mock/profileFiles'
import { readRows } from '../mock/standards'
import { USE_MOCK_AUTH } from '../config/api'
import { isCategory } from '../config/standards'
import { normalizeReview, reviewAction, standardName, type ReviewInput } from '../domain/reviews'
import type { EntityType, ReviewDetail, ReviewHistory, ReviewItem, SourceRef, SourceRow, StandardCandidate } from '../types'
import { ApiError, apiFetch, apiFetchAll } from './api'
import { getFileExtraction, getProfileFile } from './files'

// 정규화 검토 (#65, JEV-212). 서버: HrReviewController (API-027~033).
// 기술·역할 등은 같은 표기를 '묶음(review cluster)'으로 한 번에 판정하고, 고객사·프로젝트·팀은 서버가 묶지 않아 한 건씩 판정한다.
// 화면 항목 ID는 묶음이면 'c:{clusterId}', 한 건이면 'd:{decisionId}'다.

type ServerEntityType = 'CLIENT' | 'PROJECT' | 'SKILL' | 'ROLE' | 'DOMAIN' | 'JOB' | 'JOB_GRADE' | 'SKILLSET' | 'MEMBER_SKILL' | 'CERTIFICATION' | 'TEAM'
const ENTITY: Record<ServerEntityType, EntityType> = {
  CLIENT: 'company', PROJECT: 'project', SKILL: 'skill', ROLE: 'role', DOMAIN: 'domain', JOB: 'job', JOB_GRADE: 'grade',
  SKILLSET: 'skillset', MEMBER_SKILL: 'memberSkill', CERTIFICATION: 'certificate', TEAM: 'team',
}
type Suggestion = { standardId: string; name: string; probability: number | null }
type DecisionStatus = 'AUTO_CONFIRMED' | 'REVIEW_REQUIRED' | 'HR_CONFIRMED' | 'EXCLUDED'

/** 서버 ReviewClusterSummaryItem·ReviewClusterDetailResponse */
interface ServerCluster {
  clusterId: string; entityType: ServerEntityType; representativeText: string; mentionCount: number
  status: 'PENDING' | 'CONFIRMED' | 'EXCLUDED'; resolvedStandardId: string | null; version: number; resolvedAt: string | null
  topSuggestions?: Suggestion[]; suggestions?: Suggestion[]; mentions?: ServerMention[]
}
/** 서버 ClusterMentionItem */
interface ServerMention {
  decisionId: string; fileId: string; employeeId: string; sourceRowId: string; line: number; hrReason: string | null
  reason: string | null; sourceRowCells: Record<string, unknown> | null
}
/** 서버 DecisionItem(목록)·DecisionDetailResponse(상세) */
interface ServerDecision {
  decisionId: string; fileId: string; employeeId: string; reviewClusterId: string | null; entityType: ServerEntityType; rawText: string
  standardId: string | null; standardName: string | null; status: DecisionStatus; hrReason: string | null; method: string
  confidence: number | null; suggestions: Suggestion[] | null; reason: string | null; actorUserName: string | null; createdAt: string
  sourceRowId?: string | null; line?: number
  sourceRow?: { sourceRowId: string; line: number; cells: Record<string, unknown> | null } | null
}

/** 다른 HR이 먼저 판정해 지금 판정을 저장하지 못했다. 목록을 새로 불러와야 한다. */
export class ReviewConflictError extends Error {
  name = 'ReviewConflictError'
}
const CONFLICTS = ['REVIEW_CLUSTER_VERSION_CONFLICT', 'REVIEW_CLUSTER_ALREADY_RESOLVED', 'REVIEW_CLUSTER_EMPTY', 'DECISION_ALREADY_SUPERSEDED']

const candidatesOf = (suggestions: Suggestion[] | null | undefined): StandardCandidate[] =>
  (suggestions ?? []).map(item => ({ standardId: item.standardId, name: item.name, score: item.probability ?? 0, attrs: {} }))
const cellsOf = (cells: Record<string, unknown> | null | undefined) =>
  Object.fromEntries(Object.entries(cells ?? {}).map(([key, value]) => [key, value == null ? '' : String(value)]))

/** 1순위 후보와 확정된 표준으로 화면 상태를 정한다. 1순위와 다르게 연결했으면 '수정 연결'이다. */
function screenStatus(done: 'pending' | 'linked' | 'excluded', top: Suggestion | undefined, linkedId: string | null): ReviewItem['status'] {
  if (done !== 'linked') return done
  return linkedId && linkedId !== top?.standardId ? 'modified' : 'approved'
}

function fromCluster(cluster: ServerCluster): ReviewDetail {
  const suggestions = cluster.suggestions ?? cluster.topSuggestions ?? []
  const top = suggestions[0]
  const status = screenStatus(cluster.status === 'PENDING' ? 'pending' : cluster.status === 'EXCLUDED' ? 'excluded' : 'linked', top, cluster.resolvedStandardId)
  const mentions = cluster.mentions ?? []
  const first = mentions[0]
  return {
    id: `c:${cluster.clusterId}`, entityType: ENTITY[cluster.entityType], originalText: cluster.representativeText,
    standardCandidate: top?.name ?? '', standardId: top?.standardId ?? null, confidence: top?.probability ?? 0, status,
    reviewReason: mentions.some(item => item.hrReason === 'NEW') || !top ? 'new' : 'undecidable',
    correctedStandardId: status === 'modified' ? cluster.resolvedStandardId : null,
    occurrenceCount: cluster.mentionCount, memberIds: [...new Set(mentions.map(item => item.employeeId))],
    sources: mentions.map(item => ({ fileId: item.fileId, line: item.line, rowId: item.sourceRowId, decisionId: item.decisionId })),
    createdAt: cluster.resolvedAt ?? '', reviewedAt: cluster.resolvedAt, version: cluster.version,
    candidates: candidatesOf(suggestions), reason: first?.reason ?? '', history: [],
    context: { fileId: first?.fileId ?? '', fileName: first?.fileId ?? '', previousRow: null, nextRow: null,
      row: { rowId: first?.sourceRowId ?? '', line: first?.line ?? 0, cells: cellsOf(first?.sourceRowCells) } },
  }
}

function fromDecision(decision: ServerDecision): ReviewDetail {
  const top = decision.suggestions?.[0]
  const status = screenStatus(decision.status === 'REVIEW_REQUIRED' ? 'pending' : decision.status === 'EXCLUDED' ? 'excluded' : 'linked', top, decision.standardId)
  const row = decision.sourceRow
  const rowId = row?.sourceRowId ?? decision.sourceRowId ?? ''
  const line = row?.line ?? decision.line ?? 0
  const reviewed = decision.method === 'HR'
  return {
    id: `d:${decision.decisionId}`, entityType: ENTITY[decision.entityType], originalText: decision.rawText,
    standardCandidate: top?.name ?? decision.standardName ?? '', standardId: top?.standardId ?? null,
    confidence: decision.confidence ?? top?.probability ?? 0, status,
    reviewReason: decision.hrReason === 'NEW' || !top ? 'new' : 'undecidable',
    correctedStandardId: status === 'modified' ? decision.standardId : null,
    occurrenceCount: 1, memberIds: [decision.employeeId],
    sources: [{ fileId: decision.fileId, line, rowId, decisionId: decision.decisionId }],
    createdAt: decision.createdAt, reviewedAt: reviewed ? decision.createdAt : null,
    candidates: candidatesOf(decision.suggestions), reason: decision.reason ?? '', history: [],
    context: { fileId: decision.fileId, fileName: decision.fileId, previousRow: null, nextRow: null, row: { rowId, line, cells: cellsOf(row?.cells) } },
  }
}

/** 묶이지 않는 한 건짜리 검토: 검토 대기와 HR이 판정한 건 (묶음에 속한 판정은 묶음 항목으로 보여 준다) */
async function serverSingles(query: Record<string, string> = {}): Promise<ServerDecision[]> {
  const [pending, reviewed] = await Promise.all([
    apiFetchAll<ServerDecision>('/api/v1/decisions', { ...query, status: 'REVIEW_REQUIRED' }),
    apiFetchAll<ServerDecision>('/api/v1/decisions', { ...query, method: 'HR' }),
  ])
  return [...pending, ...reviewed].filter(item => !item.reviewClusterId)
}

export async function getReviews(): Promise<ReviewItem[]> {
  if (USE_MOCK_AUTH) {
    restoreReviews()
    return mockReviewItems.map(normalizeReview)
  }
  const [clusters, singles] = await Promise.all([apiFetchAll<ServerCluster>('/api/v1/review-clusters'), serverSingles()])
  return [...clusters.map(fromCluster), ...singles.map(fromDecision)]
}

export async function getReview(id: string): Promise<ReviewDetail | null> {
  if (USE_MOCK_AUTH) {
    restoreReviews()
    return Object.hasOwn(mockReviewDetails, id) ? normalizeReview(mockReviewDetails[id]) : null
  }
  const [kind, serverId] = [id.slice(0, 2), encodeURIComponent(id.slice(2))]
  try {
    if (kind === 'c:') return fromCluster(await apiFetch<ServerCluster>(`/api/v1/review-clusters/${serverId}`))
    if (kind === 'd:') return fromDecision(await apiFetch<ServerDecision>(`/api/v1/decisions/${serverId}`))
    return null
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

/** 경력 파일 하나의 검토 항목. 그 파일의 판정에서 묶음과 한 건짜리 검토를 찾는다. */
async function serverFileReviews(fileId: string): Promise<ReviewItem[]> {
  const { items } = await apiFetch<{ items: ServerDecision[] }>(`/api/v1/profile-files/${encodeURIComponent(fileId)}/decisions`)
  const needsReview = items.filter(item => item.reviewClusterId || item.status === 'REVIEW_REQUIRED' || item.method === 'HR')
  const clusterIds = [...new Set(needsReview.flatMap(item => item.reviewClusterId ? [item.reviewClusterId] : []))]
  const clusters = await Promise.all(clusterIds.map(id => apiFetch<ServerCluster>(`/api/v1/review-clusters/${encodeURIComponent(id)}`)))
  const singles = needsReview.filter(item => !item.reviewClusterId)
  return [...clusters.map(fromCluster), ...singles.map(fromDecision)]
}

export async function getReviewList(fileId?: string) {
  if (!USE_MOCK_AUTH) {
    const items = fileId ? await serverFileReviews(fileId) : await getReviews()
    // 서버 묶음·판정은 바뀐 표준의 이름을 따로 주지 않아 ID만 보여 준다.
    return items.map(item => ({ ...item, correctedStandardName: undefined as string | undefined }))
  }
  const standards = new Map<EntityType, string[][]>()
  const rowsOf = (type: EntityType) => standards.get(type) ?? standards.set(type, isCategory(type) ? readRows(type) : []).get(type)!
  return (await getReviews()).filter(item => !fileId || item.sources.some(source => source.fileId === fileId)).map(item => ({
    ...item,
    correctedStandardName: standardName({ ...item, candidates: mockReviewDetails[item.id]?.candidates }, rowsOf(item.entityType), item.correctedStandardId),
  }))
}

/** 화면 판정 → 서버 판정. 1순위 후보 그대로면 APPROVE, 다른 표준(신규 등록한 표준 포함)이면 OVERRIDE */
function serverAction(item: ReviewItem, input: ReviewInput) {
  if (input.decision === 'exclude') return { action: 'EXCLUDE' }
  return { action: input.standardId === item.standardId && input.decision === 'link' ? 'APPROVE' : 'OVERRIDE', standardId: input.standardId }
}

export async function submitReview(id: string, input: ReviewInput): Promise<void> {
  if (USE_MOCK_AUTH) {
    saveReview(id, input)
    // 이 판정으로 검토 대기가 모두 끝난 경력 파일은 처리 상태를 이어서 갱신한다.
    completeReviewedFiles([...new Set((mockReviewDetails[id]?.sources ?? []).map(source => source.fileId))])
    return
  }
  const item = await getReview(id)
  if (!item) throw new ReviewConflictError('검토 항목을 찾을 수 없어요. 목록을 새로 불러왔어요.')
  reviewAction(item, input)   // 사유 필수 등 화면 규칙을 서버에 보내기 전에 한 번 더 확인한다.
  const body = { ...serverAction(item, input), ...(input.note.trim() ? { reason: input.note.trim() } : {}) }
  const serverId = encodeURIComponent(id.slice(2))
  try {
    if (id.startsWith('c:')) await apiFetch(`/api/v1/review-clusters/${serverId}/resolve`, { method: 'POST', body: { ...body, expectedVersion: item.version } })
    else await apiFetch(`/api/v1/decisions/${serverId}/reviews`, { method: 'POST', body })
  } catch (error) {
    if (error instanceof ApiError && error.code && CONFLICTS.includes(error.code)) {
      throw new ReviewConflictError('다른 HR이 먼저 판정한 항목이에요. 목록을 새로 불러왔어요.', { cause: error })
    }
    throw error
  }
}

export interface ReviewHistoryEntry extends ReviewHistory {
  key: string
  reviewId: string
  originalText: string
  entityType: ReviewItem['entityType']
}

/** 서버 HR 판정 → 이력 한 줄. 묶음 판정은 표기마다 판정이 생기므로 같은 묶음·같은 시각은 한 줄로 합친다. */
function serverHistory(decisions: ServerDecision[]): ReviewHistoryEntry[] {
  const groups = new Map<string, ServerDecision[]>()
  for (const item of decisions) {
    const key = item.reviewClusterId ? `c:${item.reviewClusterId}:${item.createdAt.slice(0, 19)}` : `d:${item.decisionId}`
    groups.set(key, [...groups.get(key) ?? [], item])
  }
  return [...groups].map(([key, items]) => {
    const [first] = items
    const top = first.suggestions?.[0]
    const action: ReviewHistory['action'] = first.status === 'EXCLUDED' ? 'excluded' : first.standardId && first.standardId !== top?.standardId ? 'modified' : 'approved'
    const sources: SourceRef[] = items.map(item => ({ fileId: item.fileId, line: item.line ?? 0, rowId: item.sourceRowId ?? '', decisionId: item.decisionId }))
    return {
      key, reviewId: first.reviewClusterId ? `c:${first.reviewClusterId}` : `d:${first.decisionId}`, originalText: first.rawText,
      entityType: ENTITY[first.entityType], action, actor: first.actorUserName ?? '', at: first.createdAt, note: first.reason ?? '',
      fromStandardId: top?.standardId ?? null, fromStandardName: top?.name,
      toStandardId: action === 'excluded' ? null : first.standardId, toStandardName: first.standardName ?? undefined,
      scope: { occurrenceCount: items.length, memberIds: [...new Set(items.map(item => item.employeeId))], sources },
    }
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export async function getReviewHistory(): Promise<ReviewHistoryEntry[]> {
  if (!USE_MOCK_AUTH) return serverHistory(await apiFetchAll<ServerDecision>('/api/v1/decisions', { method: 'HR', latestOnly: 'false' }))
  restoreReviews()
  return Object.values(mockReviewDetails).flatMap(detail => {
    const standards = isCategory(detail.entityType) ? readRows(detail.entityType) : []
    const name = (id: string | null) => standardName(detail, standards, id)
    return normalizeReview(detail).history
      .filter(entry => entry.action !== 'created')
      .map((entry, index) => ({ ...entry, key: `${detail.id}:${entry.id ?? index}`, reviewId: detail.id,
        originalText: detail.originalText, entityType: detail.entityType,
        fromStandardName: entry.fromStandardName ?? name(entry.fromStandardId),
        toStandardName: entry.toStandardName ?? name(entry.toStandardId),
      }))
  }).reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export interface ReviewContext {
  fileId: string
  fileName: string
  line: number
  row: SourceRow | null
  previousRow: SourceRow | null
  nextRow: SourceRow | null
}

/** 서버: 표기가 나온 원문 행. 앞뒤 행은 따로 주지 않아 비운다. 파일 이름은 경력 파일 상세에서 찾는다. */
async function serverContexts(detail: ReviewDetail): Promise<ReviewContext[]> {
  const fileIds = [...new Set(detail.sources.map(source => source.fileId))]
  const files = new Map(await Promise.all(fileIds.map(async id => [id, (await getProfileFile(id).catch(() => null))?.name ?? id] as const)))
  const cluster = detail.id.startsWith('c:') ? await apiFetch<ServerCluster>(`/api/v1/review-clusters/${encodeURIComponent(detail.id.slice(2))}`) : null
  return detail.sources.map(source => {
    const mention = cluster?.mentions?.find(item => item.decisionId === source.decisionId)
    const row: SourceRow = mention ? { rowId: mention.sourceRowId, line: mention.line, cells: cellsOf(mention.sourceRowCells) } : detail.context.row
    return { fileId: source.fileId, fileName: files.get(source.fileId) ?? source.fileId, line: source.line, row, previousRow: null, nextRow: null }
  })
}

/** 원문 문맥. 이미 읽은 검토 상세(loaded)를 주면 다시 읽지 않는다. */
export async function getReviewContexts(id: string, loaded?: ReviewDetail | null): Promise<ReviewContext[]> {
  const detail = loaded ?? await getReview(id)
  if (!detail) return []
  if (!USE_MOCK_AUTH) return serverContexts(detail)
  const members = await Promise.all(detail.memberIds.map(loadMember))
  const sources = detail.sources.length ? detail.sources : [{ fileId: detail.context.fileId, line: detail.context.row.line, rowId: detail.context.row.rowId }]
  const files = await Promise.all([...new Set(sources.map(source => source.fileId))].map(id => getFileExtraction(id)))
  return sources.map(source => {
    const member = members.find(result => result?.fileId === source.fileId && result.rows.some(row => row.rowId === source.rowId))
    const index = member?.rows.findIndex(row => row.rowId === source.rowId) ?? -1
    if (member && index >= 0) return { fileId: source.fileId, fileName: member.fileName, line: source.line,
      row: member.rows[index], previousRow: member.rows[index - 1] ?? null, nextRow: member.rows[index + 1] ?? null }
    const file = files.find(file => file?.file.id === source.fileId)
    const fileIndex = file?.rows.findIndex(row => row.rowId === source.rowId) ?? -1
    if (file && fileIndex >= 0) return { fileId: source.fileId, fileName: file.file.name, line: source.line,
      row: file.rows[fileIndex], previousRow: file.rows[fileIndex - 1] ?? null, nextRow: file.rows[fileIndex + 1] ?? null }
    const context = detail.context
    if (context.fileId === source.fileId && context.row.rowId === source.rowId) return { ...structuredClone(context), line: source.line }
    return { fileId: source.fileId, fileName: source.fileId, line: source.line, row: null, previousRow: null, nextRow: null }
  })
}
