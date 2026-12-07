import { readRows, registerStandard } from '../mock/standards'
import { USE_MOCK_AUTH } from '../config/api'
import type { Category, RegisterCategory } from '../config/standards'
import { apiFetchAll } from './api'
import { clearStandardCache } from './graph'

export async function getStandards(type: Category): Promise<string[][]> {
  return structuredClone(readRows(type))
}

export interface StandardOption { id: string; name: string }

/** 서버 StandardEntityItem */
interface StandardEntity { standardId: string; name: string }

const SERVER_TYPES = { team: 'TEAM', job: 'JOB' } as const

/** ID가 필요한 선택 목록(팀·직무). 목록 행은 [ID, 이름, …] 순서다. */
export async function getStandardOptions(type: keyof typeof SERVER_TYPES): Promise<StandardOption[]> {
  if (USE_MOCK_AUTH) return readRows(type).map(([id, name]) => ({ id, name }))
  return (await apiFetchAll<StandardEntity>('/api/v1/standard-entities', { type: SERVER_TYPES[type] }))
    .map(({ standardId, name }) => ({ id: standardId, name }))
}

export async function createStandard(type: RegisterCategory, fields: string[]): Promise<string> {
  const id = registerStandard(type, fields)
  clearStandardCache()
  return id
}
