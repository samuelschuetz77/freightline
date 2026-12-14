import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatMoney } from '../lib/format'
import type { Stats } from '../lib/types'
import { ProgressBar } from './ProgressBar'

function Stat({ label, value, hint, children }: { label: string; value: ReactNode; hint?: string; children?: ReactNode }) {
  return (
    <div className="bg-surface px-4 py-3.5 sm:px-5">
      <dt className="text-[13px] text-ink-2">{label}</dt>
      <dd className="mt-0.5 text-2xl font-semibold tabular-nums leading-tight text-ink">{value}</dd>
      {children}
      {hint && <p className="mt-0.5 text-xs text-ink-3">{hint}</p>}
    </div>
  )
}

interface StatsStripProps {
  stats: Stats
  revenueLabel?: string
}

/** Total, Completed, In progress, Overdue and Completion %, all calculated by the server from stored loads. */
export function StatsStrip({ stats, revenueLabel = 'Booked revenue' }: StatsStripProps) {
  return (
    <section aria-label="Statistics">
      {/* One card, six cells. The 1px gaps over a line-colored background draw the dividers at every width. */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total loads" value={stats.total} hint={`${stats.open} open for bids`} />
        <Stat label="Completed" value={stats.completed} hint="delivered" />
        <Stat label="In progress" value={stats.inProgress} hint="booked + in transit" />
        <Stat
          label="Overdue"
          value={
            stats.overdue > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-danger">
                <TriangleAlert aria-hidden className="h-[18px] w-[18px]" strokeWidth={2.2} />
                {stats.overdue}
              </span>
            ) : (
              0
            )
          }
          hint="past deadline"
        />
        <Stat label="Completion" value={`${stats.completionPercent}%`}>
          <ProgressBar value={stats.completionPercent} label="Completion percentage" tone="good" className="mb-1 mt-2" />
        </Stat>
        <Stat label={revenueLabel} value={formatMoney(stats.bookedRevenue)} hint="accepted bids" />
      </dl>
    </section>
  )
}
