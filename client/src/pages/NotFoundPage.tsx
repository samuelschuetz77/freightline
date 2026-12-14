import { ButtonLink } from '../components/Button'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <p className="text-6xl font-semibold tabular-nums tracking-tight text-ink-3">404</p>
      <h1 className="mt-3 text-xl font-semibold text-ink">This road doesn't go anywhere</h1>
      <p className="mt-1 text-sm text-ink-2">The page you asked for doesn't exist.</p>
      <ButtonLink to="/" variant="primary" className="mt-6">
        Back to overview
      </ButtonLink>
    </div>
  )
}
