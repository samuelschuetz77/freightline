const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const moneyExact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })

/** $1,850 */
export const formatMoney = (value: number) => money.format(value)

/** $1,850.50, for bids where cents matter. */
export const formatMoneyExact = (value: number) => moneyExact.format(value)

export const formatWeight = (lbs: number) => `${lbs.toLocaleString('en-US')} lbs`

export const formatMiles = (miles: number) => `${miles.toLocaleString('en-US')} mi`

/**
 * Dec 14, 2026. A date-only value like "2026-12-14" (a contract's start date) is shown as that calendar day.
 * Parsing it directly would treat it as midnight UTC and show the day before in US time zones.
 */
export function formatDate(iso: string) {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const date = dateOnly ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3])) : new Date(iso)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Dec 14, 3:30 PM */
export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** 3:30 PM */
export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second: '2-digit' })
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** "2m 05s" or "1h 12m", for the time left on a trip. */
export function formatDuration(totalSeconds: number) {
  const s = Math.max(0, Math.round(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`
  return `${sec}s`
}

/** "Denver, CO" */
export const cityLabel = (city: string, state: string) => `${city}, ${state}`

/** An ISO UTC string as the value of a <input type="datetime-local"> (local time, no seconds). */
export function toLocalInput(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The value of a datetime-local input (local time) as an ISO UTC string for the API. */
export const fromLocalInput = (value: string) => new Date(value).toISOString()

/** Today plus `days`, at 9:00 AM local, as a datetime-local value. A sensible default for new loads. */
export function defaultLocalInput(daysFromNow: number) {
  const d = new Date()
  d.setDate(d.getDate() + daysFromNow)
  d.setHours(9, 0, 0, 0)
  return toLocalInput(d.toISOString())
}
