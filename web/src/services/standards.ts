import { readRows, registerStandard } from '../mock/standards'
import type { Category, RegisterCategory } from '../config/standards'

export async function getStandards(type: Category): Promise<string[][]> {
  return structuredClone(readRows(type))
}

export async function createStandard(type: RegisterCategory, fields: string[]): Promise<string> {
  return registerStandard(type, fields)
}
