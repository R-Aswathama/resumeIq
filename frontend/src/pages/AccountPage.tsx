import { useState } from 'react'
import { ArrowRight, BarChart3, FileText, MessageSquareText, ShieldCheck, Trash2, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { requestFeedback } from '../components/FeedbackWidget'

export default function AccountPage() {
  const { user, status, loading, signIn, deleteAccount } = useAuth()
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
    <section className="mx-auto max-w-3xl py-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="text-sm font-semibold text-brand-700 dark:text-brand-400">YOUR ACCOUNT</div>
        <h1 className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">Account settings</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-400">Review your profile, private workspace, and data controls.</p>
      </div>

      <section className="mt-7 border-y border-slate-200 dark:border-slate-800 py-5" aria-labelledby="account-profile-title">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-400">
            <UserRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="account-profile-title" className="font-semibold text-slate-900 dark:text-white">Account profile</h2>
            {user.display_name && <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{user.display_name}</p>}
            {user.email && <p className="mt-0.5 break-all text-sm text-slate-500 dark:text-slate-400">{user.email}</p>}
            {!user.email && !user.display_name && <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Signed in to TryResumeIQ</p>}
          </div>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="workspace-links-title">
        <h2 id="workspace-links-title" className="text-lg font-semibold text-slate-900 dark:text-white">Your private workspace</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {status?.resume_editor_available && (
            <Link to="/resume-editor" className="group flex items-center gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-brand-50/40 dark:hover:bg-brand-950/40">
              <FileText className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900 dark:text-white">My resumes</span>
                <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">Continue private drafts and downloads.</span>
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-brand-700 dark:group-hover:text-brand-400" aria-hidden="true" />
            </Link>
          )}
          <Link to="/reports" className="group flex items-center gap-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-brand-50/40 dark:hover:bg-brand-950/40">
            <BarChart3 className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-slate-900 dark:text-white">My reports</span>
              <span className="mt-1 block text-sm text-slate-500 dark:text-slate-400">Review analyses and manage sharing.</span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-brand-700 dark:group-hover:text-brand-400" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="mt-8 grid gap-5 border-y border-slate-200 dark:border-slate-800 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" aria-labelledby="private-data-title">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <h2 id="private-data-title" className="font-semibold text-slate-900 dark:text-white">Your private data</h2>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Your account can contain saved resumes, readiness reports, share links you create, account-linked feedback, and signed-in sessions. Generated PDFs are not retained.</p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm font-semibold">
          <Link to="/privacy" className="inline-flex min-h-11 items-center text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300">Read privacy notice</Link>
          <button type="button" onClick={() => requestFeedback('other')} className="inline-flex min-h-11 items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white">
            <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Ask for help
          </button>
        </div>
      </section>

      <section className="mt-10 border-t border-rose-200 dark:border-rose-900/60 pt-6" aria-labelledby="danger-zone-title">
        <div className="flex items-center gap-2 text-rose-800 dark:text-rose-400">
          <Trash2 className="h-5 w-5" aria-hidden="true" />
          <h2 id="danger-zone-title" className="font-semibold">Danger zone</h2>
        </div>
        <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">Delete your account and private data</h3>
        <p className="mt-2 text-sm text-rose-800 dark:text-rose-400">This permanently deletes your saved resumes, readiness reports, active share links, account-linked feedback, and signed-in sessions. This cannot be undone.</p>
        <label className="mt-4 flex items-start gap-3 text-sm text-rose-900 dark:text-rose-300">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5" />
          <span>I understand that my account, saved resumes, and private report history will be permanently deleted.</span>
        </label>
        {error && <p className="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
        <button type="button" disabled={!confirmed || submitting} onClick={() => void onDelete()} className="mt-5 min-h-11 rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50">
          {submitting ? 'Deleting account…' : 'Delete account'}
        </button>
      </section>
    </section>
  )
}