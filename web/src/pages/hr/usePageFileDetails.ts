import { useEffect, useRef, useState } from 'react'
import { USE_MOCK_AUTH } from '../../config/api'
import { fileState, type ProfileFile } from '../../domain/profileFiles'
import { getProfileFile } from '../../services/files'

function needsDetail(file: ProfileFile) {
  const state = fileState(file)
  return !USE_MOCK_AUTH && (state === 'hrReview' || state === 'failed')
}

export type FileDetail = { file: ProfileFile | null; error?: never } | { file?: never; error: true }

/** 요청과 결과는 현재 페이지와 목록 응답에만 속한다. 선택한 행도 같은 상세 응답을 공유한다. */
export function usePageFileDetails(items: ProfileFile[], selectedId: string | undefined) {
  const batch = useRef<{ request: (id: string) => void; retry: (id: string) => void } | null>(null)
  const [result, setResult] = useState<{ items: ProfileFile[]; details: Map<string, FileDetail> }>()

  useEffect(() => {
    const controller = new AbortController()
    const requested = new Set<string>()
    const failed = new Set<string>()
    const settle = (id: string, detail: FileDetail) => {
      if (controller.signal.aborted) return
      setResult(previous => {
        if (controller.signal.aborted) return previous
        const details = new Map(previous?.items === items ? previous.details : undefined)
        return { items, details: details.set(id, detail) }
      })
    }
    const request = (id: string) => {
      if (requested.has(id)) return
      requested.add(id)
      void getProfileFile(id, controller.signal).then(
        file => settle(id, { file }),
        () => {
          failed.add(id)
          settle(id, { error: true })
        },
      )
    }

    batch.current = {
      request,
      retry(id) {
        if (!failed.delete(id)) return
        setResult(previous => {
          if (previous?.items !== items || !previous.details.get(id)?.error) return previous
          const details = new Map(previous.details)
          details.delete(id)
          return { items, details }
        })
        requested.delete(id)
        request(id)
      },
    }
    for (const file of items) if (needsDetail(file)) request(file.id)
    return () => {
      controller.abort()
      batch.current = null
    }
  }, [items])

  useEffect(() => {
    if (selectedId) batch.current?.request(selectedId)
  }, [items, selectedId])

  const details = result?.items === items ? result.details : undefined
  return {
    details,
    loading: items.some(file => !details?.has(file.id) && (selectedId === file.id || needsDetail(file))),
    retryDetail: (id: string) => batch.current?.retry(id),
  }
}
