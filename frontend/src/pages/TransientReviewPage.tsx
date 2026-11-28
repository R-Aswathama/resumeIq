import { useEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import { useAuth } from '../auth/AuthContext'
import ReportView from '../components/ReportView'
import { clearTransientReview, loadTransientReview, saveTransientReview } from '../transientReview'
import { claimTransientReport } from '../api/client'
import type { AnalysisResponse } from '../types'

export default function TransientReviewPage() {
  const { user, status, signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const routeReport = (location.state as { report?: AnalysisResponse } | null)?.report
  const report = routeReport && !routeReport.persisted ? routeReport : loadTransientReview()
  const claimingRef = useRef(false)

  useEffect(() => {
    if (routeReport && !routeReport.persisted) saveTransientReview(routeReport)
  }, [routeReport])

  useEffect(() => {
    if (user && report && !report.persisted && !claimingRef.current) {
      claimingRef.current = true
      claimTransientReport(report)
        .then((persisted) => {
          clearTransientReview()
          navigate(`/report/${persisted.id}`, { replace: true })
        })
        .catch(() => {
          claimingRef.current = false
        })
    }
  }, [user, report, navigate])

  if (!report || (report.persisted && !user)) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-semibold text-slate-900 dark:text-white">Review unavailable</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">This browser tab no longer has a guest review. Run a new analysis to continue.</p>
        <Link to={ANALYZE_PATH} onClick={clearTransientReview} className="btn-primary mt-6 inline-flex">Start a new analysis</Link>
      </div>
    )
  }

  return (
    <div className="grid gap-6">
      <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900 dark:border-brand-800/60 dark:bg-brand-950/40 dark:text-brand-200">
        <strong>Free review:</strong> this result stays only in this browser tab and cannot be saved, shared, or downloaded.{' '}
        {!user && status?.sign_in_available ? (
          <>
            <button type="button" onClick={() => signIn(location.pathname + location.search)} className="font-semibold text-brand-800 underline underline-offset-2 dark:text-brand-300">
              Sign in, then run a private analysis to save and improve your resume.
            </button>{' '}
            {status?.resume_editor_available && (
              <span className="text-brand-800/80 dark:text-brand-300/80">You will also unlock the exact PDF editor and download.</span>
            )}
          </>
        ) : user ? (
          <Link to={ANALYZE_PATH} className="font-semibold text-brand-800 underline underline-offset-2 dark:text-brand-300">
            Run a private analysis to save and track your reports.
          </Link>
        ) : null}
      </div>
      <ReportView report={report} />
    </div>
  )
}