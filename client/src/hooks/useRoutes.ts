import { useQueries } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { LngLat } from '../lib/tracking'
import type { Load } from '../lib/types'

/**
 * Road geometry for the map. A load only knows its two towns, so the line a truck follows comes from OSRM's public
 * demo router (OpenStreetMap data, no key). Each pair of towns is asked for once, one request at a time, and
 * remembered in the browser. If the router can't be reached the map draws a straight line instead.
 */
const ROUTER = 'https://router.project-osrm.org/route/v1/driving'
const STORAGE_PREFIX = 'freightline.route.'
const RETRY_AFTER_MS = 60_000

const memory = new Map<string, LngLat[]>()
const failedAt = new Map<string, number>()
let queue: Promise<unknown> = Promise.resolve()

const round = (n: number) => n.toFixed(4)

/** One key per pair of towns, so every load on the same lane shares one request. */
export const routeKey = (load: Load) =>
  `${round(load.originLng)},${round(load.originLat)};${round(load.destinationLng)},${round(load.destinationLat)}`

export const straightLine = (load: Load): LngLat[] => [
  [load.originLng, load.originLat],
  [load.destinationLng, load.destinationLat],
]

function readStored(key: string): LngLat[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key)
    return raw ? (JSON.parse(raw) as LngLat[]) : null
  } catch {
    return null
  }
}

async function fetchRoute(key: string): Promise<LngLat[] | null> {
  const known = memory.get(key) ?? readStored(key)
  if (known) {
    memory.set(key, known)
    return known
  }
  if (Date.now() - (failedAt.get(key) ?? 0) < RETRY_AFTER_MS) return null

  const run = async (): Promise<LngLat[] | null> => {
    try {
      const response = await fetch(`${ROUTER}/${key}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw new Error(String(response.status))
      const body = (await response.json()) as { routes?: { geometry: { coordinates: LngLat[] } }[] }
      const line = body.routes?.[0]?.geometry.coordinates
      if (!line || line.length < 2) throw new Error('empty route')
      memory.set(key, line)
      try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(line))
      } catch {
        // Storage is full or blocked. The route is still kept for this visit.
      }
      return line
    } catch {
      failedAt.set(key, Date.now())
      return null
    }
  }

  // One request at a time: the demo router asks for gentle use.
  const result = queue.then(run, run)
  queue = result
  return result
}

/** The line to draw for each load, by load id: the road when it is known, a straight line until then. */
export function useRoutes(loads: Load[]): Map<number, LngLat[]> {
  const keys = useMemo(() => [...new Set(loads.map(routeKey))], [loads])

  const results = useQueries({
    queries: keys.map((key) => ({
      queryKey: ['route', key] as const,
      queryFn: () => fetchRoute(key),
      staleTime: Infinity,
      gcTime: Infinity,
      retry: false,
    })),
    combine: (all) => all.map((r) => r.data ?? null),
  })

  return useMemo(() => {
    const byKey = new Map(keys.map((key, i) => [key, results[i]]))
    return new Map(loads.map((load) => [load.id, byKey.get(routeKey(load)) ?? straightLine(load)]))
  }, [keys, loads, results])
}
