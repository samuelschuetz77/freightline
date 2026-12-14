import { useState, type ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useAcceptBid } from '../hooks/mutations'
import { errorMessage } from '../hooks/useErrorMessage'
import { formatDateTime, formatMoneyExact } from '../lib/format'
import type { Bid, BidStatus, LoadDetail } from '../lib/types'
import { Chip } from './Badges'
import { BidForm } from './BidForm'
import { Button } from './Button'
import { ConfirmDialog } from './ConfirmDialog'
import { EmptyState } from './Feedback'

const BID_TONE: Record<BidStatus, 'accent' | 'good' | 'neutral'> = { Pending: 'accent', Accepted: 'good', Rejected: 'neutral' }

function BidStatusChip({ status }: { status: BidStatus }) {
  return <Chip tone={BID_TONE[status]}>{status}</Chip>
}

/**
 * The bids on a load. The server decides what each person may see: a shipper gets every bid (lowest first),
 * a dispatcher gets only their own. This panel just shows what it is given.
 */
export function BidPanel({ detail }: { detail: LoadDetail }) {
  const { user } = useAuth()
  const { load, bids } = detail
  const isShipper = user?.role === 'Shipper'
  const open = load.status === 'Posted' || load.status === 'Bidding'

  return (
    <section aria-labelledby="bids-heading">
      <h2 id="bids-heading" className="text-[15px] font-semibold text-ink">
        {isShipper ? `Bids (${bids.length})` : 'Your bid'}
      </h2>

      <div className="mt-3 space-y-4">
        {isShipper ? (
          <ShipperBids detail={detail} />
        ) : (
          <>
            {bids.length > 0 ? (
              <ul className="space-y-2">
                {bids.map((bid) => (
                  <BidRow key={bid.id} bid={bid} />
                ))}
              </ul>
            ) : (
              open && <p className="text-sm text-ink-2">You haven't bid on this load yet.</p>
            )}
            {open ? (
              <div className="pt-1">
                <BidForm load={load} />
              </div>
            ) : (
              <p className="text-sm text-ink-2">This load is no longer open for bids.</p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function BidRow({ bid, action, lowest = false }: { bid: Bid; action?: ReactNode; lowest?: boolean }) {
  return (
    <li className="rounded-2xl bg-fill px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[15px] font-semibold tabular-nums text-ink">
            {formatMoneyExact(bid.amount)}
            {lowest && <Chip tone="good">Lowest</Chip>}
          </p>
          <p className="truncate text-sm text-ink-2">{bid.dispatcherName}</p>
        </div>
        <div className="flex items-center gap-2">
          <BidStatusChip status={bid.status} />
          {action}
        </div>
      </div>
      {bid.note && <p className="mt-1.5 text-sm text-ink-2">“{bid.note}”</p>}
      <p className="mt-1 text-xs text-ink-3">Placed {formatDateTime(bid.placedAt)}</p>
    </li>
  )
}

function ShipperBids({ detail }: { detail: LoadDetail }) {
  const { load, bids } = detail
  const toast = useToast()
  const acceptBid = useAcceptBid()
  const [accepting, setAccepting] = useState<Bid | null>(null)

  if (bids.length === 0) {
    return (
      <EmptyState
        title="No bids yet"
        message="Dispatchers on this contract see the load on their Load Board. Bids will appear here, lowest first."
        plain
      />
    )
  }

  const confirm = () => {
    if (!accepting) return
    acceptBid.mutate(
      { loadId: load.id, bidId: accepting.id },
      {
        onSuccess: () => toast.success('Bid accepted. Load booked.'),
        onError: (error) => toast.error(errorMessage(error)),
        onSettled: () => setAccepting(null),
      },
    )
  }

  return (
    <>
      <ul className="space-y-2">
        {bids.map((bid, index) => (
          <BidRow
            key={bid.id}
            bid={bid}
            lowest={index === 0 && bids.length > 1 && load.status === 'Bidding'}
            action={
              bid.status === 'Pending' && load.status === 'Bidding' ? (
                <Button size="sm" onClick={() => setAccepting(bid)}>
                  Accept
                </Button>
              ) : undefined
            }
          />
        ))}
      </ul>

      <ConfirmDialog
        open={accepting !== null}
        title="Accept this bid?"
        confirmLabel="Accept bid"
        busy={acceptBid.isPending}
        onConfirm={confirm}
        onCancel={() => setAccepting(null)}
      >
        {accepting && (
          <p>
            Accept <strong>{formatMoneyExact(accepting.amount)}</strong> from <strong>{accepting.dispatcherName}</strong>? The other bids
            will be rejected and the load will be Booked.
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}
