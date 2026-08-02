import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { createManualResume, getManualResumes, getOwnedReports } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import type { ManualResumeSummary, ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

function SavedWorkLoading() {
  return (
    <div className="py-8" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading saved resumes and reports</span>
      <div className="animate-pulse divide-y divide-slate-200 border-y border-slate-200">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center justify-between gap-4 py-5">
            <div className="flex-1">
              <div className="h-4 w-1/3 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-1/4 rounded bg-slate-100" />
            </div>
            <div className="h-9 w-28 rounded bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ResumeEditorStartPage() {
  const { user, status, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reportsLoading, setReportsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [creationError, setCreationError] = useState<string | null>(null)
  const [fullName, setFullName] = useState('')
  const [creating, setCreating] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)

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

  useEffect(() => {
    if (!user || fullName) return
    setFullName(user.display_name?.trim() || '')
  }, [fullName, user])

  async function createFromScratch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const candidateName = fullName.trim()
    if (!candidateName || creating) return
    setCreating(true)
    setCreationError(null)
    try {
      const created = await createManualResume(candidateName)
      if (!created.resume_id) throw new Error('The new resume response was invalid.')
      navigate(`/resume/${created.resume_id}`)
    } catch (caught) {
      setCreationError(caught instanceof Error ? caught.message : 'Could not create a blank resume.')
      setCreating(false)
    }
  }

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Resume Editor is not available yet</h1>
        <p className="mt-3 text-slate-600">This environment is still being prepared for exact PDF editing.</p>
        <Link to="/" className="btn-primary mt-7">Back to analysis</Link>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-xl py-16 text-center">
        <div className="text-sm font-semibold text-brand-700">PRIVATE RESUME EDITOR</div>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">Sign in to improve your resume</h1>
        <p className="mx-auto mt-4 max-w-lg leading-7 text-slate-600">
          Build from a conventional single-column template or improve an existing resume beside an exact PDF preview,
          then save and download it securely.
        </p>
        <button type="button" className="btn-primary mt-7" onClick={() => signIn('/resume-editor')}>
          Continue to sign in
        </button>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-5xl py-4">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="text-sm font-semibold text-brand-700">RESUME EDITOR</div>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Build or improve your resume</h1>
          <p className="mt-2 text-slate-600">Start with a controlled single-column template, tailor it to a job link, or continue from a readiness report.</p>
        </div>
        <Link to="/#analyze" className="text-sm font-semibold text-brand-700 hover:text-brand-800">Analyze an existing resume</Link>
      </div>

      {reportsLoading && <SavedWorkLoading />}
      {!reportsLoading && loadError && (
        <div className="mt-6 border-y border-rose-200 bg-rose-50 px-4 py-5" role="alert">
          <h2 className="font-semibold text-rose-900">Could not load your saved work</h2>
          <p className="mt-1 text-sm text-rose-800">{loadError}</p>
          <button type="button" onClick={() => setReloadToken((value) => value + 1)} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 hover:text-rose-900">
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
        </div>
      )}
      {!reportsLoading && (
        <form className="mt-7 grid gap-5 border border-brand-200 bg-brand-50 p-5 sm:grid-cols-[minmax(0,1fr)_minmax(16rem,0.7fr)] sm:items-end sm:p-6" onSubmit={(event) => void createFromScratch(event)}>
          <div>
            <div className="text-sm font-semibold text-brand-800">START WITHOUT A RESUME</div>
            <h2 className="mt-2 text-xl font-bold text-slate-900">Create from scratch</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Open a fixed template with standard headings, consistent contact placement, and an exact one- or two-page PDF preview, then add your content manually.</p>
          </div>
          <div className="grid gap-3">
            <label>
              <span className="label">Full name</span>
              <input className="input" value={fullName} maxLength={200} autoComplete="name" required onChange={(event) => setFullName(event.target.value)} />
            </label>
            {creationError && <p className="text-sm text-rose-700" role="alert">{creationError}</p>}
            <button type="submit" className="btn-primary" disabled={!fullName.trim() || creating}>
              {creating ? 'Creating resume...' : 'Start blank resume'}
            </button>
          </div>
        </form>
      )}

      {!reportsLoading && !loadError && resumes.length > 0 && (
        <section className="mt-9">
          <h2 className="text-lg font-semibold text-slate-900">Your resumes</h2>
          <div className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
            {resumes.map((resume) => (
              <div key={resume.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                <div>
                  <div className="font-semibold text-slate-900">{resume.full_name}&apos;s resume</div>
                  <div className="mt-1 text-sm text-slate-500">Updated {new Date(resume.updated_at).toLocaleDateString()}</div>
                </div>
                <Link to={`/resume/${resume.id}`} className="btn-primary px-4 py-2 text-sm">Continue editing</Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {!reportsLoading && !loadError && reports.length > 0 && (
        <section className="mt-9">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Improve for a target role</h2>
            <p className="mt-1 text-sm text-slate-500">These resumes include suggestions grounded in a readiness report.</p>
          </div>
          <div className="mt-2 divide-y divide-slate-200 border-t border-slate-200">
          {reports.map((report) => (
            <div key={report.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-slate-900">{reportLabel(report)}</div>
                <div className="mt-1 text-sm text-slate-500">
                  {new Date(report.created_at).toLocaleDateString()}
                  {report.target_company ? ` · ${report.target_company}` : ''}
                  {report.overall_match !== null && report.overall_match !== undefined ? ` · ${report.overall_match}% match` : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Link to={`/report/${report.id}`} className="text-sm font-medium text-slate-600 hover:text-slate-900">View report</Link>
                <Link to={`/report/${report.id}/resume`} className="btn-primary px-4 py-2 text-sm">Improve resume</Link>
              </div>
            </div>
          ))}
          </div>
        </section>
      )}

      {!reportsLoading && !loadError && reports.length === 0 && resumes.length === 0 && (
        <div className="mt-8 border-t border-slate-200 pt-6 text-sm text-slate-600">
          Have an existing resume? <Link to="/#analyze" className="font-semibold text-brand-700 hover:text-brand-800">Analyze it against a job description</Link> to receive targeted suggestions.
        </div>
      )}
    </section>
  )
}