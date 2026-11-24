import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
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

  const onLoginPage = location.pathname === '/login'
  const nextPath = onLoginPage ? '/' : `${location.pathname}${location.search}`
  const dashboardActive = location.pathname === '/dashboard'
    || location.pathname.startsWith('/resume-editor')
    || location.pathname.startsWith('/resume/')
    || location.pathname === '/reports'
    || /^\/report\/[^/]+\/resume$/.test(location.pathname)
  const vaultActive = location.pathname === '/vault'
  const analyzeActive = location.pathname === '/analyze'
    || (location.pathname.startsWith('/report/') && !/^\/report\/[^/]+\/resume$/.test(location.pathname))
  const accountActive = location.pathname === '/account' || location.pathname === '/settings'

  const activeNavClass =
    'bg-slate-900 font-semibold text-white dark:bg-white dark:text-zinc-950'
  const idleNavClass =
    'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white'

  async function handleLogout() {
    if (signingOut) return
    setSigningOut(true)
    setLogoutError(null)
    try {
      await logout()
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

        <nav className="flex items-center gap-1 sm:gap-1.5" aria-label="Primary navigation">
          {!loading && !user && (
            <Link
              to="/vault"
              aria-current={vaultActive ? 'page' : undefined}
              className={`hidden rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 md:inline-flex ${
                vaultActive ? activeNavClass : idleNavClass
              }`}
            >
              Career Vault
            </Link>
          )}
          {!loading && (
            <Link
              to="/analyze"
              aria-current={analyzeActive ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 sm:text-sm ${
                analyzeActive ? activeNavClass : idleNavClass
              }`}
            >
              <span className="sm:hidden">Analyze</span>
              <span className="hidden sm:inline">Analyze Resume</span>
            </Link>
          )}
          {!loading && (
            <Link
              to={user ? '/dashboard' : '/resume-editor/guest'}
              aria-current={user && dashboardActive ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 sm:text-sm ${
                user && dashboardActive ? activeNavClass : idleNavClass
              }`}
            >
              {user ? 'Dashboard' : 'Create resume'}
            </Link>
          )}
          {!loading && user && (
            <Link
              to="/vault"
              aria-current={vaultActive ? 'page' : undefined}
              className={`hidden items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 sm:inline-flex ${
                vaultActive
                  ? activeNavClass
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white'
              }`}
            >
              {vaultPopulated !== null && (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${vaultPopulated ? 'bg-emerald-500' : 'bg-amber-500'}`}
                />
              )}
              <span>Career Vault</span>
            </Link>
          )}
          {!loading && user && (
            <Link
              to="/account"
              aria-current={accountActive ? 'page' : undefined}
              className={`hidden rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 sm:inline ${
                accountActive ? activeNavClass : idleNavClass
              }`}
            >
              Account
            </Link>
          )}

          <div className="ml-1 flex items-center">
            <ThemeToggle />
          </div>

          {!loading && !user && !onLoginPage && (
            <Link
              to={`/login?next=${encodeURIComponent(nextPath)}`}
              className="ml-1 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-brand-700 sm:text-sm"
            >
              Sign in
            </Link>
          )}
          {!loading && user && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={signingOut}
              className="hidden rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white disabled:cursor-wait disabled:opacity-60 transition-colors duration-150 sm:inline"
            >
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          )}
          {!loading && user && (
            <details className="relative sm:hidden">
              <summary
                aria-label="Account menu"
                className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 bg-white dark:border-zinc-700 dark:bg-zinc-900 text-xl leading-none text-slate-700 dark:text-zinc-300 [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true">⋮</span>
              </summary>
              <div className="absolute right-0 mt-2 grid w-48 overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-1 text-sm shadow-lg">
                <Link
                  to="/dashboard"
                  aria-current={dashboardActive ? 'page' : undefined}
                  onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}
                  className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 ${dashboardActive ? 'bg-brand-50 dark:bg-zinc-800 font-semibold text-brand-700 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}
                >
                  Dashboard
                </Link>
                <Link
                  to="/vault"
                  aria-current={vaultActive ? 'page' : undefined}
                  onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}
                  className={`flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left hover:bg-slate-50 dark:hover:bg-zinc-800 ${vaultActive ? 'bg-brand-50 dark:bg-zinc-800 font-semibold text-brand-700 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}
                >
                  {vaultPopulated !== null && (
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${vaultPopulated ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    />
                  )}
                  <span>Career Vault</span>
                </Link>
                <Link
                  to="/analyze"
                  aria-current={analyzeActive ? 'page' : undefined}
                  onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}
                  className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 ${analyzeActive ? 'bg-brand-50 dark:bg-zinc-800 font-semibold text-brand-700 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}
                >
                  Analyze Resume
                </Link>
                <Link
                  to="/account"
                  aria-current={accountActive ? 'page' : undefined}
                  onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}
                  className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 ${accountActive ? 'bg-brand-50 dark:bg-zinc-800 font-semibold text-brand-700 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}
                >
                  Account
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={signingOut}
                  className="flex min-h-11 items-center px-4 py-2 text-left text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60"
                >
                  {signingOut ? 'Signing out...' : 'Sign out'}
                </button>
              </div>
            </details>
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
