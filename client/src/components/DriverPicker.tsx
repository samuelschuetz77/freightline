import { useState } from 'react'
import { useToast } from '../context/ToastContext'
import { useAssignDriver } from '../hooks/mutations'
import { useDrivers } from '../hooks/queries'
import { errorMessage } from '../hooks/useErrorMessage'
import type { Load } from '../lib/types'
import { Button, ButtonLink } from './Button'
import { Chip } from './Badges'
import { EmptyState, ErrorState, LoadingBlock, Notice } from './Feedback'

interface DriverPickerProps {
  load: Load
  onAssigned?: () => void
}

/**
 * Choose which of your drivers hauls a booked load. A driver already on a trip is shown but can't be picked,
 * and the server refuses them too, so two trips can never share a driver.
 */
export function DriverPicker({ load, onAssigned }: DriverPickerProps) {
  const drivers = useDrivers()
  const assign = useAssignDriver()
  const toast = useToast()
  const [selected, setSelected] = useState<number | null>(load.driver?.id ?? null)

  if (drivers.isPending) return <LoadingBlock label="Loading your drivers…" rows={2} />
  if (drivers.isError) return <ErrorState error={drivers.error} onRetry={() => void drivers.refetch()} what="your drivers" />

  const list = drivers.data
  if (list.length === 0) {
    return (
      <EmptyState
        title="You have no drivers yet"
        message="Add a driver and truck on the Fleet page, then come back to assign them."
        plain
        action={<ButtonLink to="/fleet">Go to Fleet</ButtonLink>}
      />
    )
  }

  const allBusy = list.every((d) => d.isOnTrip)
  const unchanged = selected === null || selected === load.driver?.id

  const onAssign = () => {
    const driver = list.find((d) => d.id === selected)
    if (!driver) return
    assign.mutate(
      { loadId: load.id, driverId: driver.id },
      {
        onSuccess: () => {
          toast.success(`${driver.name} assigned to this load.`)
          onAssigned?.()
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    )
  }

  return (
    <div className="space-y-3">
      {allBusy && (
        <Notice>Every driver is on a trip. Pick one once a trip ends.</Notice>
      )}

      <fieldset>
        <legend className="sr-only">Choose a driver</legend>
        <ul className="space-y-2">
          {list.map((driver) => {
            const inputId = `driver-${driver.id}`
            const checked = selected === driver.id
            return (
              <li key={driver.id}>
                <label
                  htmlFor={inputId}
                  className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-colors ${
                    driver.isOnTrip
                      ? 'cursor-not-allowed border-transparent bg-fill opacity-60'
                      : checked
                        ? 'cursor-pointer border-accent bg-accent/[0.07]'
                        : 'cursor-pointer border-line hover:border-line-strong'
                  }`}
                >
                  <input
                    id={inputId}
                    type="radio"
                    name="driver"
                    value={driver.id}
                    checked={checked}
                    disabled={driver.isOnTrip}
                    onChange={() => setSelected(driver.id)}
                    className="h-4 w-4 accent-accent"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{driver.name}</span>
                    <span className="block text-xs text-ink-2">
                      Truck {driver.truckNumber} · {driver.trailerType}
                    </span>
                  </span>
                  {driver.isOnTrip && (
                    <Chip tone="warn"><span className="truncate">On a trip{driver.currentLoadTitle ? `: ${driver.currentLoadTitle}` : ''}</span></Chip>
                  )}
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onAssign} disabled={unchanged} loading={assign.isPending}>
          {load.driver ? 'Change driver' : 'Assign driver'}
        </Button>
        {load.driver && (
          <p className="text-sm text-ink-2">
            Currently assigned: <strong>{load.driver.name}</strong>
          </p>
        )}
      </div>
    </div>
  )
}
