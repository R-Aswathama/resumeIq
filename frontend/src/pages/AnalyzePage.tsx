import { useAuth } from '../auth/AuthContext'
import AnalyzeForm from '../components/AnalyzeForm'

export default function AnalyzePage() {
  const { user } = useAuth()

  return (
    <div className="flex-1 flex flex-col justify-center">
      <div className="mx-auto w-full max-w-3xl flex flex-col justify-center py-4">
        <div className="mb-5">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Analyze your resume
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm sm:text-base text-slate-600 dark:text-slate-400">
            Compare your resume against a real job description for ATS keyword fit, missing skills, and line-by-line suggestions.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs">
          <div className="mb-4 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Upload your documents</h2>
          </div>

          <AnalyzeForm />

          {!user && (
            <p className="mt-4 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200/80 dark:border-slate-700/60">
              Free guest review. Your upload and report are not stored on our server unless you sign in.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

