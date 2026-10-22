import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import ThemeToggle from './ThemeToggle'
import CareerVaultModal from './ResumeEditor/CareerVaultModal'
import BrandLogo from './BrandLogo'

export default function Nav() {
  const { user, status, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const onLoginPage = location.pathname === '/login'
  const nextPath = onLoginPage ? '/' : `${location.pathname}${location.search}`
  const resumeActive = location.pathname.startsWith('/resume-editor')
    || location.pathname.startsWith('/resume/')
    || /^\/report\/[^/]+\/resume$/.test(location.pathname)
  const reportsActive = location.pathname === '/reports'
    || (/^\/report\/[^/]+$/.test(location.pathname) && !resumeActive)
  const outreachActive = location.pathname.startsWith('/outreach')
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
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-[#0a0a0a]/85 transition-colors">

      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center" aria-label="TryResumeIQ Home">
          <BrandLogo variant="full" size="md" />
        </Link>
        <nav className="flex items-center gap-2 sm:gap-4">
          {!loading && !user && (
            <Link to="/analyze" className="text-xs font-medium text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400 transition-colors sm:text-sm">
              <span className="sm:hidden">Analyze</span><span className="hidden sm:inline">Analyze resume</span>
            </Link>
          )}
          {!loading && (
            <Link
              to={user ? '/resume-editor' : '/resume-editor/guest'}
              aria-current={user && resumeActive ? 'page' : undefined}
              className={`text-xs font-medium transition-colors sm:text-sm ${user && resumeActive ? 'text-brand-600 dark:text-brand-400 font-semibold' : 'text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400'}`}
            >
              {user ? 'My resumes' : 'Create resume'}
            </Link>
          )}
          {!loading && user && (
            <Link to="/reports" aria-current={reportsActive ? 'page' : undefined} className={`hidden text-sm sm:inline font-medium transition-colors ${reportsActive ? 'text-brand-600 dark:text-brand-400 font-semibold' : 'text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400'}`}>
              My reports
            </Link>
          )}
          {!loading && user && (
            <Link
              to="/outreach"
              aria-current={outreachActive ? 'page' : undefined}
              className={`hidden text-sm md:inline font-medium transition-colors ${outreachActive ? 'text-brand-600 dark:text-brand-400 font-semibold' : 'text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400'}`}
            >
              Outreach
            </Link>
          )}
          {!loading && user && (
            <button
              type="button"
              onClick={() => setVaultModalOpen(true)}
              className="hidden text-sm sm:inline font-medium transition-colors text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400"
            >
              Career Vault
            </button>
          )}
          {!loading && user && (
            <Link to="/account" aria-current={accountActive ? 'page' : undefined} className={`hidden text-sm sm:inline font-medium transition-colors ${accountActive ? 'text-brand-600 dark:text-brand-400 font-semibold' : 'text-slate-600 hover:text-brand-600 dark:text-slate-300 dark:hover:text-brand-400'}`}>
              Account
            </Link>
          )}

          <ThemeToggle />

          {!loading && !user && !onLoginPage && (
            <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className="text-xs sm:text-sm font-bold text-white bg-brand-600 hover:bg-brand-700 transition-colors px-4 py-2 rounded-full shadow-sm ml-1">
              Sign in
            </Link>
          )}
          {!loading && user && (
            <button type="button" onClick={() => void handleLogout()} disabled={signingOut} className="hidden text-sm font-medium text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white disabled:cursor-wait disabled:opacity-60 sm:inline">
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
              <div className="absolute right-0 mt-2 grid w-44 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 py-1 text-sm shadow-lg">
                <Link to="/reports" aria-current={reportsActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 ${reportsActive ? 'bg-brand-50 dark:bg-brand-950 font-semibold text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-300'}`}>My reports</Link>
                <Link to="/outreach" aria-current={outreachActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 ${outreachActive ? 'bg-brand-50 dark:bg-brand-950 font-semibold text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-300'}`}>Recruiter outreach</Link>
                <button
                  type="button"
                  onClick={(e) => {
                    const details = e.currentTarget.closest('details')
                    if (details) details.removeAttribute('open')
                    setVaultModalOpen(true)
                  }}
                  className="flex min-h-11 w-full items-center px-4 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Career Vault
                </button>
                <Link to="/account" aria-current={accountActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 ${accountActive ? 'bg-brand-50 dark:bg-brand-950 font-semibold text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-300'}`}>Account</Link>
                <button type="button" onClick={() => void handleLogout()} disabled={signingOut} className="flex min-h-11 items-center px-4 py-2 text-left text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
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
      />
    )}
    </>
  )
}

