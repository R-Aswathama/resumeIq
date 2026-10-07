import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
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
      <div className="animate-pulse divide-y divide-slate-200 border-y border-slate-200">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center gap-4 py-5">
            <div className="h-10 w-10 rounded-lg bg-slate-200" />
            <div className="flex-1">
              <div className="h-4 w-1/3 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-1/4 rounded bg-slate-100" />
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
    getOwnedReports()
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
      <section className="mx-auto max-w-lg py-12 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Your reports stay with your account</h1>
        <p className="mt-3 text-slate-600">Sign in to keep a private history of your readiness reports.</p>
        {status?.sign_in_available ? (
          <button type="button" className="btn-primary mt-7" onClick={() => signIn('/reports')}>
            Sign in to view reports
          </button>
        ) : (
          <Link to="/" className="btn-primary mt-7 inline-flex">Back to analysis</Link>
        )}
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-4xl py-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Your reports</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-400">Private readiness reports created from your account.</p>
        </div>
        <Link to="/#analyze" className="btn-primary">New analysis</Link>
      </div>

      {reportsLoading && <ReportsLoading />}
      {!reportsLoading && error && (
        <div className="mt-6 border-y border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 px-4 py-5" role="alert">
          <h2 className="font-semibold text-rose-900 dark:text-rose-300">Could not load your reports</h2>
          <p className="mt-1 text-sm text-rose-800 dark:text-rose-400">{error}</p>
          <button type="button" onClick={() => setReloadToken((value) => value + 1)} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-200">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </div>
      )}
      {!reportsLoading && !error && reports.length === 0 && (
        <div className="py-12">
          <h2 className="font-semibold text-slate-900 dark:text-white">No reports yet</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-400">Analyze a resume against a job description to create your first private report.</p>
          <Link to="/#analyze" className="mt-5 inline-flex font-semibold text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300">Run an analysis →</Link>
        </div>
      )}
      {!reportsLoading && !error && reports.length > 0 && (
        <div className="mt-2 divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
          {reports.map((report) => (
            <div key={report.id} className="-mx-3 flex flex-col items-stretch gap-4 px-3 py-5 transition hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between">
              <Link to={`/report/${report.id}`} className="group flex min-w-0 flex-1 items-center gap-4 hover:text-brand-700 dark:hover:text-brand-400">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 group-hover:border-brand-200 dark:group-hover:border-brand-700 group-hover:text-brand-600 dark:group-hover:text-brand-400">
                  <BarChart3 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900 dark:text-white group-hover:text-brand-700 dark:group-hover:text-brand-400">{reportLabel(report)}</span>
                  <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">
                    {report.target_company && report.target_role ? `${report.target_company} · ` : ''}
                    {new Date(report.created_at).toLocaleDateString()}
                  </span>
                </span>
              </Link>
              <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:shrink-0">
                {report.overall_match !== null && report.overall_match !== undefined && (
                  <span className="rounded-md border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 px-2 py-1 text-sm font-semibold text-brand-700 dark:text-brand-300">{report.overall_match}% match</span>
                )}
                {status?.resume_editor_available && (
                  <Link to={`/report/${report.id}/resume`} className="inline-flex min-h-11 items-center rounded-lg border border-brand-200 dark:border-brand-800 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold text-brand-700 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/60">
                    Improve resume
                  </Link>
                )}
                <Link to={`/report/${report.id}`} aria-label={`Open ${reportLabel(report)}`} className="grid h-11 w-11 place-items-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-700 dark:hover:text-brand-400">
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