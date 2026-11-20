import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../theme/ThemeContext'

interface ThemeToggleProps {
  className?: string
  showLabel?: boolean
}

export default function ThemeToggle({ className = '', showLabel = false }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme()
  const label = isDark ? 'Switch to light mode' : 'Switch to dark mode'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 text-slate-600 shadow-xs transition-colors hover:bg-slate-100 hover:text-slate-900 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white ${className}`}
    >
      {isDark ? (
        <Moon className="h-4 w-4 transition-transform duration-150" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4 transition-transform duration-150" aria-hidden="true" />
      )}
      {showLabel && <span className="text-xs font-medium">{isDark ? 'Dark' : 'Light'}</span>}
    </button>
  )
}
