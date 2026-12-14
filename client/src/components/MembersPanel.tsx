import { useEffect, useState, type FormEvent } from 'react'
import { useToast } from '../context/ToastContext'
import { useAddMember } from '../hooks/mutations'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { memberSchema, validate } from '../lib/schemas'
import type { Member } from '../lib/types'
import { Chip } from './Badges'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { TextField } from './FormFields'
import { Modal } from './Modal'

interface MembersPanelProps {
  open: boolean
  onClose: () => void
  contractId: number
  members: Member[]
  isOwner: boolean
  /** The contract's shipper, shown at the top of the list. */
  ownerName?: string
}

function Person({ name, detail, role }: { name: string; detail?: string | null; role: string }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fill-2 text-[13px] font-semibold text-ink">
        {name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{name}</p>
        {detail && <p className="truncate text-xs text-ink-3">{detail}</p>}
      </div>
      <Chip>{role}</Chip>
    </li>
  )
}

/**
 * Who is on this contract. The shipper can add a dispatcher by email; the server looks the email up (and only
 * for the contract's shipper), so nobody can browse other users' addresses. A dispatcher must be added before
 * the contract's loads show on their Load Board.
 */
export function MembersPanel({ open, onClose, contractId, members, isOwner, ownerName }: MembersPanelProps) {
  const toast = useToast()
  const addMember = useAddMember()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!open) return
    setEmail('')
    setError('')
    setFormError('')
  }, [open])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')

    const result = validate(memberSchema, { email })
    if (result.errors) {
      setError(result.errors.email ?? '')
      return
    }

    try {
      await addMember.mutateAsync({ contractId, email: result.data.email })
      toast.success(`${result.data.email} can now see this contract's loads.`)
      setEmail('')
      setError('')
    } catch (e) {
      const fieldErrors = fieldErrorsOf(e)
      if (fieldErrors.email) setError(fieldErrors.email)
      else setFormError(errorMessage(e))
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Team"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-5">
        <ul aria-label="People on this contract" className="divide-y divide-line">
          {ownerName && <Person name={ownerName} role="Shipper" />}
          {members.map((m) => (
            <Person key={m.userId} name={m.name} detail={isOwner ? m.email : null} role="Dispatcher" />
          ))}
        </ul>
        {members.length === 0 && (
          <p className="rounded-xl bg-fill px-3.5 py-2.5 text-sm text-ink-2">
            No dispatchers yet. {isOwner ? 'Add one by email so they can see and bid on this contract\u2019s loads.' : 'The shipper can add one.'}
          </p>
        )}

        {isOwner ? (
          <form noValidate onSubmit={onSubmit} className="space-y-3 border-t border-line pt-4">
            <h3 className="text-sm font-semibold text-ink">Add a dispatcher</h3>
            {formError && <InlineError>{formError}</InlineError>}
            <TextField
              label="Dispatcher's email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(v) => {
                setEmail(v)
                setError('')
              }}
              error={error}
              hint="They need a dispatcher account first."
              placeholder="dispatcher@example.com"
            />
            <Button type="submit" loading={addMember.isPending}>
              Add to contract
            </Button>
          </form>
        ) : (
          <p className="border-t border-line pt-4 text-sm text-ink-2">Only the contract's shipper can add dispatchers.</p>
        )}
      </div>
    </Modal>
  )
}
