import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getOwnedReports } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import type { ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

export default function ResumeEditorStartPage() {
  const { user, status, loading, signIn } = useAuth()
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [reportsLoading, setReportsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user || !status?.resume_editor_available) return
    setReportsLoading(true)
    setError(null)
    getOwnedReports()
      .then(setReports)
      .catch((caught: Error) => setError(caught.message))
      .finally(() => setReportsLoading(false))
  }, [status?.resume_editor_available, user])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Resume Editor is not available yet</h1>
        <p className="mt-3 text-slate-600">This environment is still being prepared for exact PDF editing.</p>
        <Link to="/" className="btn-primary mt-7">Back to analysis</Link>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-xl py-16 text-center">
        <div className="text-sm font-semibold text-brand-700">PRIVATE RESUME EDITOR</div>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">Sign in to improve your resume</h1>
        <p className="mx-auto mt-4 max-w-lg leading-7 text-slate-600">
          Choose truthful improvements, edit every section beside an exact PDF preview,
          and download a polished version under your own name.
        </p>
        <button type="button" className="btn-primary mt-7" onClick={() => signIn('/resume-editor')}>
          Continue securely
        </button>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-4xl py-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-sm font-semibold text-brand-700">RESUME EDITOR</div>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Choose a report to improve</h1>
          <p className="mt-2 text-slate-600">Your report keeps improvements tied to the job you are targeting.</p>
        </div>
        <Link to="/#analyze" className="btn-primary">New analysis</Link>
      </div>

      {reportsLoading && <div className="py-12 text-slate-500">Loading your reports...</div>}
      {error && <div className="mt-6 border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {!reportsLoading && !error && reports.length === 0 && (
        <div className="py-12">
          <h2 className="text-lg font-semibold text-slate-900">Start with a private analysis</h2>
          <p className="mt-2 text-slate-600">Upload your resume against a job description, then return here to edit it.</p>
          <Link to="/#analyze" className="mt-5 inline-flex font-semibold text-brand-700 hover:text-brand-800">Analyze my resume →</Link>
        </div>
      )}
      {!reportsLoading && !error && reports.length > 0 && (
        <div className="divide-y divide-slate-200">
          {reports.map((report) => (
            <div key={report.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-slate-900">{reportLabel(report)}</div>
                <div className="mt-1 text-sm text-slate-500">
                  {new Date(report.created_at).toLocaleDateString()}
                  {report.target_company ? ` · ${report.target_company}` : ''}
                  {report.overall_match !== null && report.overall_match !== undefined ? ` · ${report.overall_match}% match` : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Link to={`/report/${report.id}`} className="text-sm font-medium text-slate-600 hover:text-slate-900">View report</Link>
                <Link to={`/report/${report.id}/resume`} className="btn-primary px-4 py-2 text-sm">Improve resume</Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}