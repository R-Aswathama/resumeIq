import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

function safeNextPath(value: string | null): string {
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/'
}

export default function LoginPage() {
  const { user, status, loading, signIn } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const search = new URLSearchParams(location.search)
  const nextPath = safeNextPath(search.get('next'))
  const editorIntent = nextPath === '/resume-editor'
  const signInFailed = search.get('auth_error') === 'sign-in-failed'
  const failureReason = search.get('auth_reason')

  const failureMessage = failureReason === 'browser_binding_missing'
    ? 'This browser could not preserve the secure sign-in session. Start sign-in again in a regular browser tab.'
    : failureReason === 'state' || failureReason === 'transaction'
      ? 'That sign-in attempt expired or was interrupted. Please start again.'
      : 'We could not complete that sign-in. Please try again.'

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
        <p className="mt-3 text-slate-600">ResumeIQ will require a private account before it stores new career reports.</p>
        <Link to="/" className="btn-primary mt-7 inline-flex">Back to analysis</Link>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-lg py-12 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">
        {editorIntent ? 'Sign in to improve your resume' : 'Sign in to ResumeIQ'}
      </h1>
      <p className="mt-3 text-slate-600">
        {editorIntent
          ? 'Resume editing is private, so your source resume and saved versions stay with your account.'
          : 'Keep your reports private and available from your account.'}
      </p>
      <div className="mx-auto mt-5 max-w-md rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4 text-left">
        <h2 className="text-sm font-semibold text-slate-900">Why sign in?</h2>
        <ul className="mt-3 space-y-2 text-sm text-slate-600">
          <li>Save your readiness reports to your account.</li>
          <li>Revisit your report history from any signed-in session.</li>
          <li>Create secure share links for mentors and referrers.</li>
          {status?.resume_editor_available && <li>Edit your resume beside an exact PDF preview.</li>}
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
        Continue securely
      </button>
    </section>
  )
}