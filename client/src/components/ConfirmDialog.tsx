import type { ReactNode } from 'react'
import { Button } from './Button'
import { InlineError } from './Feedback'
import { Modal } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  busy?: boolean
  /** "danger" (red) for deletes; "primary" for a confirmation that is not destructive, such as booking a load. */
  tone?: 'danger' | 'primary'
  /** A failure from the last attempt, shown inside the dialog so the user can retry or cancel. */
  error?: string
  onConfirm: () => void
  onCancel: () => void
}

/** Every delete asks first. This is the app's own dialog, not the browser's confirm() pop-up. */
export function ConfirmDialog({ open, title, children, confirmLabel, busy, tone = 'danger', error, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-ink-2 [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
        {error && <InlineError>{error}</InlineError>}
      </div>
    </Modal>
  )
}
