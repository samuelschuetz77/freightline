import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, Ellipsis, type LucideIcon } from 'lucide-react'

export interface MenuItem {
  label: string
  onSelect: () => void
  danger?: boolean
  /** A disabled item stays visible and explains itself with `description` (for example "Assign a driver first."). */
  disabled?: boolean
  description?: string | null
  icon?: LucideIcon
  /** Shows a check mark, for a choice among several (the theme). */
  checked?: boolean
  /** Draws a line above this item, to start a new group. */
  separated?: boolean
}

interface MenuProps {
  /** Accessible name for the trigger button. */
  label: string
  items: MenuItem[]
  /** What the trigger button shows. Defaults to a "more" icon. */
  trigger?: ReactNode
  triggerClassName?: string
  header?: string
  /** Open above the trigger instead of below (for a trigger at the bottom of the screen). */
  placement?: 'below' | 'above'
  width?: number
}


/**
 * A small dropdown. The panel is drawn on top of the page (a portal) so a scrolling board column can't clip it.
 * Escape or a click outside closes it.
 */
export function Menu({ label, items, trigger, triggerClassName, header, placement = 'below', width: WIDTH = 240 }: MenuProps) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number }>({ left: 0 })
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [open])

  const toggle = () => {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      const left = Math.max(8, Math.min(rect.right - WIDTH, window.innerWidth - WIDTH - 8))
      setPos(placement === 'above' ? { bottom: window.innerHeight - rect.top + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - WIDTH - 8)) } : { top: rect.bottom + 6, left })
    }
    setOpen((o) => !o)
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={label}
        onClick={toggle}
        className={
          triggerClassName ??
          'inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-fill hover:text-ink'
        }
      >
        {trigger ?? <Ellipsis aria-hidden className="h-[18px] w-[18px]" />}
      </button>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            id={id}
            role="menu"
            style={{ ...pos, width: WIDTH }}
            className="glass fixed z-[70] animate-fade rounded-2xl p-1.5 shadow-float"
          >
            {header && <p className="eyebrow px-2.5 pb-1 pt-1.5">{header}</p>}
            {items.map((item) => (
              <div key={item.label}>
                {item.separated && <div aria-hidden className="mx-2 my-1.5 h-px bg-line" />}
                <button
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false)
                    item.onSelect()
                  }}
                  className={`flex w-full items-start gap-2.5 rounded-[10px] px-2.5 py-2 text-left text-sm disabled:cursor-not-allowed ${
                    item.disabled ? 'text-ink-3' : item.danger ? 'text-danger hover:bg-danger/10' : 'text-ink hover:bg-fill'
                  }`}
                >
                  {item.icon && <item.icon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 opacity-80" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{item.label}</span>
                    {item.description && <span className="mt-0.5 block text-xs font-normal text-ink-2">{item.description}</span>}
                  </span>
                  {item.checked && <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" />}
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
