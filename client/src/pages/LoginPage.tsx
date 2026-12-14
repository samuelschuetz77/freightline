import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { InlineError } from '../components/Feedback'
import { TextField } from '../components/FormFields'
import { useAuth } from '../context/AuthContext'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { loginSchema, validate } from '../lib/schemas'

// Demo-only accounts created by the server's seed data. They are listed in the README too.
const DEMO_ACCOUNTS = [
  { label: 'Shipper', hint: 'owns the contracts', email: 'shipper@freightline.demo', password: 'Shipper123!' },
  { label: 'Dispatcher', hint: 'bids and drives', email: 'dispatcher@freightline.demo', password: 'Dispatcher123!' },
  { label: 'Second dispatcher', hint: 'a rival bidder', email: 'dispatcher2@freightline.demo', password: 'Dispatcher123!' },
  { label: 'Outsider', hint: 'on no contract', email: 'outsider@freightline.demo', password: 'Outsider123!' },
]

const DISPATCHER_ONLY = ['/loads', '/fleet']

interface FromState {
  from?: { pathname: string; search?: string }
}

export function LoginPage() {
  useDocumentTitle('Log in')
  const { user, login } = useAuth()
  const location = useLocation()
  const from = (location.state as FromState | null)?.from

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  // Already signed in (or just signed in): go to the page they asked for, or the overview. A page this role
  // can't use (a shipper sent back to the dispatcher's Fleet page) is skipped in favor of the overview.
  if (user) {
    const allowed = from && (user.role === 'Dispatcher' || !DISPATCHER_ONLY.includes(from.pathname))
    return <Navigate to={allowed ? `${from.pathname}${from.search ?? ''}` : '/'} replace />
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(loginSchema, { email, password })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await login(result.data.email, result.data.password)
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setFormError(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Log in"
      subtitle="Post loads, bid on them, and follow every truck to delivery."
      footer={
        <>
          New to FreightLine?{' '}
          <Link to="/signup" className="font-medium text-accent-ink underline-offset-2 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && <InlineError>{formError}</InlineError>}
        <TextField label="Email or username" autoComplete="username" value={email} onChange={setEmail} error={errors.email} required />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} error={errors.password} required />
        <Button type="submit" loading={busy} className="w-full">
          Log in
        </Button>
      </form>

      <section aria-label="Demo accounts" className="mt-6 border-t border-line pt-5">
        <p className="eyebrow">Demo accounts</p>
        <p className="mt-1 text-xs text-ink-2">Pick one to fill in the form, then log in.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {DEMO_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              aria-pressed={email === a.email}
              onClick={() => {
                setEmail(a.email)
                setPassword(a.password)
                setErrors({})
                setFormError('')
              }}
              className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors ${
                email === a.email ? 'border-accent bg-accent/[0.07]' : 'border-transparent bg-fill hover:bg-fill-2'
              }`}
            >
              <span className="block text-[13px] font-medium text-ink">{a.label}</span>
              <span className="text-ink-2">{a.hint}</span>
            </button>
          ))}
        </div>
      </section>
    </AuthShell>
  )
}
