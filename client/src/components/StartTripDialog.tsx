import { useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../context/ToastContext'
import { useStartTrip } from '../hooks/mutations'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { formatMiles } from '../lib/format'
import { tripMinutesSchema, validate } from '../lib/schemas'
import type { Load } from '../lib/types'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { TextField } from './FormFields'
import { Modal } from './Modal'

interface StartTripDialogProps {
  open: boolean
  onClose: () => void
  load: Load
}

/**
 * The Start Trip step. The drive time starts at an estimate (distance at an average truck speed) and the dispatcher
 * can change it: type 10 for a ten-minute delivery. Only driving counts, not loading at the pit or dumping at the site.
 */
export function StartTripDialog({ open, onClose, load }: StartTripDialogProps) {
  const toast = useToast()
  const startTrip = useStartTrip()
  const [minutes, setMinutes] = useState(() => String(load.estimatedTripMinutes))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!open) return
    setMinutes(String(load.estimatedTripMinutes))
    setErrors({})
    setFormError('')
  }, [open, load.estimatedTripMinutes])

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(tripMinutesSchema, { minutes })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})

    startTrip.mutate(
      { loadId: load.id, estimatedMinutes: Number(result.data.minutes) },
      {
        onSuccess: () => {
          toast.success('Trip started. The truck is on the road.')
          onClose()
        },
        onError: (error) => {
          const fields = fieldErrorsOf(error)
          setErrors({ minutes: fields.estimatedMinutes ?? '' })
          if (!fields.estimatedMinutes) setFormError(errorMessage(error))
        },
      },
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Start trip"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={startTrip.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="start-trip-form" loading={startTrip.isPending}>
            Start trip
          </Button>
        </>
      }
    >
      <form id="start-trip-form" onSubmit={onSubmit} noValidate className="space-y-4">
        <p className="text-sm text-ink-2">
          <strong>{load.title}</strong>
          <br />
          {load.originCity}, {load.originState} → {load.destinationCity}, {load.destinationState} · {formatMiles(load.distanceMiles)}
          {load.driver && <> · driver {load.driver.name}</>}
        </p>
        {formError && <InlineError>{formError}</InlineError>}
        <TextField
          label="Estimated drive time (minutes)"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={minutes}
          onChange={setMinutes}
          error={errors.minutes || undefined}
          hint={`Drive time only. ${formatMiles(load.distanceMiles)} at an average truck speed is about ${load.estimatedTripMinutes} min. Change it for a faster or slower trip.`}
          required
        />
      </form>
    </Modal>
  )
}
