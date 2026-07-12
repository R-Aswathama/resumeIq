import { Link } from 'react-router-dom'

export default function Nav() {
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
        </nav>
      </div>
    </header>
  )
}
