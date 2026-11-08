import { useState } from 'react'
import { ArrowRight, BarChart3, FileText, Loader2, MessageSquareText, Monitor, Moon, ShieldCheck, Sun, Trash2, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { requestFeedback } from '../components/FeedbackWidget'
import { useTheme } from '../theme/ThemeContext'

export default function AccountPage() {
  const { user, status, loading, signIn, deleteAccount } = useAuth()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [confirmed, setConfirmed] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const appearanceCard = (
    <section className="mt-7 card p-5 sm:p-6" aria-labelledby="appearance-settings-title">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="appearance-settings-title" className="text-base font-bold text-slate-900 dark:text-white">Appearance</h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">Light theme is the default. Choose how TryResumeIQ looks on this device.</p>
        </div>
        <div role="group" aria-label="Theme preference" className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900">
          {([
            { key: 'light', label: 'Light', Icon: Sun },
            { key: 'dark', label: 'Dark', Icon: Moon },
            { key: 'system', label: 'System', Icon: Monitor },
          ] as const).map(({ key, label, Icon }) => {
            const active = theme === key
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(key)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account…</div>
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-lg py-12 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Account settings</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">Sign in to manage your private TryResumeIQ data.</p>
        <button type="button" className="btn-primary mt-7" onClick={() => signIn('/account')}>Sign in</button>
        <div className="mt-8 text-left">{appearanceCard}</div>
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

      <section className="mt-7 card p-5 sm:p-6" aria-labelledby="account-profile-title">
        <div className="flex items-center gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 shadow-xs ring-1 ring-brand-200/60 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-800/40">
            <UserRound className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="account-profile-title" className="text-base font-bold text-slate-900 dark:text-white">Account profile</h2>
            {user.display_name && <p className="mt-0.5 text-sm font-medium text-slate-700 dark:text-slate-300">{user.display_name}</p>}
            {user.email && <p className="mt-0.5 break-all text-xs text-slate-500 dark:text-slate-400">{user.email}</p>}
            {!user.email && !user.display_name && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Signed in to TryResumeIQ</p>}
          </div>
        </div>
      </section>

      {appearanceCard}

      <section className="mt-8" aria-labelledby="workspace-links-title">
        <h2 id="workspace-links-title" className="text-lg font-semibold text-slate-900 dark:text-white">Your private workspace</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {status?.resume_editor_available && (
            <Link
              to="/resume-editor"
              className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-150 ease-out hover:scale-[1.01] hover:border-brand-300 hover:shadow-md active:scale-[0.98] dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-700"
            >
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900 dark:text-white">My resumes</span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Continue private drafts and downloads.</span>
              </span>
              <ArrowRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-700 dark:group-hover:text-brand-400" aria-hidden="true" />
            </Link>
          )}
          <Link
            to="/reports"
            className="group flex items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-150 ease-out hover:scale-[1.01] hover:border-brand-300 hover:shadow-md active:scale-[0.98] dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-700"
          >
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-slate-900 dark:text-white">My reports</span>
              <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Review analyses and manage sharing.</span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-brand-700 dark:group-hover:text-brand-400" aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section className="mt-8 card p-5 sm:p-6" aria-labelledby="private-data-title">
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h2 id="private-data-title" className="font-semibold text-slate-900 dark:text-white">Your private data</h2>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Your account can contain saved resumes, readiness reports, share links you create, account-linked feedback, and signed-in sessions. Generated PDFs are not retained.</p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm font-semibold">
            <Link to="/privacy" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-3.5 py-2 text-brand-700 transition-[background-color,transform] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-800 dark:text-brand-400 dark:hover:bg-slate-800/60">
              Read privacy notice
            </Link>
            <button type="button" onClick={() => requestFeedback('other')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-slate-700 transition-[background-color,transform] hover:bg-slate-50 active:scale-[0.98] dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/60">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Ask for help
            </button>
          </div>
        </div>
      </section>

      <section className="mt-10 rounded-2xl border border-rose-200/80 bg-rose-50/30 p-5 sm:p-6 dark:border-rose-900/50 dark:bg-rose-950/20" aria-labelledby="danger-zone-title">
        <div className="flex items-center gap-2 text-rose-800 dark:text-rose-400">
          <Trash2 className="h-5 w-5" aria-hidden="true" />
          <h2 id="danger-zone-title" className="font-semibold">Danger zone</h2>
        </div>
        <h3 className="mt-3 font-semibold text-slate-900 dark:text-white">Delete your account and private data</h3>
        <p className="mt-1.5 text-sm text-rose-800/90 dark:text-rose-400/90">This permanently deletes your saved resumes, readiness reports, active share links, account-linked feedback, and signed-in sessions. This cannot be undone.</p>
        <label className="mt-4 flex items-start gap-3 text-sm text-rose-900 dark:text-rose-300 cursor-pointer select-none">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500" />
          <span>I understand that my account, saved resumes, and private report history will be permanently deleted.</span>
        </label>
        {error && <p className="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
        <button
          type="button"
          disabled={!confirmed || submitting}
          onClick={() => void onDelete()}
          className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-[transform,background-color] duration-150 ease-out hover:bg-rose-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Deleting account…' : 'Delete account'}
        </button>
      </section>
    </section>
  )
}