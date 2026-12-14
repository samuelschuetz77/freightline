import type { ReactNode } from 'react'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { cityLabel, formatMiles } from '../lib/format'
import { STATUS_DOT, STATUS_LABEL } from '../lib/meta'
import type { Load } from '../lib/types'
import { OverdueTag, PriorityChip } from './Badges'
import { LoadLink } from './LoadLink'

interface LoadRowProps {
  load: Load
  /** Shown at the right of the title (a rate, a bid). */
  trailing?: ReactNode
  /** Extra lines under the route (progress, pickup time). */
  children?: ReactNode
  /** Show the contract's name, for lists that mix contracts. */
  showContract?: boolean
}

/** One load as a row in a list beside a map. The whole row opens the load in the inspector. */
export function LoadRow({ load, trailing, children, showContract = false }: LoadRowProps) {
  const { openId } = useLoadInspector()
  const selected = openId === load.id

  return (
    <article
      className={`relative rounded-2xl border px-3.5 py-3 transition-colors focus-within:ring-2 focus-within:ring-accent ${
        selected ? 'border-accent bg-accent/[0.07]' : 'border-transparent hover:bg-fill'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span aria-hidden title={STATUS_LABEL[load.status]} className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[load.status]}`} />
            <LoadLink loadId={load.id} stretched className="truncate">
              {load.title}
            </LoadLink>
            <span className="sr-only">, {STATUS_LABEL[load.status]}</span>
          </h3>
          <p className="mt-0.5 truncate pl-4 text-[13px] text-ink-2">
            {cityLabel(load.originCity, load.originState)} <span aria-label="to">→</span> {cityLabel(load.destinationCity, load.destinationState)} ·{' '}
            {formatMiles(load.distanceMiles)}
          </p>
          {showContract && <p className="mt-0.5 truncate pl-4 text-xs text-ink-3">{load.contractName}</p>}
        </div>
        {trailing && <div className="shrink-0 text-right">{trailing}</div>}
      </div>
      {children && <div className="mt-2 pl-4">{children}</div>}
      {(load.isOverdue || load.priority === 'Hot') && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-4">
          {load.isOverdue && <OverdueTag />}
          <PriorityChip priority={load.priority} />
        </div>
      )}
    </article>
  )
}
