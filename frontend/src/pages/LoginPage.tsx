import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileEdit,
  Loader2,
  Lock,
  Mail,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { BrandMark } from '../components/BrandLogo'

function safeNextPath(value: string | null): string {
  if (!value?.startsWith('/') || value.startsWith('//')) return '/'
  if (value === '/login' || value.startsWith('/login?')) return '/'
  return value
}

function isEditorPath(value: string): boolean {
  const pathname = value.split(/[?#]/, 1)[0]
  return pathname.startsWith('/resume-editor') || pathname.startsWith('/resume/') || /^\/report\/[^/]+\/resume$/.test(pathname)
}

export default function LoginPage() {
  const { user, status, loading, signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [isSigningIn, setIsSigningIn] = useState(false)
  const search = new URLSearchParams(location.search)
  const nextPath = safeNextPath(search.get('next'))
  const editorIntent = isEditorPath(nextPath)
  const coverLetterIntent = nextPath.startsWith('/cover-letter')
  const outreachIntent = nextPath.startsWith('/outreach')
  const reportsIntent = nextPath === '/reports' || nextPath.startsWith('/report/')
  const accountIntent = nextPath === '/account'
  const signInFailed = search.get('auth_error') === 'sign-in-failed'
  const failureReason = search.get('auth_reason')

  const failureMessage = failureReason === 'browser_binding_missing'
    ? 'This browser could not preserve the secure sign-in session. Start sign-in again in a regular browser tab.'
    : failureReason === 'state' || failureReason === 'transaction'
      ? 'That sign-in attempt expired or was interrupted. Please start again.'
      : 'We could not complete that sign-in. Please try again.'

  const benefits = editorIntent
    ? [
        'Save resume drafts and continue from any signed-in session.',
        'Tailor a resume to job links and review ATS suggestions.',
        'Generate an exact PDF after confirming every claim.',
      ]
    : coverLetterIntent
      ? [
          'Generate tailored cover letters for any job link or description.',
          'Ground content directly in your saved resumes or ATS analysis.',
          'Export interview-ready PDF, DOCX, and copyable text with one click.',
        ]
      : outreachIntent
        ? [
            'Generate punchy notes under LinkedIn\'s strict 300-character limit.',
            'Ground hooks directly in your saved resumes and verified achievements.',
            'Open directly in Gmail or copy clean formatted pitches with one click.',
          ]
        : reportsIntent
          ? [
              'Revisit your private readiness reports.',
              'Continue from report-specific resume suggestions.',
              'Create and revoke secure share links.',
            ]
          : [
              'Save resumes and readiness reports to your account.',
              'Continue your work from any signed-in session.',
              'Control when a report is shared and revoke access.',
            ]

  const categoryBadge = editorIntent
    ? 'Resume Workspace'
    : coverLetterIntent
      ? 'AI Cover Letter Studio'
      : outreachIntent
        ? 'Recruiter Outreach Studio'
        : reportsIntent
          ? 'Readiness Reports'
          : accountIntent
            ? 'Account Settings'
            : 'Private Access'

  useEffect(() => {
    if (user) navigate(nextPath, { replace: true })
  }, [navigate, nextPath, user])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your session…</div>
  }

  if (!status?.sign_in_available) {
    return (
      <section className="mx-auto max-w-lg py-12 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Account sign-in is not configured yet</h1>
        <p className="mt-3 text-slate-600">TryResumeIQ will require a private account before it stores new career reports.</p>
        <Link to="/" className="btn-primary mt-7 inline-flex">Back to analysis</Link>
      </section>
    )
  }

  return (
    <div className="relative min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-8">
      {/* Ambient background decoration */}
      <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[8%] right-[12%] h-[400px] w-[400px] rounded-full bg-brand-400/15 blur-[120px] dark:bg-brand-500/10" />
        <div className="absolute bottom-[12%] left-[12%] h-[400px] w-[400px] rounded-full bg-[#ff2d95]/10 blur-[130px] dark:bg-[#ff2d95]/10" />
      </div>

      <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-7 sm:p-9 text-center shadow-xl shadow-slate-200/40 dark:shadow-slate-950/60 backdrop-blur-xl">
        {/* Top Icon Badge */}
        {editorIntent ? (
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-brand-800/60 shadow-sm shadow-brand-500/10">
            <FileEdit className="h-7 w-7" aria-hidden="true" />
          </div>
        ) : coverLetterIntent ? (
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/60 text-[#ff2d95] border border-rose-100 dark:border-rose-900/60 shadow-sm shadow-pink-500/10">
            <Mail className="h-7 w-7" aria-hidden="true" />
          </div>
        ) : outreachIntent ? (
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-brand-800/60 shadow-sm shadow-brand-500/10">
            <Send className="h-7 w-7" aria-hidden="true" />
          </div>
        ) : reportsIntent ? (
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-800/60 shadow-sm shadow-blue-500/10">
            <BarChart3 className="h-7 w-7" aria-hidden="true" />
          </div>
        ) : (
          <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 border border-slate-700/80 shadow-xl shadow-brand-500/20 group transition-all duration-300 hover:scale-105 hover:border-brand-500/50 hover:shadow-brand-500/40 cursor-pointer">
            <BrandMark size={54} animated />
            <div className="absolute inset-0 rounded-3xl bg-brand-400/20 filter blur-lg pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity" />
          </div>
        )}

        {/* Category Badge */}
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">
          <Lock className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          {categoryBadge}
        </span>

        {/* Heading */}
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          {editorIntent
            ? 'Sign in to improve your resume'
            : coverLetterIntent
              ? 'Sign in to write a cover letter'
              : outreachIntent
                ? 'Sign in for Recruiter Outreach'
                : reportsIntent
                  ? 'Sign in to view your reports'
                  : accountIntent
                    ? 'Sign in to manage your account'
                    : 'Sign in to TryResumeIQ'}
        </h1>

        {/* Subtitle */}
        <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
          {editorIntent
            ? 'Resume editing is private, so your drafts and saved versions stay with your account.'
            : coverLetterIntent
              ? 'Craft job-tailored cover letters grounded in your verified experience and target roles.'
              : outreachIntent
                ? 'Generate tailored LinkedIn notes, InMails, and cold emails grounded in your real resume.'
                : reportsIntent
                  ? 'Your readiness reports and share controls are private to your account.'
                  : accountIntent
                    ? 'Manage your private TryResumeIQ data and account settings securely.'
                    : 'Keep your resumes and readiness reports private and available from your account.'}
        </p>

        {/* Why sign in benefits card */}
        <div className="mt-6 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-5 text-left">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Why sign in?</h2>
          <ul className="mt-3 space-y-2.5">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">{benefit}</span>
              </li>
            ))}
          </ul>
          {status?.resume_editor_available && (
            <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
              <span>AI changes stay as suggestions until you review and apply them.</span>
            </div>
          )}
        </div>

        {signInFailed && (
          <p className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-800 dark:text-rose-300 text-left">
            {failureMessage}
          </p>
        )}

        {/* Continue to sign in CTA Button */}
        <button
          type="button"
          disabled={isSigningIn}
          onClick={() => {
            setIsSigningIn(true)
            signIn(nextPath)
          }}
          className="mt-6 w-full min-h-12 rounded-2xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 hover:from-brand-500 hover:to-sky-500 text-white font-bold text-sm shadow-lg shadow-brand-500/25 hover:shadow-xl hover:shadow-brand-500/35 transition-all flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-70"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
              <span>Connecting securely…</span>
            </>
          ) : (
            <>
              <span>Continue to sign in</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>

        {/* Secondary link for guest mode if resume editor */}
        {editorIntent && (
          <p className="mt-4 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Just want a quick PDF?{' '}
            <Link to="/resume-editor/guest" className="font-semibold text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 hover:underline">
              Try guest mode without an account →
            </Link>
          </p>
        )}

        {/* Security badge footer */}
        <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <span>Private & encrypted career workspace</span>
        </div>
      </section>
    </div>
  )
}