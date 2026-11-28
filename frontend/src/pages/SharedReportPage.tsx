import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import CandidateShowcase from '../components/CandidateShowcase'
import { getSharedReport } from '../api/client'
import { BrandMark } from '../components/BrandLogo'
import type { ShowcaseReport } from '../types'

export default function SharedReportPage() {
  const { token } = useParams<{ token: string }>()
  return <SharedReport key={token} token={token} />
}

function SharedReport({ token }: { token?: string }) {
  const [report, setReport] = useState<ShowcaseReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = 'Candidate Fit Showcase | TryResumeIQ'
    if (!token) {
      setError('This shared report link is invalid.')
      setLoading(false)
      return
    }
    let active = true
    getSharedReport(token)
      .then((data) => {
        if (!active) return
        setReport(data)
        const name = data.result?.candidate_name
        document.title = name ? `${name} - Candidate Profile | TryResumeIQ` : 'Candidate Fit Showcase | TryResumeIQ'
      })
      .catch((err: Error) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token])

  if (loading) {
    return (
      <div className="relative min-h-[calc(100dvh-12rem)] flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="relative mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-slate-900 dark:bg-zinc-900 border border-slate-800 dark:border-zinc-800 shadow-sm">
          <BrandMark size={64} animated />
        </div>
        <p role="status" className="text-base font-semibold text-slate-700 dark:text-zinc-300">Loading shared report…</p>

      </div>
    )
  }

  if (!report) {
    return (
      <div className="relative min-h-[calc(100dvh-12rem)] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 sm:p-12 text-center shadow-sm dark:shadow-none">
          <div className="mx-auto mb-6 flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-3xl bg-slate-900 dark:bg-zinc-950 border border-slate-800 dark:border-zinc-800 shadow-sm">
            <BrandMark size={88} animated />
          </div>

          {/* Large Wordmark & Tagline */}
          <div className="mb-5">
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              TryResume<span className="text-brand-600 dark:text-brand-400">IQ</span>
            </div>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-zinc-400">
              Career Trajectory Platform
            </p>
          </div>

          <h1 className="text-xl font-bold text-slate-900 dark:text-zinc-100">
            Shared report unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            {error ?? 'This shared report link may have expired, been revoked, or the web address is incomplete.'}
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link to="/" className="w-full sm:w-auto btn-primary px-6 py-3 text-sm font-bold">
              Explore TryResumeIQ
            </Link>
            <Link to={ANALYZE_PATH} className="w-full sm:w-auto btn-outline px-6 py-3 text-sm font-semibold">
              Analyze a resume
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return <CandidateShowcase report={report} />
}