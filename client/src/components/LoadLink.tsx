import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLoadInspector } from '../hooks/useLoadInspector'

interface LoadLinkProps {
  loadId: number
  className?: string
  children: ReactNode
  /** Make the link cover its whole card (the card needs `relative`). */
  stretched?: boolean
}

/** A link that opens a load in the inspector without leaving the current page. */
export function LoadLink({ loadId, className = '', children, stretched = false }: LoadLinkProps) {
  const { hrefFor, openId } = useLoadInspector()
  return (
    <Link
      to={{ search: hrefFor(loadId) }}
      aria-current={openId === loadId ? 'true' : undefined}
      className={`${stretched ? "after:absolute after:inset-0 after:content-[''] focus-visible:outline-none" : ''} ${className}`}
    >
      {children}
    </Link>
  )
}
