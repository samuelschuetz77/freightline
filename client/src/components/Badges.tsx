import { Flame, TriangleAlert } from 'lucide-react'
import { STATUS_DOT, STATUS_LABEL } from '../lib/meta'
import type { LoadPriority, LoadStatus } from '../lib/types'

const CHIP = 'inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-xs font-medium'

/** A colored dot and the status name. The text stays in the normal ink color; the dot carries the color. */
export function StatusBadge({ status, bare = false }: { status: LoadStatus; bare?: boolean }) {
  return (
    <span className={bare ? 'inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-ink-2' : `${CHIP} bg-fill text-ink`}>
      <span aria-hidden className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  )
}

/** Standard is the default, so it shows nothing. Only Hot and Flexible are worth a chip. */
export function PriorityChip({ priority, always = false }: { priority: LoadPriority; always?: boolean }) {
  if (priority === 'Hot') {
    return (
      <span className={`${CHIP} bg-danger/10 text-danger`} title="Hot priority, set by the shipper when the load was posted">
        <Flame aria-hidden className="h-3 w-3" strokeWidth={2.4} />
        Hot
        <span className="sr-only"> priority</span>
      </span>
    )
  }
  if (priority === 'Standard' && !always) return null
  return <span className={`${CHIP} bg-fill text-ink-2`}>{priority}</span>
}

export function OverdueTag() {
  return (
    <span className={`${CHIP} bg-danger/10 text-danger`}>
      <TriangleAlert aria-hidden className="h-3 w-3" strokeWidth={2.4} />
      Overdue
    </span>
  )
}

/** A small neutral or tinted chip for anything else (bid status, "Lowest", "On a trip"). */
export function Chip({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'accent' | 'warn'; children: React.ReactNode }) {
  const style = {
    neutral: 'bg-fill text-ink-2',
    good: 'bg-good/12 text-good',
    accent: 'bg-accent/12 text-accent-ink',
    warn: 'bg-warn/12 text-warn',
  }[tone]
  return <span className={`${CHIP} max-w-full ${style}`}>{children}</span>
}
