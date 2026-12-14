import type { City, Load } from './types'

const EARTH_MILES = 3958.8
const NEAR_TOWN_MILES = 4

/** Straight-line miles between two points. */
export function milesBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const rad = (d: number) => (d * Math.PI) / 180
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2
  return 2 * EARTH_MILES * Math.asin(Math.sqrt(h))
}

/** Where the truck is, `progress` (0 to 1) of the way along the line from origin to destination. */
export function positionAt(load: Load, progress: number) {
  return {
    lat: load.originLat + (load.destinationLat - load.originLat) * progress,
    lng: load.originLng + (load.destinationLng - load.originLng) * progress,
  }
}

/**
 * The average speed this trip implies, or null when it is not a believable truck speed (a dispatcher can set any
 * drive time, and a 2-minute trip across the country should not claim to go 13,000 mph).
 */
export function averageMph(load: Load): number | null {
  if (!load.tripDurationSeconds) return null
  const mph = load.distanceMiles / (load.tripDurationSeconds / 3600)
  return mph >= 5 && mph <= 90 ? Math.round(mph) : null
}

/** A plain-English line for where the truck is right now, from its progress and the list of known towns. */
export function describeLocation(load: Load, progress: number, cities: City[]): string {
  if (load.status === 'Delivered') return `Delivered in ${load.destinationCity}`
  if (progress <= 0.03) return `Leaving ${load.originCity}`
  if (progress >= 0.97) return `Arriving in ${load.destinationCity}`

  // "Near" means close compared with the length of the trip: a few miles on a long haul, but only a mile or so on
  // an 8-mile local run, so the truck is not "near Manti" when it is halfway to Ephraim.
  const nearMiles = Math.min(NEAR_TOWN_MILES, Math.max(1.5, load.distanceMiles * 0.15))
  const { lat, lng } = positionAt(load, progress)
  let nearest: { city: City; miles: number } | null = null
  for (const city of cities) {
    const miles = milesBetween(lat, lng, city.lat, city.lng)
    if (miles <= nearMiles && (!nearest || miles < nearest.miles)) nearest = { city, miles }
  }
  return nearest ? `Near ${nearest.city.name}` : `On the road to ${load.destinationCity}`
}

export interface RouteTown {
  name: string
  /** How far along the route the town is, 0 to 1. */
  at: number
}

/** The towns the route passes close to, in order, for the dots on the route strip. */
export function routeTowns(load: Load, cities: City[]): RouteTown[] {
  const toXY = (lat: number, lng: number) => ({
    x: (lng - load.originLng) * Math.cos((load.originLat * Math.PI) / 180) * 69.17,
    y: (lat - load.originLat) * 69,
  })
  const end = toXY(load.destinationLat, load.destinationLng)
  const lengthSquared = end.x ** 2 + end.y ** 2
  if (lengthSquared === 0) return []

  return cities
    .map((city) => {
      const p = toXY(city.lat, city.lng)
      const at = (p.x * end.x + p.y * end.y) / lengthSquared
      const off = Math.abs(p.x * end.y - p.y * end.x) / Math.sqrt(lengthSquared)
      return { name: city.name, at, off }
    })
    .filter((t) => t.at > 0.08 && t.at < 0.92 && t.off <= NEAR_TOWN_MILES)
    .sort((a, b) => a.at - b.at)
    .slice(0, 5)
    .map(({ name, at }) => ({ name, at }))
}

// ---- live progress ------------------------------------------------------------------------------------

// When this browser first saw each load object. A refetch that changes the load produces a new object, so the
// anchor moves with the server's numbers and a wrong clock on this computer can't skew the progress.
const firstSeen = new WeakMap<Load, number>()

export interface TripProgress {
  /** 0 to 1. */
  progress: number
  percent: number
  milesLeft: number
  secondsLeft: number
  delivered: boolean
  /** The timer ran out but the server has not marked the load Delivered yet. */
  arrived: boolean
}

/**
 * How far along a trip is at `now`. The server never stores progress: it sends how many seconds of the trip were
 * done when it answered, and the browser counts forward from there. The progress bar and the map both use this,
 * so they always agree.
 */
export function liveProgress(load: Load, now: number): TripProgress {
  let seenAt = firstSeen.get(load)
  if (seenAt === undefined) {
    seenAt = Date.now()
    firstSeen.set(load, seenAt)
  }
  const total = load.tripDurationSeconds ?? 0
  const delivered = load.status === 'Delivered'
  const moving = load.status === 'InTransit'
  const elapsed = delivered ? total : moving ? Math.min(total, load.elapsedSeconds + Math.max(0, now - seenAt) / 1000) : 0
  const progress = delivered ? 1 : total > 0 ? elapsed / total : 0
  return {
    progress,
    percent: Math.round(progress * 100),
    milesLeft: delivered ? 0 : Math.round(load.distanceMiles * (1 - progress)),
    secondsLeft: Math.max(0, total - elapsed),
    delivered,
    arrived: moving && total > 0 && elapsed >= total,
  }
}

// ---- route geometry -----------------------------------------------------------------------------------

/** A point as [longitude, latitude], the order maps use. */
export type LngLat = [number, number]

/** Cuts a route at `t` (0 to 1) of its length: the part already driven, the part still ahead, and the cut point. */
export function splitRoute(line: LngLat[], t: number): { done: LngLat[]; todo: LngLat[]; at: LngLat } {
  if (line.length < 2) return { done: line, todo: line, at: line[0] }
  if (t <= 0) return { done: [line[0]], todo: line, at: line[0] }
  if (t >= 1) return { done: line, todo: [line[line.length - 1]], at: line[line.length - 1] }

  const lengths: number[] = []
  let total = 0
  for (let i = 1; i < line.length; i++) {
    const length = milesBetween(line[i - 1][1], line[i - 1][0], line[i][1], line[i][0])
    lengths.push(length)
    total += length
  }

  let target = total * t
  for (let i = 0; i < lengths.length; i++) {
    if (target <= lengths[i] || i === lengths.length - 1) {
      const f = lengths[i] === 0 ? 0 : Math.min(1, target / lengths[i])
      const a = line[i]
      const b = line[i + 1]
      const at: LngLat = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
      return { done: [...line.slice(0, i + 1), at], todo: [at, ...line.slice(i + 1)], at }
    }
    target -= lengths[i]
  }
  return { done: line, todo: [line[line.length - 1]], at: line[line.length - 1] }
}
