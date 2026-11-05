import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { BrandMark } from '../components/BrandLogo'

export default function NotFoundPage() {
  const { user } = useAuth()

  return (
    <div className="relative min-h-[calc(100dvh-12rem)] flex items-center justify-center px-4 py-12">
      {/* Ambient background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[34rem] h-[34rem] bg-brand-500/10 dark:bg-brand-500/15 rounded-full blur-[140px] pointer-events-none -z-10" />

      <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl p-8 sm:p-12 text-center shadow-2xl shadow-slate-900/15 dark:shadow-slate-950/60">
        {/* Prominent Large Hero Logo Badge */}
        <div className="relative mx-auto mb-6 flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 border border-slate-700/80 shadow-2xl shadow-brand-500/25 group transition-all duration-300 hover:scale-105 hover:border-brand-500/50 hover:shadow-brand-500/40 cursor-pointer">
          <BrandMark size={88} animated />
          <div className="absolute inset-0 rounded-3xl bg-brand-400/20 filter blur-xl pointer-events-none opacity-70 group-hover:opacity-100 transition-opacity" />
        </div>

        {/* Large Wordmark & Tagline */}
        <div className="mb-5">
          <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            TryResume<span className="text-brand-600 dark:text-brand-400">IQ</span>
          </div>
          <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
            Career Trajectory Platform
          </p>
        </div>

        <div className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400 mb-1">
          404 · PAGE NOT FOUND
        </div>
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          This page does not exist
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
          The link may be outdated, moved, or the web address may have a typo.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link to={user ? '/resume-editor' : '/'} className="w-full sm:w-auto btn-primary px-6 py-3 text-sm font-bold shadow-lg shadow-brand-500/20">
            {user ? 'Go to my resumes' : 'Go to homepage'}
          </Link>
          <Link to="/#analyze" className="w-full sm:w-auto btn-outline px-6 py-3 text-sm font-semibold">
            Analyze a resume
          </Link>
        </div>
      </section>
    </div>
  )
}