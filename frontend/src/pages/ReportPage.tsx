import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import ReportView from '../components/ReportView'
import { getReport } from '../api/client'
import type { AnalysisResponse } from '../types'

export default function ReportPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const initial = (location.state as { report?: AnalysisResponse } | null)?.report ?? null
  const { status, user, loading: authLoading } = useAuth()

  const [report, setReport] = useState<AnalysisResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (authLoading || !id) return
    if (status?.enforcement_mode === 'required' && !user) {
      setReport(null)
      setError('Sign in is required.')
      setLoading(false)
      return
    }
    if (initial && initial.persisted && status?.enforcement_mode !== 'required' && (!user || initial.is_owner)) {
      setReport(initial)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    getReport(id)
      .then(setReport)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
  }, [authLoading, id, initial, status?.enforcement_mode, user])

  if (authLoading || loading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500 dark:text-slate-400">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500 dark:border-slate-800 dark:border-t-brand-400" />
        <p className="mt-4 text-sm font-medium">Loading report…</p>
      </div>
    )
  }

  if (error || !report) {
    const signInRequired = status?.enforcement_mode === 'required' && error === 'Sign in is required.'
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <div className="text-3xl" aria-hidden="true">🔍</div>
        <h1 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
          {signInRequired ? 'Sign in to view this report' : 'Report not found'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          {error ?? 'This report may have expired or the link is incorrect.'}
        </p>
        {signInRequired ? (
          <Link to={`/login?next=${encodeURIComponent(`/report/${id ?? ''}`)}`} className="btn-primary mt-6">
            Sign in
          </Link>
        ) : (
          <Link to="/" className="btn-primary mt-6">
            Start a new analysis
          </Link>
        )}
      </div>
    )
  }

  return <ReportView report={report} />
}
