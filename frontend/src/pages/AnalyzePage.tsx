import SignInPanel from '../components/SignInPanel'
import { useLocation } from 'react-router-dom'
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
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-content-primary sm:text-3xl">Analyze your resume</h1>
        <p className="mt-1 text-sm text-content-secondary">Compare your experience with a job posting. Saved Career Vault notes are included when available.</p>
      </header>

      <AnalyzeForm key={resumeId} initialResumeId={resumeId} />
    </div>
  )
}
