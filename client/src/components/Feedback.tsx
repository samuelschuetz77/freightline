import { CircleAlert, Lock, SearchX, TriangleAlert, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../lib/api'
import { buttonClass } from './Button'

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" className="opacity-20" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}

/** Placeholder blocks shown while data loads, so the page doesn't jump. */
export function LoadingBlock({ label = 'Loading…', rows = 3, className = 'h-16' }: { label?: string; rows?: number; className?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-2.5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`animate-pulse rounded-2xl bg-fill ${className}`} />
      ))}
    </div>
  )
}

export function FullPageSpinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[60dvh] items-center justify-center gap-3 text-sm text-ink-2">
      <Spinner />
      <span>{label}</span>
    </div>
  )
}

interface EmptyStateProps {
  title: string
  message?: string
  action?: ReactNode
  icon?: LucideIcon
  /** Drop the dashed frame, for use inside a card that already has one. */
  plain?: boolean
}

/** A helpful message for a list with nothing in it, with the next step when there is one. */
export function EmptyState({ title, message, action, icon: Icon, plain = false }: EmptyStateProps) {
  return (
    <div className={`px-6 py-10 text-center ${plain ? '' : 'rounded-2xl border border-dashed border-line-strong'}`}>
      {Icon && (
        <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-fill text-ink-2">
          <Icon aria-hidden className="h-5 w-5" strokeWidth={1.8} />
        </span>
      )}
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      {message && <p className="mx-auto mt-1 max-w-sm text-sm text-ink-2">{message}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}

function Problem({ icon: Icon, title, message, children }: { icon: LucideIcon; title: string; message: string; children?: ReactNode }) {
  return (
    <div role="alert" className="card mx-auto max-w-md px-6 py-10 text-center">
      <span className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger/10 text-danger">
        <Icon aria-hidden className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <p className="text-[15px] font-semibold text-ink">{title}</p>
      <p className="mt-1 text-sm text-ink-2">{message}</p>
      {children && <div className="mt-5 flex justify-center">{children}</div>}
    </div>
  )
}

interface ErrorStateProps {
  error: unknown
  onRetry?: () => void
  /** What was being loaded, for the heading ("the board", "your contracts"). */
  what?: string
}

/**
 * Shown when a request fails. A 403 reads "No access" (the server refused, and sent no data), a 404 reads
 * "Not found", and anything else offers a Retry button instead of a blank page.
 */
export function ErrorState({ error, onRetry, what = 'this page' }: ErrorStateProps) {
  const status = error instanceof ApiError ? error.status : -1
  const message = error instanceof ApiError ? error.message : 'Something went wrong.'

  if (status === 403) {
    return (
      <Problem icon={Lock} title="No access" message="You are not on this contract, so its data is not available to you.">
        <Link to="/" className={buttonClass('secondary')}>
          Back to overview
        </Link>
      </Problem>
    )
  }

  if (status === 404) {
    return (
      <Problem icon={SearchX} title="Not found" message={message}>
        <Link to="/" className={buttonClass('secondary')}>
          Back to overview
        </Link>
      </Problem>
    )
  }

  return (
    <Problem icon={CircleAlert} title={`Couldn't load ${what}`} message={message}>
      {onRetry && (
        <button type="button" onClick={onRetry} className={buttonClass('primary')}>
          Retry
        </button>
      )}
    </Problem>
  )
}

/** A red line for a form-level or action error. */
export function InlineError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger/10 px-3 py-2.5 text-sm text-danger">
      <CircleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/** An amber note for something that is blocked but not broken ("Assign a driver first"). */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-warn/12 px-3 py-2.5 text-sm text-warn">
      <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}
