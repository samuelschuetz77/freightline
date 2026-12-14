import { useId, useState, type FormEvent } from 'react'
import { useToast } from '../context/ToastContext'
import { useCreateDriver, useUpdateDriver } from '../hooks/mutations'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { TRAILER_TYPES } from '../lib/meta'
import { driverSchema, validate } from '../lib/schemas'
import type { Driver } from '../lib/types'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { SelectField, TextField } from './FormFields'
import { Modal } from './Modal'

interface DriverFormProps {
  open: boolean
  onClose: () => void
  /** Pass a driver to edit them; leave out to add a new one. */
  driver?: Driver
}

/** Add or edit a driver and truck. The form starts fresh every time it opens. */
export function DriverForm({ open, onClose, driver }: DriverFormProps) {
  if (!open) return null
  return <DriverFormDialog onClose={onClose} driver={driver} />
}

function DriverFormDialog({ onClose, driver }: { onClose: () => void; driver?: Driver }) {
  const toast = useToast()
  const create = useCreateDriver()
  const update = useUpdateDriver()
  const formId = useId()
  const editing = driver !== undefined
  const saving = create.isPending || update.isPending

  const [name, setName] = useState(driver?.name ?? '')
  const [truckNumber, setTruckNumber] = useState(driver?.truckNumber ?? '')
  const [trailerType, setTrailerType] = useState(driver?.trailerType ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    const result = validate(driverSchema, { name, truckNumber, trailerType })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    const input = result.data

    const callbacks = {
      onSuccess: () => {
        toast.success(editing ? `${input.name} updated.` : `${input.name} added to your fleet.`)
        onClose()
      },
      onError: (error: unknown) => {
        const fields = fieldErrorsOf(error)
        setErrors(fields)
        const known = ['name', 'truckNumber', 'trailerType']
        if (!Object.keys(fields).some((key) => known.includes(key))) {
          setFormError(errorMessage(error))
          toast.error(errorMessage(error))
        }
      },
    }

    if (driver) update.mutate({ id: driver.id, input }, callbacks)
    else create.mutate(input, callbacks)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={editing ? 'Edit driver' : 'Add driver'}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {editing ? 'Save changes' : 'Add driver'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="space-y-4">
        <TextField label="Driver name" value={name} onChange={setName} error={errors.name} autoComplete="off" required />
        <TextField
          label="Truck number"
          value={truckNumber}
          onChange={setTruckNumber}
          error={errors.truckNumber}
          hint="Must be unique in your fleet, for example T-101."
          autoComplete="off"
          required
        />
        <SelectField
          label="Trailer type"
          value={trailerType}
          onChange={setTrailerType}
          options={TRAILER_TYPES.map((t) => ({ value: t, label: t }))}
          placeholder="Choose a trailer type"
          error={errors.trailerType}
          required
        />
        {formError && <InlineError>{formError}</InlineError>}
      </form>
    </Modal>
  )
}
