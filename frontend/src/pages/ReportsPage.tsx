import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import { useAuth } from '../auth/AuthContext'
import { getOwnedReports } from '../api/client'
import type { ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

function ReportsLoading() {
  return (
    <div className="py-8" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your reports</span>
      <div className="animate-pulse space-y-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 dark:border-slate-800/80 dark:bg-slate-900/60">
            <div className="h-11 w-11 rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="flex-1">
              <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-3 h-3 w-1/4 rounded bg-slate-100 dark:bg-slate-700" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ReportsPage() {
  const { user, status, loading, signIn } = useAuth()
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reportsLoading, setReportsLoading] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    if (!user) return
    let active = true
    setReportsLoading(true)
    setError(null)
    getOwnedReports(undefined, user)
      .then((data) => { if (active) setReports(data) })
      .catch((err: Error) => { if (active) setError(err.message || 'Could not load your reports.') })
      .finally(() => { if (active) setReportsLoading(false) })
    return () => { active = false }
  }, [reloadToken, user])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account…</div>
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-9 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 border border-brand-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-brand-400">
            <BarChart3 className="h-7 w-7" aria-hidden="true" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight dark:text-white">Your reports stay with your account</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 max-w-sm mx-auto dark:text-zinc-400">
            Sign in to keep a private history of your readiness reports.
          </p>

          {status?.sign_in_available ? (
            <button
              type="button"
              className="mt-6 w-full min-h-12 rounded-2xl bg-slate-900 hover:bg-brand-600 text-white font-bold text-sm shadow-xs transition-colors duration-150 ease-out flex items-center justify-center gap-2 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              onClick={() => signIn('/reports')}
            >
              <span>Sign in to view reports</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <Link
              to={ANALYZE_PATH}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-slate-900 hover:bg-brand-600 text-sm font-bold text-white shadow-xs transition-colors duration-150 ease-out active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Back to analysis
            </Link>
          )}
        </section>
      </div>
    )
  }

  return (
    <section className="relative mx-auto max-w-4xl py-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-6 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold tracking-wider text-slate-700 uppercase dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            REPORT ARCHIVE
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">Your reports</h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-zinc-400">Private readiness reports created from your account.</p>
        </div>
        <Link
          to={ANALYZE_PATH}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors duration-150 ease-out active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          New analysis
        </Link>
      </div>

      {reportsLoading && <ReportsLoading />}
      {!reportsLoading && error && (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-6 dark:border-rose-900/60 dark:bg-rose-950/40" role="alert">
          <h2 className="font-semibold text-rose-900 dark:text-rose-200">Could not load your reports</h2>
          <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">{error}</p>
          <button
            type="button"
            onClick={() => setReloadToken((value) => value + 1)}
            className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 transition-transform duration-150 ease-out hover:text-rose-900 active:scale-[0.98] dark:text-rose-300 dark:hover:text-rose-200"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </div>
      )}
      {!reportsLoading && !error && reports.length === 0 && (
        <div className="mt-8 rounded-3xl border border-slate-200/80 bg-white px-5 py-12 text-center shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">No reports yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-zinc-400">Analyze a resume against a job description to create your first private report.</p>
          <Link
            to={ANALYZE_PATH}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors duration-150 ease-out active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Run an analysis →
          </Link>
        </div>
      )}
      {!reportsLoading && !error && reports.length > 0 && (
        <div className="mt-4 space-y-3">
          {reports.map((report) => (
            <div
              key={report.id}
              className="group flex flex-col items-stretch gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-[transform,box-shadow,border-color] duration-150 ease-out hover:border-slate-300 hover:shadow-md active:scale-[0.99] dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700 sm:flex-row sm:items-center sm:justify-between"
            >
              <Link to={`/report/${report.id}`} className="group/item flex min-w-0 flex-1 items-center gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-xs transition group-hover/item:border-brand-500/40 group-hover/item:bg-brand-500/10 group-hover/item:text-brand-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:group-hover/item:border-zinc-700 dark:group-hover/item:bg-zinc-800 dark:group-hover/item:text-white">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-slate-900 transition group-hover/item:text-brand-600 dark:text-white dark:group-hover/item:text-zinc-200">{reportLabel(report)}</span>
                  <span className="mt-1 block text-sm text-slate-500 dark:text-zinc-400">
                    {report.target_company && report.target_role ? `${report.target_company} · ` : ''}
                    {new Date(report.created_at).toLocaleDateString()}
                  </span>
                </span>
              </Link>
              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:shrink-0">
                {report.overall_match !== null && report.overall_match !== undefined && (
                  <span className="rounded-full border border-brand-500/25 bg-brand-500/10 px-3 py-1 text-sm font-semibold text-brand-700 dark:text-brand-300 shadow-sm">
                    {report.overall_match}% match
                  </span>
                )}
                {status?.resume_editor_available && (
                  <Link
                    to={`/report/${report.id}/resume`}
                    className="inline-flex min-h-10 items-center rounded-xl border border-brand-500/30 bg-brand-500/10 px-3.5 py-2 text-sm font-semibold text-brand-700 shadow-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:border-brand-500/60 hover:bg-brand-500/20 active:scale-[0.97] dark:text-brand-300 dark:hover:bg-brand-500/25"
                  >
                    Improve resume
                  </Link>
                )}
                <Link
                  to={`/report/${report.id}`}
                  aria-label={`Open ${reportLabel(report)}`}
                  className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200/80 bg-white/60 text-slate-500 transition-[transform,background-color,border-color,color] duration-150 ease-out hover:border-slate-300 hover:bg-slate-100 hover:text-brand-600 active:scale-[0.93] dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-brand-300"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}