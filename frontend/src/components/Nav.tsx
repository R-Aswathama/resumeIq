import { useEffect, useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function Nav() {
  const { user, status, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const onLoginPage = location.pathname === '/login'
  const nextPath = onLoginPage ? '/' : `${location.pathname}${location.search}`
  const resumeActive = location.pathname.startsWith('/resume-editor')
    || location.pathname.startsWith('/resume/')
    || /^\/report\/[^/]+\/resume$/.test(location.pathname)
  const reportsActive = location.pathname === '/reports'
    || (/^\/report\/[^/]+$/.test(location.pathname) && !resumeActive)
  const accountActive = location.pathname === '/account'
  const publicLinks = [
    { label: 'Resume builder', to: '/resume-builder', active: location.pathname === '/resume-builder' },
    { label: 'Resume checker', to: '/#analyze', active: location.pathname === '/' && location.hash === '#analyze' },
    { label: 'All tools', to: '/#resume-toolkit', active: location.pathname === '/' && location.hash === '#resume-toolkit' },
    { label: 'How it works', to: '/resume-builder#how-it-works', active: false },
  ]

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname, location.search, location.hash, user])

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
    <header
      className="sticky top-0 z-20 border-b border-slate-200 bg-white/95"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false)
          menuButton.current?.focus()
        }
      }}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-y-2 px-4 py-3">
        <Link to="/" className="flex min-w-0 items-center gap-2 font-semibold text-slate-900">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-600 text-white shadow-glow">🎯</span>
          <span className="min-w-0 text-base tracking-tight [overflow-wrap:anywhere] sm:text-lg">
            TryResume<span className="text-brand-600">IQ</span>
          </span>
        </Link>
        <nav aria-label="Main navigation" className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-4">
          {!user && (
            <>
              <div className="hidden min-w-0 flex-wrap items-center gap-1 md:flex">
                {publicLinks.map((item) => (
                  <Link key={item.label} to={item.to} aria-current={item.active ? 'page' : undefined} className={`journey-btn-quiet no-underline ${item.active ? 'text-brand-700' : 'text-slate-600'}`}>
                    {item.label}
                  </Link>
                ))}
              </div>
              <button
                ref={menuButton}
                type="button"
                aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
                aria-expanded={menuOpen}
                aria-controls="public-mobile-navigation"
                onClick={() => setMenuOpen((open) => !open)}
                className="journey-btn-secondary h-11 w-11 px-2 md:hidden"
              >
                {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            </>
          )}
          {!loading && user && status?.resume_editor_available && (
            <Link
              to="/resume-editor"
              aria-label="My resumes"
              aria-current={resumeActive ? 'page' : undefined}
              className={`journey-btn-quiet no-underline ${resumeActive ? 'text-brand-700' : 'text-slate-600 hover:text-slate-900'}`}
            >
              <span className="sm:hidden">Resumes</span><span className="hidden sm:inline">My resumes</span>
            </Link>
          )}
          {!loading && user && (
            <Link to="/reports" aria-current={reportsActive ? 'page' : undefined} className={`hidden text-sm sm:inline ${reportsActive ? 'font-semibold text-brand-700' : 'text-slate-600 hover:text-slate-900'}`}>
              My reports
            </Link>
          )}
          {!loading && user && (
            <Link to="/account" aria-current={accountActive ? 'page' : undefined} className={`hidden text-sm sm:inline ${accountActive ? 'font-semibold text-brand-700' : 'text-slate-600 hover:text-slate-900'}`}>
              Account
            </Link>
          )}
          {!loading && status?.sign_in_available && !user && !onLoginPage && (
            <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className="journey-btn-quiet no-underline">
              Sign in
            </Link>
          )}
          {!loading && user && (
            <button type="button" onClick={() => void handleLogout()} disabled={signingOut} className="hidden text-sm font-medium text-slate-700 hover:text-slate-900 disabled:cursor-wait disabled:opacity-60 sm:inline">
              {signingOut ? 'Signing out...' : 'Sign out'}
            </button>
          )}
          {!loading && user && (
            <details className="relative sm:hidden">
              <summary
                aria-label="Account menu"
                className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 text-xl leading-none text-slate-700 [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true">⋮</span>
              </summary>
              <div className="absolute right-0 mt-2 grid w-40 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg">
                <Link to="/reports" aria-current={reportsActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 ${reportsActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700'}`}>My reports</Link>
                <Link to="/account" aria-current={accountActive ? 'page' : undefined} className={`flex min-h-11 items-center px-4 py-2 hover:bg-slate-50 ${accountActive ? 'bg-brand-50 font-semibold text-brand-700' : 'text-slate-700'}`}>Account</Link>
                <button type="button" onClick={() => void handleLogout()} disabled={signingOut} className="flex min-h-11 items-center px-4 py-2 text-left text-slate-700 hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60">
                  {signingOut ? 'Signing out...' : 'Sign out'}
                </button>
              </div>
            </details>
          )}
        </nav>
      </div>
      {!user && menuOpen && (
        <nav id="public-mobile-navigation" aria-label="Mobile product navigation" className="grid gap-1 border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          {publicLinks.map((item) => (
            <Link key={item.label} to={item.to} aria-current={item.active ? 'page' : undefined} onClick={() => setMenuOpen(false)} className="journey-btn-quiet justify-start no-underline">
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      {logoutError && (
        <div className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-center text-sm text-rose-800" role="alert">
          {logoutError}
        </div>
      )}
    </header>
  )
}
