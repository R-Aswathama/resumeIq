import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import { signInDestinationKey } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import SignInPanel from '../components/SignInPanel'

function safeNextPath(value: string | null): string {
  if (!value?.startsWith('/') || value.startsWith('//') || value.split(/[?#]/)[0].includes('\\')) return '/'
  if (/^\/login\/?(?:[?#]|$)/.test(value)) return '/'
  return value
}

export default function LoginPage() {
  const { user, status, loading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const search = new URLSearchParams(location.search)
  const signInFailed = search.get('auth_error') === 'sign-in-failed'
  const nextPath = safeNextPath(search.get('next') ?? (signInFailed ? sessionStorage.getItem(signInDestinationKey) : null))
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
        <p className="mt-3 text-slate-600">TryResumeIQ will require a private account before it stores new career reports.</p>
        <Link to={ANALYZE_PATH} className="btn-primary mt-7 inline-flex">Back to analysis</Link>
      </section>
    )
  }

  return <SignInPanel nextPath={nextPath} error={signInFailed ? failureMessage : undefined} />
}
