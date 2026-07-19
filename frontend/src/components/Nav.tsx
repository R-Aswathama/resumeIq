import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function Nav() {
  const { user, status, loading, logout } = useAuth()
  const location = useLocation()
  const nextPath = `${location.pathname}${location.search}`

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-semibold text-slate-900">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white shadow-glow">🎯</span>
          <span className="text-lg">
            Resume<span className="text-brand-600">IQ</span>
          </span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-4">
          {!loading && status?.resume_editor_available && (
            <Link
              to={user ? '/resume-editor' : `/login?next=${encodeURIComponent('/resume-editor')}`}
              className="text-xs font-semibold text-brand-700 hover:text-brand-800 sm:text-sm"
            >
              Resume editor
            </Link>
          )}
          {!loading && user && (
            <Link to="/reports" className="hidden text-sm text-slate-600 hover:text-slate-900 sm:inline">
              My reports
            </Link>
          )}
          {!loading && user && (
            <Link to="/account" className="hidden text-sm text-slate-600 hover:text-slate-900 sm:inline">
              Account
            </Link>
          )}
          {!loading && status?.sign_in_available && !user && (
            <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className="text-sm font-medium text-brand-700 hover:text-brand-800">
              Sign in
            </Link>
          )}
          {!loading && user && (
            <button type="button" onClick={() => void logout()} className="hidden text-sm font-medium text-slate-700 hover:text-slate-900 sm:inline">
              Sign out
            </button>
          )}
          {!loading && user && (
            <details className="relative sm:hidden">
              <summary
                aria-label="Account menu"
                className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-lg border border-slate-200 text-xl leading-none text-slate-700 [&::-webkit-details-marker]:hidden"
              >
                <span aria-hidden="true">⋮</span>
              </summary>
              <div className="absolute right-0 mt-2 grid w-40 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg">
                <Link to="/reports" className="px-4 py-2 text-slate-700 hover:bg-slate-50">My reports</Link>
                <Link to="/account" className="px-4 py-2 text-slate-700 hover:bg-slate-50">Account</Link>
                <button type="button" onClick={() => void logout()} className="px-4 py-2 text-left text-slate-700 hover:bg-slate-50">
                  Sign out
                </button>
              </div>
            </details>
          )}
        </nav>
      </div>
    </header>
  )
}
