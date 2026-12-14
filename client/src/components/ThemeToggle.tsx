import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { IconButton } from './Button'

/** One tap between light and dark. (The account menu also offers "match the system".) */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, setPreference } = useTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <IconButton label={`Switch to ${next} mode`} onClick={() => setPreference(next)} className={className}>
      {theme === 'dark' ? <Sun aria-hidden className="h-[18px] w-[18px]" /> : <Moon aria-hidden className="h-[18px] w-[18px]" />}
    </IconButton>
  )
}
