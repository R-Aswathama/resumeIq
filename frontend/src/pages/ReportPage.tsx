import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import ReportView from '../components/ReportView'
import { getReport } from '../api/client'
import type { AnalysisResponse } from '../types'

export default function ReportPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const initial = (location.state as { report?: AnalysisResponse } | null)?.report ?? null

  const [report, setReport] = useState<AnalysisResponse | null>(initial)
  const [loading, setLoading] = useState(!initial)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initial || !id) return
    setLoading(true)
    getReport(id)
      .then(setReport)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (loading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
        <p className="mt-4">Loading report…</p>
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <div className="text-3xl">🔍</div>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Report not found</h1>
        <p className="mt-1 text-slate-500">{error ?? 'This report may have expired or the link is incorrect.'}</p>
        <Link to="/" className="btn-primary mt-6">
          Start a new analysis
        </Link>
      </div>
    )
  }

  return <ReportView report={report} />
}
