import { ChevronsUpDown, LayoutGrid, LogOut, Menu as MenuIcon, Monitor, Moon, PackageSearch, Plus, Sun, Truck, X, type LucideIcon } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useToast } from '../context/ToastContext'
import { useContracts } from '../hooks/queries'
import { useLoadInspector } from '../hooks/useLoadInspector'
import { preloadPages } from '../lazyPages'
import { useRealtime, type RealtimeStatus } from '../realtime/RealtimeProvider'
import { IconButton } from './Button'
import { ContractForm } from './ContractForm'
import { ErrorBoundary } from './ErrorBoundary'
import { FullPageSpinner, Spinner } from './Feedback'
import { LoadInspector } from './LoadInspector'
import { Logo } from './Logo'
import { Menu } from './Menu'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-sm transition-colors ${
    isActive ? 'bg-fill-2 font-medium text-ink' : 'text-ink-2 hover:bg-fill hover:text-ink'
  }`

function NavItem({ to, icon: Icon, children, end }: { to: string; icon: LucideIcon; children: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={navClass}>
      <Icon aria-hidden className="h-[17px] w-[17px] shrink-0" strokeWidth={1.9} />
      {children}
    </NavLink>
  )
}

const LIVE: Record<RealtimeStatus, { text: string; dot: string }> = {
  connected: { text: 'Live', dot: 'bg-good' },
  connecting: { text: 'Connecting…', dot: 'bg-ink-3' },
  reconnecting: { text: 'Reconnecting…', dot: 'bg-warn' },
  off: { text: 'Offline', dot: 'bg-ink-3' },
}

/** Everything in the sidebar. The same content is used for the fixed desktop sidebar and the slide-over on phones. */
function Sidebar({ onNewContract }: { onNewContract: () => void }) {
  const { user, logout } = useAuth()
  const { preference, setPreference } = useTheme()
  const { status } = useRealtime()
  const toast = useToast()
  const navigate = useNavigate()
  const contracts = useContracts()
  const [loggingOut, setLoggingOut] = useState(false)

  if (!user) return null
  const isDispatcher = user.role === 'Dispatcher'
  const live = LIVE[status]

  const onLogout = async () => {
    setLoggingOut(true)
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch {
      toast.error("Couldn't log out. Please try again.")
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <Link to="/" className="flex h-14 shrink-0 items-center rounded-lg px-4">
        <Logo />
      </Link>

      <nav aria-label="Main" className="thin-scroll flex-1 space-y-5 overflow-y-auto px-2.5 pb-4 pt-2">
        <div className="space-y-0.5">
          <NavItem to="/" end icon={LayoutGrid}>
            Overview
          </NavItem>
          {isDispatcher && (
            <>
              <NavItem to="/loads" icon={PackageSearch}>
                Load Board
              </NavItem>
              <NavItem to="/fleet" icon={Truck}>
                Fleet
              </NavItem>
            </>
          )}
        </div>

        <div>
          <div className="flex h-8 items-center justify-between pl-2.5 pr-1">
            <h2 className="eyebrow">Contracts</h2>
            {!isDispatcher && (
              <IconButton label="New contract" onClick={onNewContract} className="!h-7 !w-7">
                <Plus aria-hidden className="h-4 w-4" />
              </IconButton>
            )}
          </div>
          {contracts.isPending ? (
            <div role="status" aria-label="Loading contracts" className="space-y-1.5 px-2.5 py-1.5">
              <div className="h-4 w-4/5 animate-pulse rounded bg-fill" />
              <div className="h-4 w-3/5 animate-pulse rounded bg-fill" />
            </div>
          ) : contracts.isError ? (
            <button type="button" onClick={() => void contracts.refetch()} className="px-2.5 py-1.5 text-left text-[13px] text-danger hover:underline">
              Couldn't load contracts. Retry
            </button>
          ) : contracts.data.length === 0 ? (
            <p className="px-2.5 py-1.5 text-[13px] text-ink-3">{isDispatcher ? 'A shipper has not added you to one yet.' : 'None yet.'}</p>
          ) : (
            <ul className="space-y-0.5">
              {contracts.data.map((contract) => (
                <li key={contract.id}>
                  <NavLink to={`/contracts/${contract.id}`} className={navClass} title={contract.name}>
                    <span className="min-w-0 flex-1 truncate">{contract.name}</span>
                    <span className="text-xs tabular-nums text-ink-3" aria-label={`${contract.stats.total} loads`}>
                      {contract.stats.total}
                    </span>
                  </NavLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line p-2.5">
        <p role="status" className="flex items-center gap-2 px-2.5 py-1 text-xs text-ink-2">
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${live.dot}`} />
          {live.text}
          <span className="sr-only"> updates</span>
        </p>
        <Menu
          label={`Account: ${user.name}, ${user.role}`}
          placement="above"
          width={228}
          triggerClassName="flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-fill"
          trigger={
            <>
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-[13px] font-semibold text-on-accent">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-medium text-ink">{user.name}</span>
                <span className="block text-xs text-ink-2">{user.role}</span>
              </span>
              {loggingOut ? <Spinner className="h-4 w-4 text-ink-3" /> : <ChevronsUpDown aria-hidden className="h-4 w-4 shrink-0 text-ink-3" />}
            </>
          }
          header="Appearance"
          items={[
            { label: 'Light', icon: Sun, checked: preference === 'light', onSelect: () => setPreference('light') },
            { label: 'Dark', icon: Moon, checked: preference === 'dark', onSelect: () => setPreference('dark') },
            { label: 'Match system', icon: Monitor, checked: preference === 'system', onSelect: () => setPreference('system') },
            { label: 'Log out', icon: LogOut, separated: true, onSelect: () => void onLogout() },
          ]}
        />
      </div>
    </div>
  )
}

/**
 * The app frame: a sidebar (navigation, the contract list, the account menu), the current page, and the load
 * inspector, which slides in from the right on any page when a load is opened.
 */
export function AppLayout() {
  const { user } = useAuth()
  const { status } = useRealtime()
  const location = useLocation()
  const { openId } = useLoadInspector()
  const [navOpen, setNavOpen] = useState(false)
  const [creating, setCreating] = useState(false)

  // Fetch every page's code in the background, so a dropped connection can't stop navigation between pages.
  useEffect(() => {
    const id = window.setTimeout(preloadPages, 300)
    return () => window.clearTimeout(id)
  }, [])

  // Picking a destination closes the phone menu.
  useEffect(() => setNavOpen(false), [location.pathname])

  useEffect(() => {
    if (!navOpen) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setNavOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navOpen])

  if (!user) return null
  const newContract = () => {
    setNavOpen(false)
    setCreating(true)
  }

  return (
    <div className="min-h-dvh">
      <aside className="glass fixed inset-y-0 left-0 z-30 hidden w-[248px] border-r border-line lg:block">
        <Sidebar onNewContract={newContract} />
      </aside>

      <header className="glass sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-line px-2 lg:hidden">
        <IconButton label="Open menu" aria-expanded={navOpen} onClick={() => setNavOpen(true)}>
          <MenuIcon aria-hidden className="h-5 w-5" />
        </IconButton>
        <Link to="/" className="rounded-lg px-1">
          <Logo />
        </Link>
      </header>

      {navOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade bg-scrim" onClick={() => setNavOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] bg-surface shadow-float">
            <IconButton label="Close menu" onClick={() => setNavOpen(false)} className="absolute right-2 top-2.5 z-10">
              <X aria-hidden className="h-[18px] w-[18px]" />
            </IconButton>
            <Sidebar onNewContract={newContract} />
          </aside>
        </div>
      )}

      {status === 'reconnecting' && (
        <p role="status" className="glass fixed left-1/2 top-3 z-[60] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-medium text-ink shadow-float">
          <Spinner className="h-3.5 w-3.5 text-warn" />
          Reconnecting. Live updates are paused and will catch up.
        </p>
      )}

      <main className={`lg:pl-[248px] ${openId !== null ? 'xl:pr-[440px]' : ''}`}>
        {/* Keyed by path, so moving to another page clears a crashed one. */}
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<FullPageSpinner />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      <LoadInspector />
      <ContractForm open={creating} onClose={() => setCreating(false)} />
    </div>
  )
}
