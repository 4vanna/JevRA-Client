import catalog from './standards.json'

export type Category = keyof typeof catalog
export type RegisterCategory = 'company' | 'skillset' | 'project' | 'skill' | 'role'
export const standardDefinitions = catalog
