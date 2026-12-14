import { useState, type FormEvent } from 'react'
import { useToast } from '../context/ToastContext'
import { usePlaceBid } from '../hooks/mutations'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { bidSchema, validate } from '../lib/schemas'
import type { Load } from '../lib/types'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { TextAreaField, TextField } from './FormFields'

interface BidFormProps {
  load: Load
  /** Called after the bid is saved (the Load Board uses it to close its dialog). */
  onDone?: () => void
  submitLabel?: string
}

/** Place a bid, or replace the one you already placed. Starts with your current bid filled in. */
export function BidForm({ load, onDone, submitLabel }: BidFormProps) {
  const toast = useToast()
  const placeBid = usePlaceBid()
  const updating = load.myBid !== null

  const [amount, setAmount] = useState(load.myBid ? String(load.myBid.amount) : '')
  const [note, setNote] = useState(load.myBid?.note ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    const result = validate(bidSchema, { amount, note })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})

    placeBid.mutate(
      { loadId: load.id, amount: Number(result.data.amount), note: result.data.note },
      {
        onSuccess: () => {
          toast.success(updating ? 'Bid updated.' : 'Bid placed.')
          onDone?.()
        },
        onError: (error) => {
          const fields = fieldErrorsOf(error)
          setErrors(fields)
          if (!('amount' in fields) && !('note' in fields)) {
            setFormError(errorMessage(error))
            toast.error(errorMessage(error))
          }
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <TextField
        label="Your bid (USD)"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        placeholder={`Posted rate is ${load.postedRate.toLocaleString('en-US')}`}
        value={amount}
        onChange={setAmount}
        error={errors.amount}
        required
      />
      <TextAreaField
        label="Note (optional)"
        rows={2}
        placeholder="Equipment, pickup timing, anything the shipper should know"
        value={note}
        onChange={setNote}
        error={errors.note}
      />
      {updating && <p className="text-xs text-ink-3">You already bid on this load. Saving replaces your current bid.</p>}
      {formError && <InlineError>{formError}</InlineError>}
      <Button type="submit" loading={placeBid.isPending}>
        {submitLabel ?? (updating ? 'Update bid' : 'Place bid')}
      </Button>
    </form>
  )
}
