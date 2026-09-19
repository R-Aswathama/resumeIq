import { useAuth } from '../auth/AuthContext'
import AnalyzeForm from '../components/AnalyzeForm'

export default function AnalyzePage() {
  const { user } = useAuth()

  return (
    <div className="mx-auto max-w-3xl pt-8 pb-24">
      <div className="mb-10 text-center">
        <h1 className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
          Analyze your resume
        </h1>
        <p className="mt-4 text-lg text-slate-600">
          Compare your resume with a real job description. Get ATS fit, missing skills, and evidence-based resume suggestions.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 premium-shadow">
        <div className="mb-6 border-b border-slate-100 pb-6">
          <div className="text-xs font-semibold tracking-wider text-brand-700 uppercase">{user ? 'NEW ROLE' : 'START HERE'}</div>
          <h2 className="mt-1 text-xl font-bold text-slate-900">Upload your documents</h2>
        </div>
        
        <AnalyzeForm />
        
        {!user && (
          <p className="mt-6 text-center text-sm leading-5 text-slate-500 bg-slate-50 rounded-lg p-4 border border-slate-100">
            Free guest review. Your upload and report are not stored by TryResumeIQ. Sign in before analyzing to save your work.
          </p>
        )}
      </div>
    </div>
  )
}
