import { useCallback, useEffect, useRef, useState } from 'react'
import type { Section } from '../../config/careerFields'
import type { CareerDraft, CareerImportResult } from '../../domain/career'
import { importCareerMarkdown } from '../../services/career'
import { blankEntry, withEmptyRows, type Entry } from './careerDraft'

/** 입력 중인 초안과 저장되지 않은 변경 여부를 관리한다. */
export function useCareerDraft(initial: () => CareerDraft) {
  const [draft, setDraft] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const edit = (change: (current: CareerDraft) => CareerDraft) => {
    setDirty(true)
    setDraft(change)
  }

  return {
    draft, dirty,
    markSaved: () => setDirty(false),
    update(group: Section, id: string, field: string, value: string) {
      edit(current => ({ ...current, entries: { ...current.entries,
        [group]: current.entries[group]?.map(row => row.id === id ? { ...row, values: { ...row.values, [field]: value } } : row) } }))
    },
    add(group: Section) {
      edit(current => ({ ...current, entries: { ...current.entries, [group]: [...current.entries[group] ?? [], blankEntry()] } }))
    },
    remove(group: Section, id: string) {
      edit(current => ({ ...current, entries: { ...current.entries, [group]: current.entries[group]?.filter(row => row.id !== id) } }))
    },
    /** 지운 행을 원래 자리에 되돌린다. */
    restore(group: Section, row: Entry, index: number) {
      edit(current => {
        const rows = [...current.entries[group] ?? []]
        rows.splice(Math.min(index, rows.length), 0, row)
        return { ...current, entries: { ...current.entries, [group]: rows } }
      })
    },
    /** 업로드한 md 내용으로 입력창 전체를 바꾼다. */
    replaceWithImport(result: CareerImportResult) {
      edit(current => ({ ...current, ...result, entries: withEmptyRows(result.entries) }))
    },
  }
}

export type CareerImportOutcome =
  | { status: 'done'; result: CareerImportResult }
  | { status: 'failed'; error: unknown }
  | { status: 'stale' }

/** 화면이 사라진 뒤 끝난 가져오기 결과는 반영하지 않는다. */
export function useCareerImport() {
  const latest = useRef(0)
  useEffect(() => () => { latest.current += 1 }, [])
  return useCallback(async (file: File): Promise<CareerImportOutcome> => {
    const request = ++latest.current
    try {
      const result = await importCareerMarkdown(file)
      return request === latest.current ? { status: 'done', result } : { status: 'stale' }
    } catch (error) {
      return request === latest.current ? { status: 'failed', error } : { status: 'stale' }
    }
  }, [])
}
