import { Link } from 'react-router-dom'

const LINKS = {
  linkedin: 'https://www.linkedin.com/in/rasharma5076/',
  github: 'https://github.com/R-Aswathama',
}

export default function Footer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer className="mt-12 border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a0a0a] transition-colors">
        <div className="mx-auto flex w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 sm:px-6 lg:px-8 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
          <span>© 2026 TryResumeIQ</span>
          <Link to="/settings" className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Settings</Link>
          <Link to="/privacy" className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Privacy</Link>
        </div>
      </footer>
    )
  }

  return (
    <footer className="mt-12 border-t border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/80 transition-colors">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-slate-700 dark:text-slate-300">© 2026 TryResumeIQ</span>
          <span aria-hidden="true">·</span>
          <span>Rahul Sharma</span>
        </div>

        <nav className="flex flex-wrap items-center gap-4 font-medium text-slate-600 dark:text-slate-400" aria-label="Footer product links">
          <Link to="/resume-editor/guest" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Resume builder</Link>
          <Link to="/analyze" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Resume checker</Link>
          <Link to="/" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">All tools</Link>
          <Link to="/settings" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Settings</Link>
          <Link to="/privacy" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">Privacy</Link>
          <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="hover:text-slate-900 dark:hover:text-white transition-colors">GitHub</a>
          <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors">LinkedIn</a>
        </nav>
      </div>
    </footer>
  )
}
