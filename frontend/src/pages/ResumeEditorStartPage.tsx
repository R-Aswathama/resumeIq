import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FileEdit,
  FilePlus2,
  Lock,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { getManualResumes, getOwnedReports, renameManualResume } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import type { ManualResumeSummary, ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

function SavedWorkLoading() {
  return (
    <div className="py-8" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading saved resumes and reports</span>
      <div className="animate-pulse divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center justify-between gap-4 py-5">
            <div className="flex-1">
              <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="mt-3 h-3 w-1/4 rounded bg-slate-100 dark:bg-slate-700" />
            </div>
            <div className="h-9 w-28 rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ResumeEditorStartPage() {
  const { user, status, loading, signIn } = useAuth()
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reportsLoading, setReportsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [renameSaving, setRenameSaving] = useState(false)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)

  function beginRename(resume: ManualResumeSummary) {
    setRenamingId(resume.id)
    setNameDraft(resume.display_name)
    setRenameError(null)
  }

  function cancelRename() {
    setRenamingId(null)
    setNameDraft('')
    setRenameError(null)
  }

  async function saveRename(resume: ManualResumeSummary) {
    const displayName = nameDraft.trim()
    if (!displayName) {
      setRenameError('Enter a name to help you identify this resume.')
      return
    }
    setRenameSaving(true)
    setRenameError(null)
    try {
      const updated = await renameManualResume(resume.id, displayName)
      setResumes((current) => current.map((item) => item.id === resume.id ? { ...item, ...updated } : item))
      cancelRename()
    } catch (caught) {
      setRenameError(caught instanceof Error ? caught.message : 'Could not rename this resume.')
    } finally {
      setRenameSaving(false)
    }
  }

  useEffect(() => {
    if (!user || !status?.resume_editor_available) return
    let active = true
    setReportsLoading(true)
    setLoadError(null)
    Promise.all([getOwnedReports(), getManualResumes()])
      .then(([ownedReports, manualResumes]) => {
        if (!active) return
        setReports(ownedReports)
        setResumes(manualResumes)
      })
      .catch((caught: Error) => { if (active) setLoadError(caught.message || 'Could not load your saved work.') })
      .finally(() => { if (active) setReportsLoading(false) })
    return () => { active = false }
  }, [reloadToken, status?.resume_editor_available, user])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500 dark:text-slate-400">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Resume Builder is temporarily unavailable</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-300">Please try again later.</p>
        <Link to="/" className="btn-primary mt-7">Back to analysis</Link>
      </section>
    )
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100vh-10rem)] flex items-center justify-center px-4 py-8">
        <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
          <div className="absolute top-[8%] right-[12%] h-[400px] w-[400px] rounded-full bg-brand-400/15 blur-[120px] dark:bg-brand-500/10" />
          <div className="absolute bottom-[12%] left-[12%] h-[400px] w-[400px] rounded-full bg-[#ff2d95]/10 blur-[130px] dark:bg-[#ff2d95]/10" />
        </div>

        <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white/95 p-7 sm:p-9 text-center shadow-xl shadow-slate-200/40 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95 dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 border border-brand-100 shadow-sm shadow-brand-500/10 dark:border-brand-900/60 dark:bg-brand-950/60 dark:text-brand-300">
            <FileEdit className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-3 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Private Resume Editor
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight dark:text-white">Sign in to improve your resume</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 max-w-sm mx-auto dark:text-slate-300">
            Build from a conventional single-column template or improve an existing resume beside an exact PDF preview, then save and download it securely.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/70 p-5 text-left dark:border-slate-800 dark:bg-slate-800/50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Save resume drafts and continue from any signed-in session.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Tailor a resume to job links and review ATS suggestions.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate an exact PDF after confirming every claim.</span>
              </li>
            </ul>
            <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center gap-2 text-xs text-slate-500 dark:border-slate-700/60 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
              <span>AI changes stay as suggestions until you review and apply them.</span>
            </div>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 hover:from-brand-500 hover:to-sky-500 text-white font-bold text-sm shadow-lg shadow-brand-500/25 hover:shadow-xl hover:shadow-brand-500/35 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
            onClick={() => signIn('/resume-editor')}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <p className="mt-4 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Just want a quick PDF?{' '}
            <Link to="/resume-editor/guest" className="font-semibold text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-400 dark:hover:text-brand-300">
              Try it without an account →
            </Link>
          </p>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  return (
    <section className="relative mx-auto max-w-5xl py-4">
      {/* Ambient Studio Lighting Orbs */}
      <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[5%] right-[10%] h-[500px] w-[500px] rounded-full bg-brand-400/15 blur-[130px] dark:bg-brand-500/10" />
        <div className="absolute bottom-[10%] left-[5%] h-[500px] w-[500px] rounded-full bg-[#ff2d95]/10 blur-[140px] dark:bg-[#ff2d95]/10" />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-slate-200/80 pb-6 dark:border-slate-800/80">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/20 bg-brand-500/10 px-3 py-1 text-xs font-semibold tracking-wider text-brand-700 uppercase dark:border-brand-400/30 dark:bg-brand-500/15 dark:text-brand-300">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500 shadow-sm shadow-brand-500 animate-pulse" />
            RESUME WORKSPACE
          </div>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">My resumes</h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400">Create a new resume or continue editing saved work.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setVaultModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700/80"
          >
            <span>📁</span> Career Vault
          </button>
          <Link to="/#analyze" className="text-sm font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">
            Analyze for a job →
          </Link>
          <Link
            to="/resume-editor/new"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/35 active:scale-[0.98]"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create new resume
          </Link>
        </div>
      </div>

      {reportsLoading && <SavedWorkLoading />}
      {!reportsLoading && loadError && (
        <div className="mt-6 border-y border-rose-200 bg-rose-50 px-4 py-5 dark:border-rose-900/60 dark:bg-rose-950/40" role="alert">
          <h2 className="font-semibold text-rose-900 dark:text-rose-200">Could not load your saved work</h2>
          <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">{loadError}</p>
          <button type="button" onClick={() => setReloadToken((value) => value + 1)} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </div>
      )}
      {!reportsLoading && !loadError && resumes.length > 0 && (
        <section className="mt-9">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Your resumes</h2>
          <div className="mt-3 space-y-3">
            {resumes.map((resume) => (
              <div
                key={resume.id}
                className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm transition-all hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
              >
                <div className="min-w-0 flex-1">
                  {renamingId === resume.id ? (
                    <div className="max-w-md">
                      <label className="sr-only" htmlFor={`resume-name-${resume.id}`}>Resume name</label>
                      <input
                        id={`resume-name-${resume.id}`}
                        value={nameDraft}
                        onChange={(event) => setNameDraft(event.target.value)}
                        maxLength={120}
                        disabled={renameSaving}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-brand-900"
                        aria-describedby={renameError ? `resume-name-error-${resume.id}` : undefined}
                        autoFocus
                      />
                      {renameError && <p id={`resume-name-error-${resume.id}`} className="mt-1 text-sm text-rose-700 dark:text-rose-400" role="alert">{renameError}</p>}
                    </div>
                  ) : (
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{resume.display_name}</div>
                  )}
                  <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">Updated {new Date(resume.updated_at).toLocaleDateString()}</div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {renamingId === resume.id ? (
                    <>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition disabled:opacity-50"
                        onClick={() => void saveRename(resume)}
                        disabled={renameSaving}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" /> {renameSaving ? 'Saving...' : 'Save name'}
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                        onClick={cancelRename}
                        disabled={renameSaving}
                      >
                        <X className="h-4 w-4" aria-hidden="true" /> Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      onClick={() => beginRename(resume)}
                      disabled={renameSaving}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Rename
                    </button>
                  )}
                  <Link
                    to={`/resume/${resume.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm font-semibold text-brand-700 transition-all hover:border-brand-500/60 hover:bg-brand-500/20 dark:text-brand-300 dark:hover:bg-brand-500/25"
                  >
                    Continue editing <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!reportsLoading && !loadError && reports.length > 0 && (
        <section className="mt-10">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Improve for a target role</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">These resumes include suggestions grounded in a readiness report.</p>
          </div>
          <div className="mt-3 space-y-3">
            {reports.map((report) => (
              <div
                key={report.id}
                className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm transition-all hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-slate-900 dark:text-slate-100">{reportLabel(report)}</div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{new Date(report.created_at).toLocaleDateString()}</span>
                    {report.target_company && <span>· {report.target_company}</span>}
                    {report.overall_match !== null && report.overall_match !== undefined && (
                      <span className="rounded-full border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 font-semibold text-brand-700 dark:text-brand-300">
                        {report.overall_match}% match
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link
                    to={`/report/${report.id}`}
                    className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    View report
                  </Link>
                  <Link
                    to={`/report/${report.id}/resume`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm font-semibold text-brand-700 transition-all hover:border-brand-500/60 hover:bg-brand-500/20 dark:text-brand-300 dark:hover:bg-brand-500/25"
                  >
                    Improve resume <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {!reportsLoading && !loadError && reports.length === 0 && resumes.length === 0 && (
        <section className="mt-8 rounded-3xl border border-slate-200/80 bg-white/70 px-5 py-10 text-center shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/60">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">No saved resumes yet</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">Start from scratch or import an existing resume. You can tailor it to a job after the content is ready.</p>
          <Link
            to="/resume-editor/new"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/35 active:scale-[0.98]"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create your first resume
          </Link>
        </section>
      )}
      {vaultModalOpen && (
        <CareerVaultModal
          open={vaultModalOpen}
          onClose={() => setVaultModalOpen(false)}
        />
      )}
    </section>
  )
}

