import { Navigation, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Chip } from '../components/Badges'
import { Button } from '../components/Button'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DriverForm } from '../components/DriverForm'
import { EmptyState, ErrorState, LoadingBlock } from '../components/Feedback'
import { MapView } from '../components/map/MapView'
import { Menu } from '../components/Menu'
import { Page, PageHeader } from '../components/Page'
import { useToast } from '../context/ToastContext'
import { useDeleteDriver } from '../hooks/mutations'
import { useDashboard, useDrivers } from '../hooks/queries'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { errorMessage } from '../hooks/useErrorMessage'
import { useLoadInspector } from '../hooks/useLoadInspector'
import type { Driver, Load } from '../lib/types'

/** The dispatcher's fleet: drivers and trucks in a list, with the ones on a trip moving on the map beside it. */
export function FleetPage() {
  useDocumentTitle('Fleet')
  const query = useDrivers()
  const dashboard = useDashboard()
  const toast = useToast()
  const deleteDriver = useDeleteDriver()
  const { openId, open } = useLoadInspector()

  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Driver | null>(null)
  const [deleting, setDeleting] = useState<Driver | null>(null)
  const [deleteError, setDeleteError] = useState('')

  const drivers = query.data
  const onTrip = drivers?.filter((d) => d.isOnTrip).length ?? 0
  const free = (drivers?.length ?? 0) - onTrip

  // The trips this fleet is driving right now: the in-transit loads whose driver is one of mine.
  const inTransit = dashboard.data?.inTransit
  const trips = useMemo(() => {
    const mine = new Set(drivers?.map((d) => d.id))
    return (inTransit ?? []).filter((load) => load.driver && mine.has(load.driver.id))
  }, [drivers, inTransit])
  const tripByDriver = useMemo(() => new Map(trips.map((load) => [load.driver!.id, load])), [trips])
  const selectedId = trips.some((l) => l.id === openId) ? openId : null

  const askDelete = (driver: Driver) => {
    setDeleteError('')
    setDeleting(driver)
  }
  const confirmDelete = () => {
    if (!deleting) return
    setDeleteError('')
    deleteDriver.mutate(deleting.id, {
      onSuccess: () => {
        toast.success(`${deleting.name} removed from your fleet.`)
        setDeleting(null)
      },
      onError: (error) => setDeleteError(errorMessage(error)),
    })
  }

  return (
    <Page>
      <PageHeader
        title="Fleet"
        subtitle={drivers ? `${drivers.length} ${drivers.length === 1 ? 'driver' : 'drivers'} · ${free} free · ${onTrip} on a trip` : 'Your drivers and trucks'}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden className="h-4 w-4" />
            Add driver
          </Button>
        }
      />

      {query.isPending ? (
        <LoadingBlock label="Loading your fleet…" rows={4} />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} what="your fleet" />
      ) : drivers && drivers.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No drivers yet"
          message="Add your drivers and trucks. You assign one of them to each load you win."
          action={<Button onClick={() => setAdding(true)}>Add your first driver</Button>}
        />
      ) : (
        drivers && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
            <MapView className="h-[38dvh] min-h-[260px] lg:sticky lg:top-6 lg:order-2 lg:h-[calc(100dvh-8.5rem)]" loads={trips} selectedId={selectedId} onSelect={open}>
              {trips.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <div className="glass max-w-xs rounded-2xl px-5 py-4 text-center shadow-float">
                    <Navigation aria-hidden className="mx-auto mb-2 h-5 w-5 text-ink-2" />
                    <p className="text-[15px] font-semibold text-ink">Every truck is parked</p>
                    <p className="mt-0.5 text-[13px] text-ink-2">Start a trip on a booked load and the truck appears here.</p>
                  </div>
                </div>
              )}
            </MapView>

            <ul aria-label="Your drivers and trucks" className="card self-start divide-y divide-line">
              {drivers.map((driver) => (
                <DriverRow key={driver.id} driver={driver} trip={tripByDriver.get(driver.id)} onTrack={open} onEdit={setEditing} onDelete={askDelete} />
              ))}
            </ul>
          </div>
        )
      )}

      <DriverForm open={adding} onClose={() => setAdding(false)} />
      <DriverForm open={editing !== null} onClose={() => setEditing(null)} driver={editing ?? undefined} key={editing?.id ?? 'none'} />

      <ConfirmDialog
        open={deleting !== null}
        title="Remove this driver?"
        confirmLabel="Remove driver"
        busy={deleteDriver.isPending}
        error={deleteError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      >
        <p>
          <strong>{deleting?.name}</strong> (truck {deleting?.truckNumber}) will be removed from your fleet. A booked load that was waiting on
          this driver goes back to needing one.
        </p>
      </ConfirmDialog>
    </Page>
  )
}

interface DriverRowProps {
  driver: Driver
  /** The load this driver is hauling right now, when there is one. */
  trip?: Load
  onTrack: (loadId: number) => void
  onEdit: (driver: Driver) => void
  onDelete: (driver: Driver) => void
}

function DriverRow({ driver, trip, onTrack, onEdit, onDelete }: DriverRowProps) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fill text-[13px] font-semibold text-ink-2">
        {driver.name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{driver.name}</p>
        <p className="truncate text-[13px] text-ink-2">
          Truck {driver.truckNumber} · {driver.trailerType}
        </p>
        {driver.isOnTrip && driver.currentLoadTitle && (
          <p className="mt-0.5 truncate text-xs text-ink-3">
            {trip ? (
              <button type="button" onClick={() => onTrack(trip.id)} className="text-accent-ink hover:underline">
                {driver.currentLoadTitle}
              </button>
            ) : (
              driver.currentLoadTitle
            )}
          </p>
        )}
      </div>
      <Chip tone={driver.isOnTrip ? 'accent' : 'good'}>{driver.isOnTrip ? 'On a trip' : 'Free'}</Chip>
      <Menu
        label={`Actions for ${driver.name}`}
        items={[
          { label: 'Edit driver', icon: Pencil, onSelect: () => onEdit(driver) },
          { label: 'Remove driver', icon: Trash2, danger: true, onSelect: () => onDelete(driver) },
        ]}
      />
    </li>
  )
}
