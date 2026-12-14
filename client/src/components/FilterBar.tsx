import { PRIORITIES, STATUSES, STATUS_LABEL } from '../lib/meta'
import type { Load, LoadPriority, LoadStatus } from '../lib/types'
import { Button } from './Button'
import { SearchInput } from './SearchInput'

/** What the board is currently filtered by. All four values live in the URL, so a refresh keeps them. */
export interface BoardFilters {
  status: LoadStatus | ''
  priority: LoadPriority | ''
  /** A driver id, as a string (it comes from the URL). */
  driver: string
  q: string
}

export interface DriverOption {
  id: number
  label: string
}

export const hasActiveFilters = (f: BoardFilters) => Object.values(f).some((v) => v !== '')

/** Reads the filters out of the URL, ignoring any value that isn't a real status or priority. */
export function readFilters(params: URLSearchParams): BoardFilters {
  const status = params.get('status') ?? ''
  const priority = params.get('priority') ?? ''
  return {
    status: (STATUSES as string[]).includes(status) ? (status as LoadStatus) : '',
    priority: (PRIORITIES as string[]).includes(priority) ? (priority as LoadPriority) : '',
    driver: params.get('driver') ?? '',
    q: params.get('q') ?? '',
  }
}

/** Keeps only the loads that match every active filter. */
export function filterLoads(loads: Load[], f: BoardFilters): Load[] {
  const q = f.q.trim().toLowerCase()
  return loads.filter((l) => {
    if (f.status && l.status !== f.status) return false
    if (f.priority && l.priority !== f.priority) return false
    if (f.driver && String(l.driver?.id ?? '') !== f.driver) return false
    if (q) {
      const haystack = [l.originCity, l.originState, l.destinationCity, l.destinationState, l.title, l.commodity]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}

/** The distinct drivers that appear on these loads, for the driver filter. */
export function driverOptions(loads: Load[]): DriverOption[] {
  const seen = new Map<number, DriverOption>()
  for (const l of loads) {
    if (l.driver && !seen.has(l.driver.id)) {
      seen.set(l.driver.id, { id: l.driver.id, label: `${l.driver.name} (${l.driver.truckNumber})` })
    }
  }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label))
}

interface FilterBarProps {
  filters: BoardFilters
  onChange: (patch: Partial<BoardFilters>) => void
  drivers: DriverOption[]
  onClear: () => void
  shown: number
  total: number
}

const PILL =
  'h-9 min-w-0 rounded-full border-0 bg-fill pl-3.5 pr-8 text-[13px] font-medium text-ink transition-colors hover:bg-fill-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'

function PillSelect({ label, value, onChange, all, options }: { label: string; value: string; onChange: (v: string) => void; all: string; options: { value: string; label: string }[] }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${PILL} ${value ? 'text-accent-ink' : ''}`}>
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

/** One quiet row of filters: a search box and three pickers. A picker that is in use turns blue. */
export function FilterBar({ filters, onChange, drivers, onClear, shown, total }: FilterBarProps) {
  const active = hasActiveFilters(filters)

  return (
    <section aria-label="Filter loads" className="flex flex-wrap items-center gap-2">
      <SearchInput label="Search loads" value={filters.q} onChange={(q) => onChange({ q })} placeholder="City, title, or commodity" className="w-full sm:w-64" />
      <PillSelect
        label="Status"
        value={filters.status}
        onChange={(v) => onChange({ status: v as LoadStatus | '' })}
        all="All statuses"
        options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
      />
      <PillSelect
        label="Priority"
        value={filters.priority}
        onChange={(v) => onChange({ priority: v as LoadPriority | '' })}
        all="All priorities"
        options={PRIORITIES.map((p) => ({ value: p, label: p }))}
      />
      <PillSelect
        label="Driver"
        value={filters.driver}
        onChange={(v) => onChange({ driver: v })}
        all="All drivers"
        options={drivers.map((d) => ({ value: String(d.id), label: d.label }))}
      />
      {active && (
        <>
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear
          </Button>
          <p className="text-[13px] tabular-nums text-ink-2" role="status">
            {shown} of {total} {total === 1 ? 'load' : 'loads'}
          </p>
        </>
      )}
    </section>
  )
}
