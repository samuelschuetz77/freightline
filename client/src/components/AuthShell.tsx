import type { ReactNode } from 'react'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'

/** The centered card used by the login and sign-up pages. */
export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <ThemeToggle className="absolute right-4 top-4" />
      <Logo size="lg" />
      <main className="card mt-8 w-full max-w-[420px] p-6 sm:p-8">
        <h1 className="text-[22px] font-semibold text-ink">{title}</h1>
        <p className="mt-1 text-sm text-ink-2">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </main>
      <p className="mt-6 text-sm text-ink-2">{footer}</p>
      <p className="mt-8 max-w-sm text-center text-xs text-ink-3">
        FreightLine is a class demo. It does not arrange, insure, or pay for any real shipment.
      </p>
    </div>
  )
}
