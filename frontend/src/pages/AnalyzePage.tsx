import SignInPanel from '../components/SignInPanel'
import { Database } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import AnalyzeForm from '../components/AnalyzeForm'

export default function AnalyzePage() {
  const { user, loading: authLoading } = useAuth()
  const location = useLocation()

  const resumeId = new URLSearchParams(location.search).get('resumeId')

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
      </div>
    )
  }

  if (!user) {
    return <SignInPanel nextPath={location.pathname + location.search + location.hash} />
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Analyze your resume
          </h1>
          <p className="mt-1 text-sm sm:text-base text-slate-600 dark:text-zinc-400">
            Match your resume against a job description and pull missing proof directly from your Career Vault.
          </p>
        </div>
        <Link
          to="/vault"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors"
        >
          <Database className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          <span>Open Career Vault</span>
        </Link>
      </div>

      <AnalyzeForm key={resumeId} initialResumeId={resumeId} />
    </div>
  )
}
