import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError, maestroGet } from '../api'

export { maestroGet, maestroPost, ApiError } from '../api'

export interface MaestroState<T> {
  data: T | null
  error: ApiError | null
  loading: boolean
  /** Fetch again with the same action and params. */
  reload: () => void
}

/**
 * Load one Maestro action. Refetches when `action` or the *contents* of `params` change
 * (keyed by JSON, so an inline `{}` does not refetch every render). A response that
 * arrives after a newer request started is dropped. Pass `action = null` to skip.
 *
 * Session loss is handled globally: the call announces it and the login gate takes over.
 */
export function useMaestro<T = unknown>(action: string | null, params: Record<string, string> = {}): MaestroState<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState<boolean>(!!action)
  const [attempt, setAttempt] = useState(0)
  const seq = useRef(0)

  const paramsKey = JSON.stringify(params)
  // Drop the previous answer when the request itself changes (not on reload()).
  const key = `${action ?? ''}|${paramsKey}`
  const lastKey = useRef(key)

  useEffect(() => {
    if (!action) {
      setLoading(false)
      return
    }
    const mine = ++seq.current
    if (lastKey.current !== key) {
      lastKey.current = key
      setData(null)
    }
    setLoading(true)
    setError(null)
    maestroGet<T>(action, JSON.parse(paramsKey) as Record<string, string>)
      .then(result => {
        if (mine !== seq.current) return
        setData(result)
        setLoading(false)
      })
      .catch((e: unknown) => {
        if (mine !== seq.current) return
        setError(e instanceof ApiError ? e : new ApiError(e instanceof Error ? e.message : 'Request failed.'))
        setLoading(false)
      })
    return () => {
      // Invalidate on unmount or before the next run.
      if (mine === seq.current) seq.current++
    }
    // `key` is derived from action + paramsKey.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, paramsKey, attempt])

  const reload = useCallback(() => setAttempt(n => n + 1), [])

  return { data, error, loading, reload }
}

export default useMaestro
