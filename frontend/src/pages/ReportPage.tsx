import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { FileSearch } from 'lucide-react'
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
      <div className="mx-auto grid w-full max-w-[92rem] gap-6" role="status" aria-live="polite">
        <div className="card flex flex-col justify-between gap-4 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <div className="h-7 w-64 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
            <div className="h-4 w-44 animate-pulse rounded-md bg-slate-200/80 dark:bg-slate-800/80" />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <div className="h-11 w-44 animate-pulse rounded-xl bg-brand-500/20 dark:bg-brand-500/30" />
            <div className="h-11 w-44 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
            <div className="h-11 w-40 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
        <div className="h-14 w-full animate-pulse rounded-2xl border border-slate-200/80 bg-white/80 dark:border-slate-800/80 dark:bg-slate-900/80" />
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
          <div className="card h-96 animate-pulse p-6" />
          <div className="grid gap-6">
            <div className="card h-48 animate-pulse p-6" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="card h-28 animate-pulse p-5" />
              <div className="card h-28 animate-pulse p-5" />
            </div>
          </div>
        </div>
        <p className="sr-only">Loading report…</p>
      </div>
    )
  }

  if (error || !report) {
    const signInRequired = status?.enforcement_mode === 'required' && error === 'Sign in is required.'
    return (
      <div className="card mx-auto my-12 max-w-md p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-200/80 bg-brand-50 text-brand-600 dark:border-brand-800/70 dark:bg-brand-950/60 dark:text-brand-400">
          <FileSearch className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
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
