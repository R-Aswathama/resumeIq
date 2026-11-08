import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

export type Theme = 'light' | 'dark' | 'system'

interface ThemeContextValue {
  theme: Theme
  isDark: boolean
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined)

const STORAGE_KEY = 'theme'

function getInitialTheme(): Theme {
  if (typeof window === 'undefined') return 'light'
  const stored = localStorage.getItem(STORAGE_KEY)
  if (stored === 'light' || stored === 'dark' || stored === 'system') {
    return stored
  }
  return 'light'
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false
    const initial = getInitialTheme()
    if (initial === 'dark') return true
    if (initial === 'light') return false
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  })

  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia?.('(prefers-color-scheme: dark)')

    function applyTheme() {
      const activeIsDark =
        theme === 'dark' || (theme === 'system' && Boolean(media?.matches))

      setIsDark(activeIsDark)

      if (activeIsDark) {
        root.classList.add('dark')
        root.style.colorScheme = 'dark'
      } else {
        root.classList.remove('dark')
        root.style.colorScheme = 'light'
      }
    }

    applyTheme()

    if (theme === 'system') {
      localStorage.removeItem(STORAGE_KEY)
    } else {
      localStorage.setItem(STORAGE_KEY, theme)
    }

    if (!media) return
    const listener = () => {
      if (theme === 'system') {
        applyTheme()
      }
    }

    media.addEventListener?.('change', listener)
    return () => media.removeEventListener?.('change', listener)
  }, [theme])

  function setTheme(newTheme: Theme) {
    setThemeState(newTheme)
  }

  function toggleTheme() {
    setThemeState((current) => {
      const currentlyDark =
        current === 'dark' ||
        (current === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
      return currentlyDark ? 'light' : 'dark'
    })
  }

  return (
    <ThemeContext.Provider value={{ theme, isDark, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

const defaultThemeValue: ThemeContextValue = {
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext)
  return context ?? defaultThemeValue
}
