import { useEffect, useId, useState, type FormEvent } from 'react'
import { useToast } from '../context/ToastContext'
import { useCreateLoad, useUpdateLoad } from '../hooks/mutations'
import { useCities } from '../hooks/queries'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { ApiError } from '../lib/api'
import { defaultLocalInput, fromLocalInput, toLocalInput } from '../lib/format'
import { PRIORITIES } from '../lib/meta'
import { loadFormSchema, validate } from '../lib/schemas'
import type { Load, LoadInput, LoadPriority } from '../lib/types'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { SelectField, TextAreaField, TextField } from './FormFields'
import { Modal } from './Modal'

/** Everything typed into the form, kept as strings exactly as the inputs hold them. */
interface FormValues {
  title: string
  commodity: string
  description: string
  origin: string // "Denver|CO"
  destination: string
  pickupAt: string // datetime-local value
  dueAt: string
  weightLbs: string
  postedRate: string
  priority: string
}

type FormErrors = Record<string, string>

function initialValues(load?: Load): FormValues {
  if (!load) {
    return {
      title: '',
      commodity: '',
      description: '',
      origin: '',
      destination: '',
      pickupAt: defaultLocalInput(1),
      dueAt: defaultLocalInput(3),
      weightLbs: '',
      postedRate: '',
      priority: 'Standard',
    }
  }
  return {
    title: load.title,
    commodity: load.commodity,
    description: load.description,
    origin: `${load.originCity}|${load.originState}`,
    destination: `${load.destinationCity}|${load.destinationState}`,
    pickupAt: toLocalInput(load.pickupAt),
    dueAt: toLocalInput(load.dueAt),
    weightLbs: String(load.weightLbs),
    postedRate: String(load.postedRate),
    priority: load.priority,
  }
}

interface LoadFormProps {
  open: boolean
  onClose: () => void
  contractId: number
  /** Give a load to edit it; leave it out to post a new one. */
  load?: Load
}

/** Post Load / Edit Load. Checked with Zod first, then by the server, which has the final say. */
export function LoadForm({ open, onClose, contractId, load }: LoadFormProps) {
  const toast = useToast()
  const formId = useId()
  const cities = useCities()
  const createLoad = useCreateLoad()
  const updateLoad = useUpdateLoad()

  const [values, setValues] = useState<FormValues>(() => initialValues(load))
  const [errors, setErrors] = useState<FormErrors>({})
  const [formError, setFormError] = useState('')

  // Start from a clean slate every time the dialog opens. Depends on `open` only, so a background refetch
  // of the load can't wipe what the user is typing.
  useEffect(() => {
    if (!open) return
    setValues(initialValues(load))
    setErrors({})
    setFormError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const isEdit = load !== undefined
  const pending = createLoad.isPending || updateLoad.isPending

  const set = (field: keyof FormValues) => (value: string) => {
    setValues((v) => ({ ...v, [field]: value }))
    setErrors((e) => {
      if (!(field in e)) return e
      const { [field]: _removed, ...rest } = e
      return rest
    })
  }

  const cityOptions = (cities.data ?? []).map((c) => ({ value: `${c.name}|${c.state}`, label: c.label }))

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    const result = validate(loadFormSchema, values)
    if (result.errors) {
      setErrors(result.errors)
      return
    }

    const d = result.data
    const [originCity, originState] = d.origin.split('|')
    const [destinationCity, destinationState] = d.destination.split('|')
    const input: LoadInput = {
      title: d.title,
      description: d.description,
      commodity: d.commodity,
      originCity,
      originState,
      destinationCity,
      destinationState,
      pickupAt: fromLocalInput(d.pickupAt),
      dueAt: fromLocalInput(d.dueAt),
      weightLbs: Number(d.weightLbs),
      postedRate: Number(d.postedRate),
      priority: d.priority as LoadPriority,
    }

    try {
      if (load) await updateLoad.mutateAsync({ id: load.id, input })
      else await createLoad.mutateAsync({ contractId, input })
      toast.success(isEdit ? 'Load updated.' : 'Load posted. It is now open for bids.')
      onClose()
    } catch (error) {
      // Keep everything the user typed. Put the server's field messages under the fields and say it can be retried.
      const fieldErrors = fieldErrorsOf(error)
      setErrors(fieldErrors)
      const message = errorMessage(error)
      const retryable = !(error instanceof ApiError) || error.status === 0 || error.status >= 500
      setFormError(Object.keys(fieldErrors).length > 0 || !retryable ? message : `${message} What you typed is kept, so you can try again.`)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit load' : 'Post a load'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={pending}>
            {isEdit ? 'Save changes' : 'Post load'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={onSubmit} className="space-y-4">
        {formError && <InlineError>{formError}</InlineError>}
        {cities.isError && (
          <InlineError>
            Couldn't load the city list.{' '}
            <button type="button" onClick={() => void cities.refetch()} className="font-semibold underline underline-offset-2">
              Retry
            </button>
          </InlineError>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Title" required value={values.title} onChange={set('title')} error={errors.title} placeholder="Frozen vegetables, 38 pallets" maxLength={200} />
          <TextField label="Commodity" required value={values.commodity} onChange={set('commodity')} error={errors.commodity} placeholder="Frozen vegetables" />
        </div>

        <TextAreaField label="Description" value={values.description} onChange={set('description')} error={errors.description} placeholder="Handling notes, temperature, dock hours…" />

        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Origin" required value={values.origin} onChange={set('origin')} error={errors.origin} placeholder="Choose a city" options={cityOptions} />
          <SelectField label="Destination" required value={values.destination} onChange={set('destination')} error={errors.destination} placeholder="Choose a city" options={cityOptions} />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Pickup date and time" required type="datetime-local" value={values.pickupAt} onChange={set('pickupAt')} error={errors.pickupAt} />
          <TextField label="Delivery deadline" required type="datetime-local" value={values.dueAt} onChange={set('dueAt')} error={errors.dueAt} hint="Must be after pickup." />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Weight (lbs)" required type="number" inputMode="numeric" min={1} max={48000} step={1} value={values.weightLbs} onChange={set('weightLbs')} error={errors.weightLbs} placeholder="24000" />
          <TextField label="Posted rate ($)" required type="number" inputMode="decimal" min={0} step="0.01" value={values.postedRate} onChange={set('postedRate')} error={errors.postedRate} placeholder="1850" />
          <SelectField label="Priority" required value={values.priority} onChange={set('priority')} error={errors.priority} options={PRIORITIES.map((p) => ({ value: p, label: p }))} />
        </div>
      </form>
    </Modal>
  )
}
