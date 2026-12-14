import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

const PARAM = 'load'

/**
 * Which load is open in the inspector, kept in the URL as `?load=12`. That makes an open load a link you can
 * share or refresh, lets the browser's Back button close it, and lets any page open one without leaving.
 */
export function useLoadInspector() {
  const [params, setParams] = useSearchParams()
  const raw = params.get(PARAM)
  const openId = raw && /^\d+$/.test(raw) ? Number(raw) : null

  const open = useCallback(
    (id: number) =>
      setParams((current) => {
        const next = new URLSearchParams(current)
        next.set(PARAM, String(id))
        return next
      }),
    [setParams],
  )

  const close = useCallback(
    () =>
      setParams((current) => {
        const next = new URLSearchParams(current)
        next.delete(PARAM)
        return next
      }),
    [setParams],
  )

  /** The `search` string for a link that opens `id` on the current page. */
  const hrefFor = useCallback(
    (id: number) => {
      const next = new URLSearchParams(params)
      next.set(PARAM, String(id))
      return `?${next.toString()}`
    },
    [params],
  )

  return { openId, open, close, hrefFor }
}
