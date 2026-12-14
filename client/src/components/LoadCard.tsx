import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { errorMessage } from '../hooks/useErrorMessage'
import { useMoveLoad } from '../hooks/mutations'
import { cityLabel, formatDateTime, formatMiles, formatMoney, formatMoneyExact } from '../lib/format'
import { STATUS_LABEL } from '../lib/meta'
import type { Load, LoadStatus } from '../lib/types'
import { OverdueTag, PriorityChip } from './Badges'
import { ConfirmDialog } from './ConfirmDialog'
import { LoadLink } from './LoadLink'
import { Menu } from './Menu'
import { TruckProgress } from './TruckProgress'

/** What the card says about bids, depending on who is looking and how far along the load is. */
function bidSummary(load: Load, isShipper: boolean): string | null {
  const open = load.status === 'Posted' || load.status === 'Bidding'
  if (open) {
    if (isShipper) {
      if (load.bidCount === 0) return 'No bids yet'
      const count = `${load.bidCount} ${load.bidCount === 1 ? 'bid' : 'bids'}`
      // Show the cheapest offer, so a dispatcher undercutting shows up on the board the moment they bid.
      return load.lowestBid === null ? count : `${count} · lowest ${formatMoneyExact(load.lowestBid)}`
    }
    return load.myBid ? `Your bid: ${formatMoney(load.myBid.amount)}` : 'You have not bid yet'
  }
  if (!isShipper && load.myBid) return load.isWinner ? 'You won this load' : 'Your bid was not accepted'
  return null
}

const MOVE_TRIGGER =
  'relative z-10 inline-flex h-7 shrink-0 items-center whitespace-nowrap gap-1 rounded-full bg-fill pl-2.5 pr-2 text-xs font-medium text-ink transition-colors hover:bg-fill-2'

/**
 * One load on the board. Clicking the card opens it in the inspector. The "Move to" menu offers only the legal
 * next status, and says what is missing when it is locked.
 */
export function LoadCard({ load }: { load: Load }) {
  const { user } = useAuth()
  const toast = useToast()
  const move = useMoveLoad()
  const { openId, open } = useLoadInspector()
  const [confirmingBooking, setConfirmingBooking] = useState(false)
  const isShipper = user?.role === 'Shipper'
  const selected = openId === load.id

  const next = load.nextMove
  const bids = bidSummary(load, isShipper)

  // mutateAsync rather than mutate's callbacks: after the refetch this card may be unmounted (it moves to
  // another column), and the toast should still appear.
  const moveTo = async (to: LoadStatus) => {
    try {
      await move.mutateAsync({ id: load.id, to })
      toast.success(`${load.title} moved to ${STATUS_LABEL[to]}.`)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <article
      className={`relative rounded-2xl border bg-surface p-3.5 transition-[border-color,box-shadow] focus-within:ring-2 focus-within:ring-accent hover:border-line-strong ${
        selected ? 'border-accent ring-1 ring-accent' : 'border-line'
      }`}
    >
      <h3 className="text-sm font-semibold leading-snug text-ink">
        <LoadLink loadId={load.id} stretched>
          {load.title}
        </LoadLink>
      </h3>

      <p className="mt-1 text-[13px] text-ink-2">
        {cityLabel(load.originCity, load.originState)} <span aria-label="to">→</span> {cityLabel(load.destinationCity, load.destinationState)}
        <span className="text-ink-3"> · {formatMiles(load.distanceMiles)}</span>
      </p>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 text-xs">
        <div>
          <dt className="text-ink-3">{load.acceptedAmount !== null ? 'Booked at' : 'Rate'}</dt>
          <dd className="mt-0.5 text-[13px] font-semibold tabular-nums text-ink">{formatMoney(load.acceptedAmount ?? load.postedRate)}</dd>
        </div>
        <div>
          <dt className="text-ink-3">Deadline</dt>
          <dd className={`mt-0.5 text-[13px] font-semibold tabular-nums ${load.isOverdue ? 'text-danger' : 'text-ink'}`}>{formatDateTime(load.dueAt)}</dd>
        </div>
      </dl>

      {(load.driver || bids) && (
        <div className="mt-2.5 space-y-0.5 text-xs text-ink-2">
          {load.driver && (
            <p>
              <span className="text-ink-3">Driver </span>
              {load.driver.name} · {load.driver.truckNumber}
            </p>
          )}
          {bids && <p>{bids}</p>}
        </div>
      )}

      {load.status === 'InTransit' && (
        <div className="mt-3">
          <TruckProgress load={load} compact />
        </div>
      )}

      {(next || load.isOverdue || load.priority !== 'Standard') && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {load.isOverdue && <OverdueTag />}
            <PriorityChip priority={load.priority} />
          </div>
          {next && (
            <Menu
              label={`Move ${load.title} to another status`}
              triggerClassName={MOVE_TRIGGER}
              trigger={
                <>
                  {move.isPending ? 'Moving…' : 'Move to'}
                  <ChevronDown aria-hidden className="h-3.5 w-3.5 text-ink-2" />
                </>
              }
              items={[
                {
                  label: `Move to ${STATUS_LABEL[next.status]}`,
                  disabled: !next.enabled || move.isPending,
                  description: next.reason,
                  // Booking accepts a bid and rejects the others, so it asks first. Other moves happen at once.
                  onSelect: () => (next.status === 'Booked' ? setConfirmingBooking(true) : void moveTo(next.status)),
                },
              ]}
            />
          )}
        </div>
      )}

      {next?.status === 'Booked' && (
        <ConfirmDialog
          open={confirmingBooking}
          title="Book this load?"
          confirmLabel="Accept bid and book"
          tone="primary"
          busy={move.isPending}
          onConfirm={async () => {
            await moveTo('Booked')
            setConfirmingBooking(false)
          }}
          onCancel={() => setConfirmingBooking(false)}
        >
          <p className="font-semibold text-ink">{load.title}</p>
          <p>{next.reason}</p>
          {load.bidCount > 1 && (
            <p>
              {load.bidCount} bids are in. The other {load.bidCount - 1} will be rejected.
            </p>
          )}
          <button
            type="button"
            className="font-medium text-accent-ink underline-offset-2 hover:underline"
            onClick={() => {
              setConfirmingBooking(false)
              open(load.id)
            }}
          >
            Open the load to compare bids
          </button>
        </ConfirmDialog>
      )}
    </article>
  )
}
