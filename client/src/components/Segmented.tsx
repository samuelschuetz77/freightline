import type { LucideIcon } from 'lucide-react'

interface SegmentedProps<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; icon?: LucideIcon }[]
}

/** Two or three choices side by side, one of them always on (Board or Map). */
export function Segmented<T extends string>({ label, value, onChange, options }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-9 shrink-0 rounded-full bg-fill p-0.5">
      {options.map(({ value: v, label: text, icon: Icon }) => {
        const on = v === value
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
              on ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(0_0_0/0.14)] dark:bg-fill-2' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {Icon && <Icon aria-hidden className="h-3.5 w-3.5" />}
            {text}
          </button>
        )
      })}
    </div>
  )
}
