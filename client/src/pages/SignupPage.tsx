import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AuthShell } from '../components/AuthShell'
import { Button } from '../components/Button'
import { InlineError } from '../components/Feedback'
import { TextField } from '../components/FormFields'
import { useAuth } from '../context/AuthContext'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { errorMessage, fieldErrorsOf } from '../hooks/useErrorMessage'
import { signupSchema, validate } from '../lib/schemas'
import type { UserRole } from '../lib/types'

const ROLES: { value: UserRole; title: string; text: string }[] = [
  { value: 'Shipper', title: 'Shipper', text: 'I own contracts, post loads, and accept bids.' },
  { value: 'Dispatcher', title: 'Dispatcher', text: 'I bid on loads, assign drivers, and start trips.' },
]

export function SignupPage() {
  useDocumentTitle('Create account')
  const { user, signup } = useAuth()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole | ''>('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to="/" replace />

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const result = validate(signupSchema, { name, email, password, role })
    if (result.errors) {
      setErrors(result.errors)
      return
    }
    setErrors({})
    setBusy(true)
    try {
      await signup(result.data)
    } catch (error) {
      setErrors(fieldErrorsOf(error))
      setFormError(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Pick the role that matches how you will use FreightLine."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent-ink underline-offset-2 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {formError && Object.keys(errors).length === 0 && <InlineError>{formError}</InlineError>}
        <TextField label="Name" autoComplete="name" value={name} onChange={setName} error={errors.name} required />
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} required />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          error={errors.password}
          hint="At least 8 characters, including a number."
          required
        />

        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-2">
            I am a<span aria-hidden className="ml-0.5 text-danger">*</span>
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLES.map((r) => (
              <label
                key={r.value}
                className={`cursor-pointer rounded-xl border p-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent ${
                  role === r.value ? 'border-accent bg-accent/[0.07]' : 'border-line-strong hover:bg-fill'
                }`}
              >
                <input type="radio" name="role" value={r.value} checked={role === r.value} onChange={() => setRole(r.value)} className="sr-only" />
                <span className="block font-medium text-ink">{r.title}</span>
                <span className="mt-0.5 block text-xs text-ink-2">{r.text}</span>
              </label>
            ))}
          </div>
          {errors.role && (
            <p role="alert" className="mt-1.5 text-[13px] text-danger">
              {errors.role}
            </p>
          )}
        </fieldset>

        <Button type="submit" loading={busy} className="w-full">
          Create account
        </Button>
      </form>
    </AuthShell>
  )
}
