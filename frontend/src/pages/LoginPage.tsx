import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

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
  const search = new URLSearchParams(location.search)
  const nextPath = safeNextPath(search.get('next'))
  const editorIntent = isEditorPath(nextPath)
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
    <section className="mx-auto max-w-lg py-12 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">
        {editorIntent
          ? 'Sign in to improve your resume'
          : reportsIntent
            ? 'Sign in to view your reports'
            : accountIntent
              ? 'Sign in to manage your account'
              : 'Sign in to TryResumeIQ'}
      </h1>
      <p className="mt-3 text-slate-600">
        {editorIntent
          ? 'Resume editing is private, so your drafts and saved versions stay with your account.'
          : reportsIntent
            ? 'Your readiness reports and share controls are private to your account.'
            : accountIntent
              ? 'Manage your private TryResumeIQ data and account settings securely.'
              : 'Keep your resumes and readiness reports private and available from your account.'}
      </p>
      <div className="mx-auto mt-5 max-w-md rounded-lg border border-slate-200 bg-slate-50 px-5 py-4 text-left">
        <h2 className="text-sm font-semibold text-slate-900">Why sign in?</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          {benefits.map((benefit) => <li key={benefit}>{benefit}</li>)}
        </ul>
        {status?.resume_editor_available && (
          <p className="mt-4 text-xs text-slate-500">AI changes stay as suggestions until you review and apply them.</p>
        )}
      </div>
      {signInFailed && (
        <p className="mx-auto mt-4 max-w-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {failureMessage}
        </p>
      )}
      <button type="button" className="btn-primary mt-7" onClick={() => signIn(nextPath)}>
        Continue to sign in
      </button>
    </section>
  )
}