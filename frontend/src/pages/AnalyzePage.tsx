import { ArrowRight, CheckCircle2, Lock, ScanSearch, ShieldCheck } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import AnalyzeForm from '../components/AnalyzeForm'

export default function AnalyzePage() {
  const { user, loading: authLoading, signIn } = useAuth()
  const location = useLocation()

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 sm:p-9 text-center shadow-sm dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 dark:bg-zinc-800 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-zinc-700">
            <ScanSearch className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 dark:bg-zinc-800 border border-brand-200/60 dark:border-zinc-700 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-zinc-300 mb-3">
            <Lock className="h-3 w-3 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            AI Resume Analyzer
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Sign in to analyze your resume
          </h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400 max-w-sm mx-auto">
            Compare your resume against any job description for ATS keyword fit, missing skills, and line-by-line suggestions.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-5 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Run AI-powered ATS scoring and requirement-by-requirement gap checks.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Save every analysis report privately to your dashboard and track roles.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Apply tailored suggestions directly in the Resume Builder with Career Vault.</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-slate-900 hover:bg-brand-600 active:bg-brand-700 text-white font-bold text-sm shadow-xs transition-colors duration-150 ease-out flex items-center justify-center gap-2 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            onClick={() => signIn(location.pathname + location.search)}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <p className="mt-4 text-xs text-slate-500 dark:text-zinc-400">
            Need a resume first without an account?{' '}
            <Link
              to="/resume-editor/guest"
              className="font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300 underline underline-offset-2"
            >
              Build one free from scratch
            </Link>
          </p>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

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

        <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-6 shadow-xs">
          <div className="mb-4 border-b border-slate-200 dark:border-zinc-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Upload your documents</h2>
          </div>

          <AnalyzeForm />
        </div>
      </div>
    </div>
  )
}

