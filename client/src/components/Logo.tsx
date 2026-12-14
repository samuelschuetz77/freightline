/** The FreightLine mark and name. */
export function Logo({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'h-10 w-10' : 'h-7 w-7'
  return (
    <span className={`inline-flex items-center font-semibold tracking-tight text-ink ${size === 'lg' ? 'gap-3 text-2xl' : 'gap-2.5 text-[17px]'}`}>
      <svg viewBox="0 0 32 32" className={box} aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--accent)" />
        <path d="M7 20.5v-9a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v9H7Zm12-6.5h3.4a1 1 0 0 1 .8.4l2.1 2.8a1 1 0 0 1 .2.6v2.7H19V14Z" fill="#fff" />
        <circle cx="11.5" cy="21.5" r="2.2" fill="#fff" stroke="var(--accent)" strokeWidth="1.4" />
        <circle cx="21.5" cy="21.5" r="2.2" fill="#fff" stroke="var(--accent)" strokeWidth="1.4" />
      </svg>
      FreightLine
    </span>
  )
}
