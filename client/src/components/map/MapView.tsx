import { lazy, Suspense, type ReactNode } from 'react'
import type { FreightMapProps } from './FreightMap'

// The map library is large, so it is downloaded only when a map is first shown.
const FreightMap = lazy(() => import('./FreightMap'))

interface MapViewProps extends FreightMapProps {
  className?: string
  /** Panels that float over the map (a list, a legend, an empty message). */
  children?: ReactNode
}

/** A rounded frame holding the live map, with room for floating panels on top of it. */
export function MapView({ className = '', children, ...map }: MapViewProps) {
  return (
    <div className={`relative isolate overflow-hidden rounded-3xl border border-line bg-fill ${className}`}>
      <Suspense fallback={<div role="status" aria-label="Loading the map" className="h-full w-full animate-pulse bg-fill" />}>
        <FreightMap {...map} />
      </Suspense>
      {children}
    </div>
  )
}
