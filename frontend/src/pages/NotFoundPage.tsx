import { Link } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import { useAuth } from '../auth/AuthContext'
import { BrandMark } from '../components/BrandLogo'

export default function NotFoundPage() {
  const { user } = useAuth()

  return (
    <div className="relative min-h-[calc(100dvh-12rem)] flex items-center justify-center px-4 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-12 text-center shadow-sm dark:shadow-none">
        <div className="mx-auto mb-6 flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-3xl bg-slate-900 dark:bg-zinc-950 border border-slate-800 dark:border-zinc-800 shadow-sm">
          <BrandMark size={88} animated />
        </div>

        {/* Large Wordmark & Tagline */}
        <div className="mb-5">
          <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            TryResume<span className="text-brand-600 dark:text-brand-400">IQ</span>
          </div>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-zinc-400">
            Career Trajectory Platform
          </p>
        </div>

        <div className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-zinc-400 mb-1">
          404 · PAGE NOT FOUND
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-zinc-100">
          This page does not exist
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
          The link may be outdated, moved, or the web address may have a typo.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to={user ? '/resume-editor' : '/'} className="w-full sm:w-auto btn-primary px-6 py-3 text-sm font-bold">
            {user ? 'Go to my resumes' : 'Go to homepage'}
          </Link>
          <Link to={ANALYZE_PATH} className="w-full sm:w-auto btn-outline px-6 py-3 text-sm font-semibold">
            Analyze a resume
          </Link>
        </div>
      </section>
    </div>
  )
}