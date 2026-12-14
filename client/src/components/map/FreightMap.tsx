import { useEffect, useMemo, useRef, useState } from 'react'
import { LngLatBounds, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type PaddingOptions } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Feature, FeatureCollection } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useTheme, type Theme } from '../../context/ThemeContext'
import { useNow } from '../../hooks/useNow'
import { useRoutes } from '../../hooks/useRoutes'
import { cityLabel } from '../../lib/format'
import { liveProgress, splitRoute, type LngLat } from '../../lib/tracking'
import type { Load } from '../../lib/types'

// MapLibre draws its tiles in a web worker. It looks for the worker file next to itself, which a bundler moves,
// so hand it the address the bundler gives the worker instead.
setWorkerUrl(workerUrl)

// Free vector basemaps from OpenFreeMap (OpenStreetMap data). No key or account, one style per theme.
const BASEMAP: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

const LINES = 'fl-lines'
const STOPS = 'fl-stops'
const USA: [[number, number], [number, number]] = [[-124.5, 25], [-67, 49.2]]

const TRUCK_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>'

export interface FreightMapProps {
  /** Every load to draw. A load In Transit also gets a moving truck. */
  loads: Load[]
  /** The load to highlight and zoom to. The others fade back. */
  selectedId?: number | null
  onSelect?: (loadId: number) => void
  /** Space (px) to keep clear around the routes, for panels that float over the map. */
  padding?: number | PaddingOptions
}

type LineKind = 'idle' | 'todo' | 'done'
type Collection = FeatureCollection

interface Scene {
  lines: Collection
  stops: Collection
  trucks: { id: number; title: string; at: LngLat; selected: boolean; dim: boolean }[]
  pins: { key: string; at: LngLat; label: string; end: boolean; above: boolean }[]
}

const line = (id: number, kind: LineKind, dim: boolean, coordinates: LngLat[]): Feature => ({
  type: 'Feature',
  properties: { id, kind, dim },
  geometry: { type: 'LineString', coordinates },
})

const stop = (id: number, active: boolean, dim: boolean, coordinates: LngLat): Feature => ({
  type: 'Feature',
  properties: { id, active, dim },
  geometry: { type: 'Point', coordinates },
})

/** Turns the loads into what the map draws right now: route lines, town dots, trucks and the two name labels. */
function buildScene(loads: Load[], routes: Map<number, LngLat[]>, selectedId: number | null, now: number): Scene {
  const scene: Scene = { lines: { type: 'FeatureCollection', features: [] }, stops: { type: 'FeatureCollection', features: [] }, trucks: [], pins: [] }

  for (const load of loads) {
    const route = routes.get(load.id)
    if (!route) continue
    const selected = load.id === selectedId
    const dim = selectedId !== null && !selected
    const start = route[0]
    const end = route[route.length - 1]

    if (load.status === 'InTransit') {
      const { done, todo, at } = splitRoute(route, liveProgress(load, now).progress)
      if (dim) scene.lines.features.push(line(load.id, 'idle', true, route))
      else scene.lines.features.push(line(load.id, 'todo', false, todo), line(load.id, 'done', false, done))
      scene.trucks.push({ id: load.id, title: load.title, at, selected, dim })
    } else {
      scene.lines.features.push(line(load.id, selected ? 'done' : 'idle', dim, route))
    }

    const active = !dim && (selected || load.status === 'InTransit')
    scene.stops.features.push(stop(load.id, active, dim, start), stop(load.id, active, dim, end))

    if (selected) {
      // The more northern town gets its name above its dot and the other below, so the two labels never sit on the line.
      const startIsNorth = start[1] >= end[1]
      scene.pins.push(
        { key: `${load.id}-from`, at: start, label: cityLabel(load.originCity, load.originState), end: false, above: startIsNorth },
        { key: `${load.id}-to`, at: end, label: cityLabel(load.destinationCity, load.destinationState), end: true, above: !startIsNorth },
      )
    }
  }
  return scene
}

const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

/** Adds the app's own layers on top of a freshly loaded basemap, in the current theme's colors. */
function addLayers(map: MapLibreMap) {
  if (map.getSource(LINES)) return
  const accent = token('--accent')
  const quiet = token('--ink-2')
  const surface = token('--surface')
  const empty: Collection = { type: 'FeatureCollection', features: [] }
  const round = { 'line-cap': 'round', 'line-join': 'round' } as const
  const active = ['in', ['get', 'kind'], ['literal', ['todo', 'done']]] as const

  map.addSource(LINES, { type: 'geojson', data: empty })
  map.addSource(STOPS, { type: 'geojson', data: empty })

  map.addLayer({
    id: 'fl-idle',
    type: 'line',
    source: LINES,
    filter: ['==', ['get', 'kind'], 'idle'],
    layout: round,
    paint: { 'line-color': quiet, 'line-width': 2.5, 'line-opacity': ['case', ['get', 'dim'], 0.25, 0.8] },
  })
  map.addLayer({
    id: 'fl-casing',
    type: 'line',
    source: LINES,
    filter: [...active] as never,
    layout: round,
    paint: { 'line-color': surface, 'line-width': 7.5, 'line-opacity': 0.9 },
  })
  map.addLayer({
    id: 'fl-todo',
    type: 'line',
    source: LINES,
    filter: ['==', ['get', 'kind'], 'todo'],
    layout: round,
    paint: { 'line-color': accent, 'line-width': 4, 'line-opacity': 0.28 },
  })
  map.addLayer({
    id: 'fl-done',
    type: 'line',
    source: LINES,
    filter: ['==', ['get', 'kind'], 'done'],
    layout: round,
    paint: { 'line-color': accent, 'line-width': 4 },
  })
  // A wide invisible copy of every route, so a thin line is still easy to click.
  map.addLayer({ id: 'fl-hit', type: 'line', source: LINES, layout: round, paint: { 'line-color': '#000', 'line-width': 18, 'line-opacity': 0 } })
  map.addLayer({
    id: 'fl-stops',
    type: 'circle',
    source: STOPS,
    paint: {
      'circle-radius': ['case', ['get', 'active'], 4.5, 3.5],
      'circle-color': surface,
      'circle-stroke-width': 2,
      'circle-stroke-color': ['case', ['get', 'active'], accent, quiet],
      'circle-opacity': ['case', ['get', 'dim'], 0.35, 1],
      'circle-stroke-opacity': ['case', ['get', 'dim'], 0.35, 1],
    },
  })
}

function draw(map: MapLibreMap, scene: Scene) {
  ;(map.getSource(LINES) as GeoJSONSource | undefined)?.setData(scene.lines)
  ;(map.getSource(STOPS) as GeoJSONSource | undefined)?.setData(scene.stops)
}

/**
 * The live map. It draws each load's road route on a real basemap, moves a truck along every route that is
 * In Transit (from the same clock the progress bars use), and highlights the selected load.
 */
export default function FreightMap({ loads, selectedId = null, onSelect, padding = 56 }: FreightMapProps) {
  const { theme } = useTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const truckMarkers = useRef(new Map<number, Marker>())
  const pinMarkers = useRef(new Map<string, Marker>())
  const [failed, setFailed] = useState(false)

  const routes = useRoutes(loads)
  const moving = loads.some((l) => l.status === 'InTransit')
  const now = useNow(moving ? 1000 : 60_000)
  const scene = useMemo(() => buildScene(loads, routes, selectedId, now), [loads, routes, selectedId, now])

  // The newest values, for the map's own event handlers (which are attached once).
  const sceneRef = useRef(scene)
  sceneRef.current = scene
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const themeRef = useRef(theme)

  // Create the map once, and remove it (and its WebGL context) when the component goes away.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container,
        style: BASEMAP[themeRef.current],
        bounds: USA,
        fitBoundsOptions: { padding: 24 },
        attributionControl: { compact: true },
        cooperativeGestures: true, // the page scrolls normally; Ctrl + scroll (or two fingers) zooms the map
        dragRotate: false,
        pitchWithRotate: false,
        maxZoom: 15,
      })
    } catch {
      setFailed(true) // no WebGL in this browser
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')

    // The credit line starts open and covers a small map. Fold it into its (i) button; one click opens it again.
    map.once('load', () => {
      const credit = container.querySelector('.maplibregl-ctrl-attrib')
      credit?.classList.remove('maplibregl-compact-show')
      credit?.removeAttribute('open')
    })

    // Runs for the first basemap and again after every theme change, which replaces the whole style.
    map.on('style.load', () => {
      addLayers(map)
      draw(map, sceneRef.current)
    })
    map.on('click', 'fl-hit', (event) => {
      const id = event.features?.[0]?.properties?.id
      if (typeof id === 'number') onSelectRef.current?.(id)
    })
    map.on('mouseenter', 'fl-hit', () => {
      if (onSelectRef.current) map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'fl-hit', () => {
      map.getCanvas().style.cursor = ''
    })

    const trucks = truckMarkers.current
    const pins = pinMarkers.current
    return () => {
      trucks.clear()
      pins.clear()
      mapRef.current = null
      map.remove()
    }
  }, [])

  // Swap the basemap when the theme changes.
  useEffect(() => {
    if (themeRef.current === theme) return
    themeRef.current = theme
    mapRef.current?.setStyle(BASEMAP[theme])
  }, [theme])

  // Redraw whenever the loads, the selection or the clock change.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    draw(map, scene)

    const trucks = truckMarkers.current
    const seen = new Set<number>()
    for (const truck of scene.trucks) {
      seen.add(truck.id)
      let marker = trucks.get(truck.id)
      if (!marker) {
        const element = document.createElement('button')
        element.type = 'button'
        element.innerHTML = TRUCK_SVG
        element.addEventListener('click', (event) => {
          event.stopPropagation()
          onSelectRef.current?.(truck.id)
        })
        marker = new Marker({ element }).setLngLat(truck.at).addTo(map)
        trucks.set(truck.id, marker)
      }
      const element = marker.getElement()
      element.className = `fl-truck${truck.selected ? ' is-selected' : ''}${truck.dim ? ' is-dim' : ''}`
      element.style.zIndex = truck.selected ? '3' : '2'
      element.setAttribute('aria-label', `Truck: ${truck.title}`)
      element.title = truck.title
      marker.setLngLat(truck.at)
    }
    for (const [id, marker] of trucks) {
      if (!seen.has(id)) {
        marker.remove()
        trucks.delete(id)
      }
    }

    const pins = pinMarkers.current
    const wanted = new Set(scene.pins.map((p) => p.key))
    for (const [key, marker] of pins) {
      if (!wanted.has(key)) {
        marker.remove()
        pins.delete(key)
      }
    }
    for (const pin of scene.pins) {
      if (pins.has(pin.key)) continue
      const element = document.createElement('div')
      element.className = `fl-pin${pin.end ? ' is-end' : ''}`
      element.append(document.createElement('i'), pin.label)
      pins.set(pin.key, new Marker({ element, anchor: pin.above ? 'bottom' : 'top', offset: [0, pin.above ? -10 : 10] }).setLngLat(pin.at).addTo(map))
    }
  }, [scene])

  // Frame the routes: the selected one if there is one, otherwise all of them. Only when that set changes,
  // so the map doesn't jump while someone is looking around.
  const focus = useMemo(() => {
    const chosen = selectedId !== null ? loads.filter((l) => l.id === selectedId) : []
    return chosen.length > 0 ? chosen : loads
  }, [loads, selectedId])
  const focusKey = focus.map((l) => l.id).join(',')
  const routesReady = focus.every((l) => (routes.get(l.id)?.length ?? 0) > 2)
  const paddingKey = JSON.stringify(padding)
  const framed = useRef(false)

  useEffect(() => {
    const map = mapRef.current
    if (!map || focus.length === 0) return
    const bounds = new LngLatBounds()
    for (const load of focus) {
      for (const point of routes.get(load.id) ?? []) bounds.extend(point)
    }
    if (bounds.isEmpty()) return
    map.fitBounds(bounds, { padding: JSON.parse(paddingKey) as number | PaddingOptions, maxZoom: 12, duration: framed.current ? 650 : 0 })
    framed.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, routesReady, paddingKey])

  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-fill px-6 text-center text-sm text-ink-2">
        The map needs WebGL, which this browser has turned off. Everything else still works.
      </div>
    )
  }

  return <div ref={containerRef} className="h-full w-full" role="application" aria-label="Map of load routes and trucks" />
}
