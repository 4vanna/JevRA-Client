import { readRows, registerStandard } from '../mock/standards'
import { USE_MOCK_AUTH } from '../config/api'
import { isCategory, type Category, type RegisterCategory } from '../config/standards'
import type { EntityType } from '../types'
import { ApiError, apiFetch, apiFetchAll } from './api'
import { clearStandardCache } from './graph'

/** 서버 StandardEntityItem */
interface StandardEntity { standardId: string; name: string; attributes?: Record<string, unknown> | null }

/** 화면 표준 종류 ↔ 서버 표준 유형 */
const SERVER_TYPES: Record<Category, string> = {
  company: 'CLIENT', project: 'PROJECT', skill: 'SKILL', role: 'ROLE', job: 'JOB', grade: 'JOB_GRADE',
  skillset: 'SKILLSET', domain: 'DOMAIN', team: 'TEAM',
}

const text = (value: unknown) => value === null || value === undefined ? '' : String(value)
const attr = (item: StandardEntity | undefined, key: string) => text(item?.attributes?.[key])

// 앱이 켜져 있는 동안 종류별 목록을 한 번만 받는다. 실패한 조회는 남기지 않아 다음에 다시 받는다. 새 표준을 등록하면 비운다.
const cache = new Map<string, Promise<StandardEntity[]>>()
function serverList(type: string): Promise<StandardEntity[]> {
  if (!cache.has(type)) {
    const request = apiFetchAll<StandardEntity>('/api/v1/standard-entities', { type })
    request.catch(() => { if (cache.get(type) === request) cache.delete(type) })
    cache.set(type, request)
  }
  return cache.get(type)!
}

/** 서버 표준을 config/standards.json의 열 순서([ID, 이름, …])로 바꾼다. 서버에 없는 값(도메인의 프로젝트 수 등)은 비운다. */
async function serverRows(type: Category): Promise<string[][]> {
  const items = await serverList(SERVER_TYPES[type])
  const row = (item: StandardEntity, ...rest: string[]) => [item.standardId, item.name, ...rest]
  if (type === 'company') return items.map(item => row(item, attr(item, 'legalName'), attr(item, 'englishAbbreviation'), attr(item, 'groupName')))
  if (type === 'skill') return items.map(item => row(item, attr(item, 'kind')))
  if (type === 'job') return items.map(item => row(item, attr(item, 'jobDefinition')))
  if (type === 'team') return items.map(item => row(item, attr(item, 'fromYear'), attr(item, 'toYear')))
  if (type === 'domain') return items.map(item => row(item, ''))
  if (type === 'skillset') {
    const jobs = new Map((await serverList('JOB')).map(job => [job.standardId, job.name]))
    return items.map(item => row(item, jobs.get(attr(item, 'jobId')) ?? attr(item, 'jobId'), attr(item, 'skillsetScope')))
  }
  if (type === 'project') {
    // 고객사는 프로그램 키(C01_PG01) 앞부분. 프로젝트 도메인은 표준에 없어 비운다.
    const clients = new Map((await serverList('CLIENT')).map(client => [client.standardId, client.name]))
    return items.map(item => row(item, clients.get(attr(item, 'programKey').split('_')[0]) ?? '', '', attr(item, 'year'), attr(item, 'businessType')))
  }
  return items.map(item => row(item))
}

export async function getStandards(type: Category): Promise<string[][]> {
  if (!USE_MOCK_AUTH) return serverRows(type)
  return structuredClone(readRows(type))
}

/**
 * 정규화 검토에서 연결할 수 있는 표준 [ID, 이름, …]. 표준 목록 화면에 없는 보유기술·자격증은 서버에서 이름만 읽는다.
 */
export async function getReviewStandards(type: EntityType): Promise<string[][]> {
  if (isCategory(type)) return getStandards(type)
  if (USE_MOCK_AUTH) return []
  return (await serverList(type === 'memberSkill' ? 'MEMBER_SKILL' : 'CERTIFICATION')).map(item => [item.standardId, item.name])
}

// 이름과 화면에 있는 칸만으로 서버에 등록할 수 있는 종류. 프로젝트(계약 시작월 등 필수)·보유기술·자격증은 칸이 없어 막는다.
// 직무등급은 서버가 G1~G5만 허용하고 이미 다 있어 새로 등록할 수 없다.
const SERVER_REGISTRABLE: RegisterCategory[] = ['company', 'skillset', 'skill', 'role', 'domain', 'job', 'team']
const MOCK_REGISTRABLE: RegisterCategory[] = ['company', 'skillset', 'project', 'skill', 'role']

/** 정규화 검토에서 '신규 표준으로 등록'을 보여 줄 종류인지 */
export const canRegisterStandard = (type: EntityType): type is RegisterCategory =>
  (USE_MOCK_AUTH ? MOCK_REGISTRABLE : SERVER_REGISTRABLE).some(item => item === type)

export interface StandardOption { id: string; name: string }

/** ID가 필요한 선택 목록(팀·직무). 목록 행은 [ID, 이름, …] 순서다. */
export async function getStandardOptions(type: 'team' | 'job'): Promise<StandardOption[]> {
  if (USE_MOCK_AUTH) return readRows(type).map(([id, name]) => ({ id, name }))
  return (await serverList(SERVER_TYPES[type])).map(({ standardId, name }) => ({ id: standardId, name }))
}

/** 등록 화면 입력값([이름, …추가 열])을 서버 속성으로 바꾼다. 스킬셋의 연결 직무는 이름으로 골라 ID로 보낸다. */
async function serverAttributes(type: RegisterCategory, [, ...rest]: string[]): Promise<Record<string, string | number>> {
  const filled = (entries: [string, string | undefined][]) => Object.fromEntries(entries.filter((entry): entry is [string, string] => Boolean(entry[1])))
  if (type === 'company') return filled([['legalName', rest[0]], ['englishAbbreviation', rest[1]], ['groupName', rest[2]]])
  if (type === 'skillset') {
    const job = (await serverList('JOB')).find(item => item.name === rest[0] || item.standardId === rest[0])
    return filled([['jobId', job?.standardId ?? rest[0]], ['skillsetScope', rest[1]]])
  }
  if (type === 'skill') return filled([['kind', rest[0]]])
  if (type === 'job') return filled([['jobDefinition', rest[0]]])
  if (type === 'team') {
    // 사용 시작·종료 연도는 숫자로 보낸다. 형식이 틀린 값은 빼고 보내지 않고 막는다.
    const year = (value: string | undefined) => {
      if (!value?.trim()) return undefined
      if (!/^\d{4}$/.test(value.trim())) throw new Error('사용 연도는 2026처럼 네 자리 숫자로 입력해 주세요.')
      return Number(value.trim())
    }
    return Object.fromEntries([['fromYear', year(rest[0])], ['toYear', year(rest[1])]].filter(([, value]) => value !== undefined))
  }
  if (type === 'project') throw new Error('프로젝트 표준은 아직 이 화면에서 등록할 수 없습니다.')
  return {}
}

/**
 * 이름 끝소리에 받침이 있으면 '이', 없으면 '가'. 한글은 글자로, 숫자는 읽는 소리로(1 일 → 이, 2 이 → 가) 정한다.
 * 영어는 읽는 소리를 대략 따른다: -ng·-m·-n·-l(엔지니어링·파이썬)은 받침, 나머지(리액트·도커)는 받침 없음.
 */
function subjectParticle(name: string): '이' | '가' {
  const last = name.trim().at(-1) ?? ''
  const code = last.charCodeAt(0) - 0xac00
  if (code >= 0 && code < 11172) return code % 28 ? '이' : '가'
  if (/[0-9]/.test(last)) return '2459'.includes(last) ? '가' : '이'
  return /(ng|[mnl])$/i.test(name.trim()) ? '이' : '가'
}

export async function createStandard(type: RegisterCategory, fields: string[]): Promise<string> {
  if (USE_MOCK_AUTH) {
    const id = registerStandard(type, fields)
    clearStandardCache()
    return id
  }
  const name = fields[0]?.trim() ?? ''
  try {
    const created = await apiFetch<StandardEntity>('/api/v1/standard-entities', { method: 'POST',
      body: { type: SERVER_TYPES[type], name, attributes: await serverAttributes(type, fields) } })
    return created.standardId
  } catch (error) {
    if (error instanceof ApiError && error.code === 'STANDARD_ENTITY_DUPLICATE') {
      // 서버는 띄어쓰기·기호만 다른 이름이나 별칭과 겹쳐도 막고, 겹친 표준을 알려 준다.
      const { existingStandardId: id, existingName: existing } = error.details
      throw new Error(typeof existing === 'string' && typeof id === 'string'
        ? `${id}: ${existing}${subjectParticle(existing)} 이미 있습니다.` : '같은 이름의 표준이 이미 등록되어 있습니다.', { cause: error })
    }
    throw error
  } finally {
    // 등록했거나 이미 있으면 목록이 바뀌었을 수 있으니 다시 받게 한다. 그래프도 같은 표준을 쓴다.
    cache.clear()
    clearStandardCache()
  }
}
