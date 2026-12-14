import { useId } from 'react'
import { STATUS_DOT, STATUS_HINT, STATUS_LABEL } from '../lib/meta'
import type { Load, LoadStatus } from '../lib/types'
import { LoadCard } from './LoadCard'

interface BoardColumnProps {
  status: LoadStatus
  loads: Load[]
}

/** One status column: a header with the count, then its cards. On a narrow screen the columns scroll sideways. */
export function BoardColumn({ status, loads }: BoardColumnProps) {
  const headingId = useId()

  return (
    <section aria-labelledby={headingId} className="w-[82vw] max-w-[300px] shrink-0 snap-start sm:w-[272px] 2xl:w-auto 2xl:max-w-none 2xl:min-w-0 2xl:flex-1">
      <div className="mb-2.5 flex items-center gap-2 px-1">
        <span aria-hidden className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
        <h2 id={headingId} className="text-[13px] font-semibold text-ink">
          {STATUS_LABEL[status]}
        </h2>
        <span aria-label={`${loads.length} ${loads.length === 1 ? 'load' : 'loads'}`} className="text-[13px] tabular-nums text-ink-3">
          {loads.length}
        </span>
      </div>

      {loads.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-3 py-7 text-center text-[13px] text-ink-3">{STATUS_HINT[status]}: none</p>
      ) : (
        <ul className="space-y-2.5">
          {loads.map((load) => (
            <li key={load.id}>
              <LoadCard load={load} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
