import { ArrowRight, Pencil, Play, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useMatch } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useDeleteLoad } from '../hooks/mutations'
import { useLoad } from '../hooks/queries'
import { errorMessage } from '../hooks/useErrorMessage'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { cityLabel, formatDateTime, formatMiles, formatMoney, formatMoneyExact, formatWeight } from '../lib/format'
import type { LoadDetail } from '../lib/types'
import { OverdueTag, PriorityChip, StatusBadge } from './Badges'
import { BidPanel } from './BidPanel'
import { Button, IconButton } from './Button'
import { ConfirmDialog } from './ConfirmDialog'
import { DocumentList } from './DocumentList'
import { DriverPicker } from './DriverPicker'
import { ErrorState, LoadingBlock, Notice } from './Feedback'
import { LoadForm } from './LoadForm'
import { MapView } from './map/MapView'
import { Menu } from './Menu'
import { StartTripDialog } from './StartTripDialog'
import { TruckProgress } from './TruckProgress'

/**
 * One load, in a panel on the right: its route on the map, live tracking, details, driver, bids and documents.
 * It opens over whatever page you are on (the URL gains `?load=12`), so looking at a load never loses your place.
 */
export function LoadInspector() {
  const { openId, close } = useLoadInspector()
  if (openId === null) return null
  return <InspectorPanel key={openId} loadId={openId} onClose={close} />
}

function InspectorPanel({ loadId, onClose }: { loadId: number; onClose: () => void }) {
  const query = useLoad(loadId)
  const panelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true })
  }, [])

  // Escape closes the panel, unless a dialog or menu on top of it is using Escape for itself.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"], [role="menu"]')) onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={query.data ? `Load: ${query.data.load.title}` : 'Load details'}
      className="thin-scroll fixed inset-y-0 right-0 z-40 w-full animate-slide overflow-y-auto border-l border-line bg-surface shadow-float outline-none sm:w-[440px]"
    >
      {query.isPending ? (
        <div className="p-5">
          <div className="mb-5 flex justify-end">
            <CloseButton onClose={onClose} />
          </div>
          <LoadingBlock label="Loading this load…" rows={4} className="h-24" />
        </div>
      ) : query.isError ? (
        <div className="p-5">
          <div className="mb-8 flex justify-end">
            <CloseButton onClose={onClose} />
          </div>
          <ErrorState error={query.error} onRetry={() => void query.refetch()} what="this load" />
        </div>
      ) : (
        <InspectorBody detail={query.data} onClose={onClose} />
      )}
    </aside>
  )
}

function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <IconButton label="Close load" onClick={onClose} className="bg-fill">
      <X aria-hidden className="h-[18px] w-[18px]" />
    </IconButton>
  )
}

function Section({ title, id, children }: { title?: string; id?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={title ? id : undefined} className="border-t border-line px-5 py-5">
      {title && (
        <h3 id={id} className="mb-3 text-[15px] font-semibold text-ink">
          {title}
        </h3>
      )}
      {children}
    </section>
  )
}

function Fact({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-sm text-ink">{children}</dd>
    </div>
  )
}

function InspectorBody({ detail, onClose }: { detail: LoadDetail; onClose: () => void }) {
  const { load } = detail
  const toast = useToast()
  const deleteLoad = useDeleteLoad()
  const onItsBoard = useMatch(`/contracts/${load.contractId}`) !== null
  const [starting, setStarting] = useState(false)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const canStartTrip = load.isWinner && load.status === 'Booked'
  const startBlocked = canStartTrip && !load.nextMove?.enabled
  const tracked = load.status === 'InTransit' || load.status === 'Delivered'

  const onDelete = () => {
    setDeleteError('')
    deleteLoad.mutate(load.id, {
      onSuccess: () => {
        toast.success('Load deleted.')
        onClose()
      },
      onError: (error) => setDeleteError(errorMessage(error)),
    })
  }

  const actions = [
    ...(load.canEdit ? [{ label: 'Edit load', icon: Pencil, onSelect: () => setEditing(true) }] : []),
    ...(load.canDelete
      ? [
          {
            label: 'Delete load',
            icon: Trash2,
            danger: true,
            onSelect: () => {
              setDeleteError('')
              setDeleting(true)
            },
          },
        ]
      : []),
  ]

  return (
    <>
      <header className="glass sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <StatusBadge status={load.status} />
          <PriorityChip priority={load.priority} always />
          {load.isOverdue && <OverdueTag />}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {actions.length > 0 && (
            <Menu
              label="Load actions"
              items={actions}
              triggerClassName="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-fill hover:text-ink"
            />
          )}
          <CloseButton onClose={onClose} />
        </div>
      </header>

      <div className="px-5 pb-5 pt-1">
        <h2 className="text-[22px] font-semibold leading-tight text-ink">{load.title}</h2>
        <p className="mt-1.5 text-sm text-ink-2">
          {cityLabel(load.originCity, load.originState)} <span aria-label="to">→</span> {cityLabel(load.destinationCity, load.destinationState)} ·{' '}
          {formatMiles(load.distanceMiles)}
        </p>
        {!onItsBoard && (
          <Link
            to={{ pathname: `/contracts/${load.contractId}`, search: `?load=${load.id}` }}
            className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-accent-ink hover:underline"
          >
            {load.contractName}
            <ArrowRight aria-hidden className="h-3.5 w-3.5" />
          </Link>
        )}

        {canStartTrip && (
          <div className="mt-4 space-y-2">
            <Button onClick={() => setStarting(true)} disabled={startBlocked} className="w-full">
              <Play aria-hidden className="h-4 w-4" fill="currentColor" />
              Start trip
            </Button>
            {startBlocked && load.nextMove?.reason && <Notice>Start trip is locked: {load.nextMove.reason}</Notice>}
          </div>
        )}

        <MapView className="mt-4 h-56" loads={[load]} selectedId={load.id} padding={{ top: 52, bottom: 52, left: 64, right: 64 }} />

        {tracked && (
          <div className="mt-4">
            <TruckProgress load={load} />
          </div>
        )}
      </div>

      <Section title="Details" id="details-heading">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5">
          <Fact label="Commodity">{load.commodity}</Fact>
          <Fact label="Weight">{formatWeight(load.weightLbs)}</Fact>
          <Fact label="Pickup">{formatDateTime(load.pickupAt)}</Fact>
          <Fact label="Delivery deadline">
            <span className={load.isOverdue ? 'font-medium text-danger' : undefined}>{formatDateTime(load.dueAt)}</span>
          </Fact>
          <Fact label="Posted rate">{formatMoney(load.postedRate)}</Fact>
          {load.acceptedAmount !== null ? (
            <Fact label="Booked amount">{formatMoneyExact(load.acceptedAmount)}</Fact>
          ) : (
            <Fact label="Drive time">about {load.estimatedTripMinutes} min</Fact>
          )}
          <Fact label="Driver">{load.driver ? `${load.driver.name} · truck ${load.driver.truckNumber}` : <span className="text-ink-3">Not assigned yet</span>}</Fact>
          {load.tripStartedAt && <Fact label="Trip started">{formatDateTime(load.tripStartedAt)}</Fact>}
          {load.status === 'InTransit' && load.etaAt && <Fact label="Arrives">{formatDateTime(load.etaAt)}</Fact>}
          {load.status === 'Delivered' && load.deliveredAt && <Fact label="Delivered">{formatDateTime(load.deliveredAt)}</Fact>}
          {load.description && (
            <Fact label="Description" wide>
              <span className="whitespace-pre-line">{load.description}</span>
            </Fact>
          )}
        </dl>
        {tracked && load.tripDurationSeconds && (
          <p className="mt-3.5 text-xs text-ink-3">
            Drive time only: this trip is planned for {Math.round(load.tripDurationSeconds / 60)} minutes. Loading and dumping are not counted.
          </p>
        )}
      </Section>

      {load.status === 'Booked' && (
        <Section title="Driver" id="driver-heading">
          {load.isWinner ? (
            <DriverPicker load={load} />
          ) : (
            <p className="text-sm text-ink-2">
              {load.driver
                ? `${load.driver.name} (truck ${load.driver.truckNumber}) is assigned.`
                : 'No driver has been assigned yet. The winning dispatcher will pick one.'}
            </p>
          )}
        </Section>
      )}

      <Section>
        <BidPanel detail={detail} />
      </Section>
      <Section>
        <DocumentList detail={detail} />
      </Section>

      <LoadForm open={editing} onClose={() => setEditing(false)} contractId={load.contractId} load={load} />
      <StartTripDialog open={starting} onClose={() => setStarting(false)} load={load} />
      <ConfirmDialog
        open={deleting}
        title="Delete this load?"
        confirmLabel="Delete load"
        busy={deleteLoad.isPending}
        error={deleteError}
        onConfirm={onDelete}
        onCancel={() => setDeleting(false)}
      >
        <p>
          <strong>{load.title}</strong> and its bids and documents will be permanently removed. This can't be undone.
        </p>
      </ConfirmDialog>
    </>
  )
}
