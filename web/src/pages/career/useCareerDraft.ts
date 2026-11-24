import { useCallback, useEffect, useRef, useState } from 'react'
import type { Section } from '../../config/careerFields'
import type { CareerDraft, CareerImportIssue, CareerImportResult } from '../../domain/career'
import { importCareerMarkdown } from '../../services/career'
import { blankEntry, withEmptyRows } from './careerDraft'

/** 입력 중인 초안과 저장되지 않은 변경 여부를 관리한다. */
export function useCareerDraft(initial: () => CareerDraft) {
  const [draft, setDraft] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const edit = (change: (current: CareerDraft) => CareerDraft) => {
    setDirty(true)
    setDraft(change)
  }
  const matches = (group: Section, id: string) => (row: { group: Section; id: string }) => row.group === group && row.id === id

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
      edit(current => ({ ...current,
        entries: { ...current.entries, [group]: current.entries[group]?.filter(row => row.id !== id) },
        issues: current.issues?.filter(issue => issue.group !== group || issue.entryId !== id),
        duplicateRows: current.duplicateRows?.filter(row => !matches(group, id)(row)),
      }))
    },
    /** 확인을 마친 뒤 남은 확인 필요 항목 수를 돌려준다. */
    confirm(group: Section, id: string, field: string) {
      const resolved = (issue: CareerImportIssue) => issue.group === group && issue.entryId === id && issue.field === field
      edit(current => ({ ...current, issues: current.issues?.filter(issue => !resolved(issue)) }))
      return draft.issues?.filter(issue => !resolved(issue)).length ?? 0
    },
    toggleDeleted(group: Section, id: string) {
      edit(current => ({ ...current, deletedRows: current.deletedRows.some(matches(group, id))
        ? current.deletedRows.filter(row => !matches(group, id)(row)) : [...current.deletedRows, { group, id }] }))
    },
    /** 업로드한 템플릿 내용으로 입력을 바꾸고, 등록 경력 삭제 선택은 유지한다. */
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
export function useCareerImport(userId: string) {
  const latest = useRef(0)
  useEffect(() => () => { latest.current += 1 }, [])
  return useCallback(async (file: File): Promise<CareerImportOutcome> => {
    const request = ++latest.current
    try {
      const result = await importCareerMarkdown(userId, file)
      return request === latest.current ? { status: 'done', result } : { status: 'stale' }
    } catch (error) {
      return request === latest.current ? { status: 'failed', error } : { status: 'stale' }
    }
  }, [userId])
}
