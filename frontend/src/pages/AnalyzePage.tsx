import { ArrowRight, CheckCircle2, Database, Lock, ScanSearch, ShieldCheck } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import AnalyzeForm from '../components/AnalyzeForm'

export default function AnalyzePage() {
  const { user, loading: authLoading, signIn } = useAuth()
  const location = useLocation()

  const resumeId = new URLSearchParams(location.search).get('resumeId')

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-6xl py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 sm:p-8 shadow-xs">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 dark:bg-brand-950/40 border border-brand-200/80 dark:border-brand-800/70 px-3 py-1 text-xs font-semibold text-brand-800 dark:text-brand-300 mb-4">
              <ScanSearch className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <span>AI Resume Analyzer</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              Sign in to analyze your resume
            </h1>
            <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400">
              Compare your resume against any job description for ATS keyword fit, missing skills, and evidence-backed rewrites grounded in your Career Vault.
            </p>

            <div className="mt-5 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">What you get</h2>
              <ul className="mt-3 space-y-2.5">
                <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                  <span className="leading-snug">Top 3 high-impact fixes paired with exact job-description quotes and before/after diffs.</span>
                </li>
                <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                  <span className="leading-snug">Automatic Career Vault matching that surfaces verified metrics missing from your draft.</span>
                </li>
                <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                  <span className="leading-snug">One-click accept into the Resume Builder and private report tracking.</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              className="mt-6 w-full min-h-12 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-xs transition-colors duration-150 flex items-center justify-center gap-2"
              onClick={() => signIn(location.pathname + location.search)}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>Continue to sign in</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-400">
              <span>
                Need a resume first without an account?{' '}
                <Link
                  to="/resume-editor/guest"
                  className="font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300 underline underline-offset-2"
                >
                  Build one free from scratch
                </Link>
              </span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Private workspace
              </span>
            </div>
          </section>

          <aside className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 space-y-4 shadow-xs" aria-label="Sample analysis output preview">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Sample High-Impact Fix</div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                  Quantify vague bullet with verified Career Vault proof
                </h2>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">ATS Fit</div>
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  84<span className="text-xs font-normal text-slate-500">/100</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-3 text-xs text-slate-700 dark:text-zinc-300">
              <span className="font-semibold text-slate-900 dark:text-white">JD requirement:</span>{' '}
              "Familiarity with Redis caching, rate limiting, and distributed systems."
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/50 p-3.5">
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">Current resume line</div>
                <p className="text-sm text-slate-600 dark:text-zinc-400">
                  Built backend APIs and improved database queries during internship.
                </p>
              </div>
              <div className="rounded-lg border border-brand-200 dark:border-brand-800/60 bg-brand-50/50 dark:bg-brand-950/25 p-3.5">
                <div className="text-xs font-semibold text-brand-900 dark:text-brand-200 mb-1">
                  Suggested rewrite (from Vault)
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                  Designed a Redis sliding-window rate limiter handling 12,000 req/s with sub-4ms p99 latency under burst load.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Analyze your resume
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-600 dark:text-zinc-400">
            Match your resume against a job description and pull missing proof directly from your Career Vault.
          </p>
        </div>
        <Link
          to="/vault"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
        >
          <Database className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          <span>Open Career Vault</span>
        </Link>
      </div>

      <AnalyzeForm key={resumeId} initialResumeId={resumeId} />
    </div>
  )
}
