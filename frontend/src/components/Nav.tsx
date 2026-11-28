import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import { getCareerVault } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import BrandLogo from './BrandLogo'
import ThemeToggle from './ThemeToggle'

export default function Nav() {
  const { user, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [vaultPopulated, setVaultPopulated] = useState<boolean | null>(null)

  useEffect(() => {
    if (!user) {
      setVaultPopulated(null)
      return
    }
    let active = true
    Promise.resolve(typeof getCareerVault === 'function' ? getCareerVault() : null)
      .then((vault) => {
        if (!active || !vault) return
        const hasRaw = Boolean(vault.raw_content && vault.raw_content.trim().length > 0)
        const hasRecords = Array.isArray(vault.records) && vault.records.length > 0
        setVaultPopulated(hasRaw || hasRecords)
      })
      .catch(() => {})

    const handleVaultEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ hasContent?: boolean; raw_content?: string }>).detail
      if (!detail) return
      if (typeof detail.hasContent === 'boolean') {
        setVaultPopulated(detail.hasContent)
      } else if (typeof detail.raw_content === 'string') {
        setVaultPopulated(detail.raw_content.trim().length > 0)
      }
    }

    window.addEventListener('tryresumeiq:vault-updated', handleVaultEvent)
    return () => {
      active = false
      window.removeEventListener('tryresumeiq:vault-updated', handleVaultEvent)
    }
  }, [user])

  const [menuOpen, setMenuOpen] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setMenuOpen(false)
  }, [location.key, user?.id])

  useEffect(() => {
    if (!menuOpen) return
    function closeOnOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress)
  }, [menuOpen])

  const onLoginPage = location.pathname === '/login'
  const nextPath = onLoginPage ? '/' : `${location.pathname}${location.search}`
  const dashboardActive = location.pathname === '/dashboard'
    || location.pathname.startsWith('/resume-editor')
    || location.pathname.startsWith('/resume/')
    || location.pathname === '/reports'
    || /^\/report\/[^/]+\/resume$/.test(location.pathname)
  const vaultActive = location.pathname === '/vault'
  const analyzeActive = location.pathname === ANALYZE_PATH
    || (location.pathname.startsWith('/report/') && !/^\/report\/[^/]+\/resume$/.test(location.pathname))
  const accountActive = location.pathname === '/account' || location.pathname === '/settings'

  const activeNavClass =
    'bg-slate-900 font-semibold text-white dark:bg-white dark:text-zinc-950'
  const idleNavClass =
    'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white'

  const destinations = [
    ...(!user ? [{ to: '/vault', label: 'Career Vault', active: vaultActive }] : []),
    { to: ANALYZE_PATH, label: 'Analyze Resume', active: analyzeActive },
    {
      to: user ? '/dashboard' : '/resume-editor/guest',
      label: user ? 'Dashboard' : 'Create resume',
      active: user ? dashboardActive : location.pathname === '/resume-editor/guest',
    },
    ...(user ? [
      { to: '/vault', label: 'Career Vault', active: vaultActive },
      { to: '/account', label: 'Account', active: accountActive },
    ] : []),
  ]

  async function handleLogout() {
    if (signingOut) return
    setSigningOut(true)
    setLogoutError(null)
    try {
      await logout()
      setSigningOut(false)
      navigate('/', { replace: true })
    } catch (caught) {
      setLogoutError(caught instanceof Error ? caught.message : 'Could not sign out.')
      setSigningOut(false)
    }
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-[#FAF9F7]/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90 transition-colors">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
        <Link to="/" className="flex items-center shrink-0" aria-label="TryResumeIQ Home">
          <BrandLogo variant="full" size="md" />
        </Link>

        <nav
          ref={navRef}
          aria-label="Primary navigation"
          className="relative flex items-center gap-1.5"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && menuOpen) {
              setMenuOpen(false)
              menuButtonRef.current?.focus()
            }
          }}
        >
          <button
            type="button"
            ref={menuButtonRef}
            aria-expanded={menuOpen}
            aria-controls="primary-destinations"
            onClick={() => setMenuOpen(!menuOpen)}
            className="min-h-11 rounded-lg px-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800 lg:hidden"
          >
            Menu
          </button>
          <div
            id="primary-destinations"
            className={`${menuOpen ? 'grid' : 'hidden'} absolute right-0 top-full z-30 mt-2 max-h-[calc(100dvh-4.5rem)] w-52 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 lg:contents`}
          >
            {!loading && destinations.map(({ to, label, active }) => (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-11 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors lg:min-h-0 ${active ? activeNavClass : idleNavClass}`}
              >
                {user && to === '/vault' && vaultPopulated !== null && (
                  <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${vaultPopulated ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                )}
                {label}
              </Link>
            ))}
            <ThemeToggle className="min-h-11 lg:min-h-0" showLabel />
            {!loading && user && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={signingOut}
                className={`min-h-11 rounded-md px-3 py-1.5 text-left text-sm font-medium disabled:cursor-wait disabled:opacity-60 lg:min-h-0 ${idleNavClass}`}
              >
                {signingOut ? 'Signing out...' : 'Sign out'}
              </button>
            )}
          </div>
          {!loading && !user && !onLoginPage && (
            <Link
              to={`/login?next=${encodeURIComponent(nextPath)}`}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg bg-brand-600 px-2.5 text-sm font-semibold text-white hover:bg-brand-700 lg:min-h-0 lg:px-4 lg:py-2"
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
      {logoutError && (
        <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-center text-sm text-rose-800" role="alert">
          {logoutError}
        </div>
      )}
    </header>
  )
}
