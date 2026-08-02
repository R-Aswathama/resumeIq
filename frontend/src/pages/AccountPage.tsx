import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function AccountPage() {
  const { user, loading, signIn, deleteAccount } = useAuth()
  const navigate = useNavigate()
  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account…</div>
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-lg py-12 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Account settings</h1>
        <p className="mt-3 text-slate-600">Sign in to manage your private TryResumeIQ data.</p>
        <button type="button" className="btn-primary mt-7" onClick={() => signIn('/account')}>Sign in</button>
      </section>
    )
  }

  async function onDelete() {
    if (!confirmed) return
    setSubmitting(true)
    setError(null)
    try {
      await deleteAccount()
      navigate('/', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete your account.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="mx-auto max-w-2xl py-4">
      <h1 className="text-2xl font-semibold text-slate-900">Account settings</h1>
      <p className="mt-2 text-slate-600">Signed in as {user.email ?? user.display_name ?? 'your TryResumeIQ account'}.</p>

      <div className="mt-8 border border-rose-200 bg-rose-50 p-5">
        <h2 className="font-semibold text-rose-900">Delete your account and private data</h2>
        <p className="mt-2 text-sm text-rose-800">This permanently deletes your saved resumes, readiness reports, active share links, account-linked feedback, and signed-in sessions. This cannot be undone.</p>
        <label className="mt-4 flex items-start gap-3 text-sm text-rose-900">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5" />
          <span>I understand that my account, saved resumes, and private report history will be permanently deleted.</span>
        </label>
        {error && <p className="mt-3 text-sm text-rose-700">{error}</p>}
        <button type="button" disabled={!confirmed || submitting} onClick={() => void onDelete()} className="mt-5 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50">
          {submitting ? 'Deleting account…' : 'Delete account'}
        </button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-5 text-sm font-medium">
        <Link to="/reports" className="text-brand-700 hover:text-brand-800">Back to your reports</Link>
        <Link to="/privacy" className="text-slate-600 hover:text-slate-900">Read the privacy notice</Link>
      </div>
    </section>
  )
}