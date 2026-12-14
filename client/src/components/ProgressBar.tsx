interface ProgressBarProps {
  /** 0 to 100. */
  value: number
  label: string
  tone?: 'accent' | 'good'
  className?: string
}

const TONE = { accent: 'bg-accent', good: 'bg-st-delivered' }

export function ProgressBar({ value, label, tone = 'accent', className = '' }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={`h-1.5 w-full overflow-hidden rounded-full bg-fill-2 ${className}`}
    >
      <div className={`h-full rounded-full transition-[width] duration-700 ease-linear ${TONE[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  )
}
