import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ReportView from '../components/ReportView'
import { getSharedReport } from '../api/client'
import { BrandMark } from '../components/BrandLogo'
import type { AnalysisResponse } from '../types'

export default function SharedReportPage() {
  const { token } = useParams<{ token: string }>()
  const [report, setReport] = useState<AnalysisResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setError('This shared report link is invalid.')
      setLoading(false)
      return
    }
    getSharedReport(token)
      .then(setReport)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [token])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Loading shared report…</div>
  }

  if (!report) {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-700/80 shadow-md shadow-teal-500/10">
          <BrandMark size={36} animated />
        </div>
        <h1 className="text-xl font-semibold text-slate-900">Shared report unavailable</h1>
        <p className="mt-2 text-slate-600">{error ?? 'This link may have expired or been revoked.'}</p>
        <Link to="/" className="btn-primary mt-6 inline-flex">Explore TryResumeIQ</Link>
      </div>
    )
  }

  return <ReportView report={report} readOnly />
}