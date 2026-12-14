import { Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import type { UserRole } from '../lib/types'
import { ButtonLink } from './Button'

/** Blocks pages the signed-in role can't use (for example the Fleet page for a shipper). */
export function RoleGuard({ role }: { role: UserRole }) {
  const { user } = useAuth()
  if (user?.role === role) return <Outlet />

  return (
    <div className="card mx-auto mt-16 max-w-md px-6 py-10 text-center">
      <p className="text-[15px] font-semibold text-ink">This page is for {role.toLowerCase()}s</p>
      <p className="mt-1 text-sm text-ink-2">You are signed in as a {user?.role.toLowerCase()}, so it isn't available to you.</p>
      <ButtonLink to="/" className="mt-5">
        Back to overview
      </ButtonLink>
    </div>
  )
}
