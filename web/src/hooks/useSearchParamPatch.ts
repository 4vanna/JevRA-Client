import { useSearchParams } from 'react-router-dom'

type ParamPatch = Record<string, string | null>

export function patchSearchParams(previous: URLSearchParams, values: ParamPatch) {
  const next = new URLSearchParams(previous)
  for (const [key, value] of Object.entries(values)) {
    if (value === null) next.delete(key)
    else next.set(key, value)
  }
  return next
}

export function useSearchParamPatch() {
  const [params, setParams] = useSearchParams()

  function patch(values: ParamPatch, history: 'push' | 'replace') {
    setParams(previous => patchSearchParams(previous, values), { replace: history === 'replace' })
  }

  return [params, patch] as const
}
