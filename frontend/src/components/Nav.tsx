import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getCareerVault } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import CareerVaultModal from './ResumeEditor/CareerVaultModal'
import BrandLogo from './BrandLogo'
import ThemeToggle from './ThemeToggle'

export default function Nav() {
  const { user, status, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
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
        setVaultPopulated(Boolean(vault.raw_content && vault.raw_content.trim().length > 0))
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
  const accountActive = location.pathname === '/account'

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
    <>
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90 transition-colors">

      <div className="mx-auto flex w-full items-center justify-between px-4 sm:px-6 lg:px-8 py-3">
        <Link to="/" className="flex items-center" aria-label="TryResumeIQ Home">
          <BrandLogo variant="full" size="md" />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-1.5">
          {!loading && !user && (
            <Link
              to="/analyze"
              className="rounded-full px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-600 active:scale-[0.97] dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-brand-400 transition-[background-color,color,transform] duration-150 ease-out sm:text-sm"
            >
              <span className="sm:hidden">Analyze</span><span className="hidden sm:inline">Analyze resume</span>
            </Link>
          )}
          {!loading && (
            <Link
              to={user ? '/dashboard' : '/resume-editor/guest'}
              aria-current={user && dashboardActive ? 'page' : undefined}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] sm:text-sm ${
                user && dashboardActive
                  ? 'bg-slate-100 font-semibold text-brand-700 dark:bg-white/10 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
              }`}
            >
              {user ? 'Dashboard' : 'Create resume'}
            </Link>
          )}
          {!loading && user && (
            <button
              type="button"
              onClick={() => setVaultModalOpen(true)}
              className="hidden items-center gap-1.5 rounded-full border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.97] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white transition-[background-color,border-color,color,transform] duration-150 ease-out sm:inline-flex"
            >
              {vaultPopulated !== null && (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${vaultPopulated ? 'bg-emerald-500' : 'bg-amber-500'}`}
                />
              )}
              <span>Career Vault</span>
            </button>
          )}
          {!loading && user && (
            <Link
              to="/account"
              aria-current={accountActive ? 'page' : undefined}
              className={`hidden rounded-full px-3 py-1.5 text-sm font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] sm:inline ${
                accountActive
                  ? 'bg-slate-100 font-semibold text-brand-700 dark:bg-white/10 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white'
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
              className="ml-1 rounded-full bg-brand-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition-[background-color,transform] duration-150 ease-out hover:bg-brand-700 active:scale-[0.97] sm:text-sm"
            >
              Sign in
            </Link>
          )}
          {!loading && user && (
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={signingOut}
              className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.97] dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-white disabled:cursor-wait disabled:opacity-60 transition-[background-color,color,transform] duration-150 ease-out sm:inline"
            >
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          )}
          {!loading && user && (
            <details className="relative sm:hidden">
              <summary
                aria-label="Account menu"
                className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 dark:border-slate-700 text-xl leading-none text-slate-700 dark:text-slate-300 [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true">⋮</span>
              </summary>
              <div className="absolute right-0 mt-2 grid w-44 overflow-hidden rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-1 text-sm shadow-lg">
                <Link to="/dashboard" aria-current={dashboardActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 ${dashboardActive ? 'bg-brand-50 dark:bg-zinc-800 font-semibold text-brand-700 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}>Dashboard</Link>
                <button
                  type="button"
                  onClick={(e) => {
                    const details = e.currentTarget.closest('details')
                    if (details) details.removeAttribute('open')
                    setVaultModalOpen(true)
                  }}
                  className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-left text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800"
                >
                  {vaultPopulated !== null && (
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${vaultPopulated ? 'bg-emerald-500' : 'bg-amber-500'}`}
                    />
                  )}
                  <span>Career Vault</span>
                </button>
                <Link to="/account" aria-current={accountActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-zinc-800 ${accountActive ? 'bg-brand-50 dark:bg-zinc-800 font-semibold text-brand-700 dark:text-white' : 'text-slate-700 dark:text-zinc-300'}`}>Account</Link>
                <button type="button" onClick={() => void handleLogout()} disabled={signingOut} className="flex min-h-11 items-center px-4 py-2 text-left text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:cursor-wait disabled:opacity-60">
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
    {vaultModalOpen && (
      <CareerVaultModal
        open={vaultModalOpen}
        onClose={() => setVaultModalOpen(false)}
        onVaultUpdated={(hasContent) => setVaultPopulated(hasContent)}
      />
    )}
    </>
  )
}

