import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { useCreateContract, useUpdateContract } from '../hooks/mutations'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { contractSchema, validate } from '../lib/schemas'
import type { Contract } from '../lib/types'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { TextAreaField, TextField } from './FormFields'
import { Modal } from './Modal'

/** A yyyy-mm-dd string for <input type="date">, `days` from today in local time. */
function dateInput(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

interface ContractFormProps {
  open: boolean
  onClose: () => void
  /** Pass a contract to edit it; leave out to create a new one. */
  contract?: Contract
}

export function ContractForm({ open, onClose, contract }: ContractFormProps) {
  const toast = useToast()
  const navigate = useNavigate()
  const create = useCreateContract()
  const update = useUpdateContract()

  const [name, setName] = useState('')
  const [customer, setCustomer] = useState('')
  const [description, setDescription] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')

  // Start fresh (or from the contract being edited) every time the dialog opens.
  useEffect(() => {
    if (!open) return
    setName(contract?.name ?? '')
    setCustomer(contract?.customer ?? '')
    setDescription(contract?.description ?? '')
    setStartDate(contract?.startDate ?? dateInput(0))
    setEndDate(contract?.endDate ?? dateInput(90))
    setErrors({})
    setFormError('')
  }, [open, contract])

  const busy = create.isPending || update.isPending

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(contractSchema, { name, customer, description, startDate, endDate })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})

    try {
      if (contract) {
        await update.mutateAsync({ id: contract.id, input: result.data })
        toast.success('Contract updated.')
        onClose()
      } else {
        const created = await create.mutateAsync(result.data)
        toast.success('Contract created. Post its first load.')
        onClose()
        navigate(`/contracts/${created.id}`)
      }
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setFormError(`${errorMessage(error)} What you typed is still here, so you can try again.`)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={contract ? 'Edit contract' : 'New contract'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="contract-form" loading={busy}>
            {contract ? 'Save changes' : 'Create contract'}
          </Button>
        </>
      }
    >
      <form id="contract-form" onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <InlineError>{formError}</InlineError>}
        <TextField label="Contract name" value={name} onChange={setName} error={errors.name} placeholder="Acme Foods: Denver to Salt Lake" required />
        <TextField label="Customer" value={customer} onChange={setCustomer} error={errors.customer} placeholder="Acme Foods Co." required />
        <TextAreaField label="Description" value={description} onChange={setDescription} error={errors.description} placeholder="What this delivery run covers (optional)" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Start date" type="date" value={startDate} onChange={setStartDate} error={errors.startDate} required />
          <TextField label="End date" type="date" value={endDate} onChange={setEndDate} error={errors.endDate} required />
        </div>
      </form>
    </Modal>
  )
}
