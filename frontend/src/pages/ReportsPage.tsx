import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getOwnedReports } from '../api/client'
import type { ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

export default function ReportsPage() {
  const { user, status, loading, signIn } = useAuth()
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reportsLoading, setReportsLoading] = useState(false)

  useEffect(() => {
    if (!user) return
    setReportsLoading(true)
    setError(null)
    getOwnedReports()
      .then(setReports)
      .catch((err: Error) => setError(err.message))
      .finally(() => setReportsLoading(false))
  }, [user])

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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Your reports</h1>
          <p className="mt-1 text-slate-600">Private readiness reports created from your account.</p>
        </div>
        <Link to="/" className="btn-primary">New analysis</Link>
      </div>

      {reportsLoading && <div className="py-12 text-slate-500">Loading your reports…</div>}
      {error && <div className="mt-6 border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {!reportsLoading && !error && reports.length === 0 && (
        <div className="py-12 text-slate-600">Your first private report will appear here after an analysis.</div>
      )}
      {!reportsLoading && !error && reports.length > 0 && (
        <div className="divide-y divide-slate-200">
          {reports.map((report) => (
            <Link
              key={report.id}
              to={`/report/${report.id}`}
              className="flex items-center justify-between gap-4 py-5 transition hover:bg-slate-50"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-900">{reportLabel(report)}</div>
                <div className="mt-1 text-sm text-slate-500">
                  {new Date(report.created_at).toLocaleDateString()}
                  {report.target_company ? ` · ${report.target_company}` : ''}
                </div>
              </div>
              {report.overall_match !== null && report.overall_match !== undefined && (
                <div className="shrink-0 text-sm font-semibold text-brand-700">{report.overall_match}% match</div>
              )}
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}