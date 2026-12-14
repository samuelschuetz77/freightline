import { useEffect, useMemo, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useCities } from '../hooks/queries'
import { useNow } from '../hooks/useNow'
import { formatDuration, formatMiles, formatTime } from '../lib/format'
import { averageMph, describeLocation, liveProgress, routeTowns } from '../lib/tracking'
import type { Load } from '../lib/types'
import { ProgressBar } from './ProgressBar'

/**
 * Live progress for a truck, shown on board cards, in lists and in the load inspector. The server never stores
 * progress: it stores when the trip started and how long it takes, and everything here (percent, miles left,
 * "near Ephraim", the countdown) is calculated from that. The map uses the same calculation, so the bar and the
 * truck on the map always agree, and a screen that was disconnected is correct again the moment it reloads.
 */
export function TruckProgress({ load, compact = false }: { load: Load; compact?: boolean }) {
  const now = useNow(1000)
  const queryClient = useQueryClient()
  const cities = useCities().data

  const { progress, percent, milesLeft, secondsLeft, delivered, arrived } = liveProgress(load, now)
  const towns = useMemo(() => (cities && !compact ? routeTowns(load, cities) : []), [cities, compact, load])
  const location = cities ? describeLocation(load, progress, cities) : null
  const mph = averageMph(load)

  // When the bar reaches 100% the server's background service is about to mark the load Delivered. Look again.
  const refetched = useRef(false)
  useEffect(() => {
    if (!arrived || refetched.current) return
    refetched.current = true
    const id = window.setTimeout(() => void queryClient.invalidateQueries(), 1500)
    return () => window.clearTimeout(id)
  }, [arrived, queryClient])

  if (load.status !== 'InTransit' && !delivered) return null

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="min-w-0 truncate text-ink-2">
          <span className="font-semibold tabular-nums text-ink">{delivered ? 'Delivered' : arrived ? 'Arriving' : `${percent}%`}</span>
          {location && !delivered && <> · {location}</>}
        </span>
        <span className="shrink-0 tabular-nums text-ink-2">
          {delivered ? load.deliveredAt && `Arrived ${formatTime(load.deliveredAt)}` : `${formatMiles(milesLeft)} left`}
        </span>
      </div>

      <div className="relative">
        <ProgressBar value={percent} label={`Trip progress for ${load.title}`} tone={delivered ? 'good' : 'accent'} />
        {/* A tick for each town the route passes, so you can see the truck go by them. */}
        {towns.map((town) => (
          <span
            key={town.name}
            title={town.name}
            aria-hidden
            className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-surface/80"
            style={{ left: `${town.at * 100}%` }}
          />
        ))}
      </div>

      {!compact && (
        <div className="flex items-start justify-between gap-3 text-xs text-ink-3">
          <span>{load.originCity}</span>
          {towns.length > 0 && <span className="hidden min-w-0 truncate text-center sm:block">{towns.map((t) => t.name).join(' · ')}</span>}
          <span className="text-right">{load.destinationCity}</span>
        </div>
      )}

      {!compact && !delivered && load.etaAt && (
        <p className="text-xs tabular-nums text-ink-2">
          Arrives {formatTime(load.etaAt)} · {formatDuration(secondsLeft)} to go
          {mph !== null && <> · about {mph} mph</>}
        </p>
      )}
    </div>
  )
}
