import catalog from './standards.json'

export type Category = keyof typeof catalog
export type RegisterCategory = 'company' | 'skillset' | 'project' | 'skill' | 'role' | 'domain' | 'job' | 'grade' | 'team'
export const standardDefinitions = catalog
/** 표준 목록 화면에 있는 종류인지 (정규화 검토 유형 중 보유기술·자격증은 없다) */
export const isCategory = (type: string): type is Category => Object.hasOwn(catalog, type)
