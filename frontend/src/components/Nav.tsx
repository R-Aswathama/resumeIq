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
        <nav className="flex items-center gap-4">
          <Link to="/" className="text-sm text-slate-600 hover:text-slate-900">
            Analyze
          </Link>
          {!loading && user && (
            <Link to="/reports" className="text-sm text-slate-600 hover:text-slate-900">
              My reports
            </Link>
          )}
          {!loading && user && (
            <Link to="/account" className="text-sm text-slate-600 hover:text-slate-900">
              Account
            </Link>
          )}
          {!loading && status?.sign_in_available && !user && (
            <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className="text-sm font-medium text-brand-700 hover:text-brand-800">
              Sign in
            </Link>
          )}
          {!loading && user && (
            <button type="button" onClick={() => void logout()} className="text-sm font-medium text-slate-700 hover:text-slate-900">
              Sign out
            </button>
          )}
        </nav>
      </div>
    </header>
  )
}
