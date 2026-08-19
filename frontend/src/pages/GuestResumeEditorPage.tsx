import { useEffect, useState } from 'react'
import { ArrowLeft, FileText, Lock, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  createGuestResume,
  downloadGuestResumePdf,
  importGuestResume,
  previewGuestResumePdf,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import ResumePreview from '../components/ResumeEditor/ResumePreview'
import ResumeSectionEditor from '../components/ResumeEditor/ResumeSectionEditor'
import type { BuiltInEditorTab } from '../components/ResumeEditor/types'
import { safeLocalFilename } from '../components/ResumeEditor/editorUtils'
import {
  prepareResumeForPreview,
  prepareResumeForSubmission,
  synchronizeResumeSectionOrder,
} from '../components/ResumeEditor/resumeDraft'
import type { StructuredResume } from '../types'

type StartMethod = 'upload' | 'scratch'

const MAX_RESUME_BYTES = 10 * 1024 * 1024
const SUPPORTED_EXTENSIONS = ['.pdf', '.docx', '.txt', '.md']

const TABS: Array<{ id: BuiltInEditorTab; label: string }> = [
  { id: 'contact', label: 'Contact' },
  { id: 'education', label: 'Education' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'skills', label: 'Skills' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'summary', label: 'Summary' },
]

export default function GuestResumeEditorPage() {
  const { signIn } = useAuth()
  const [method, setMethod] = useState<StartMethod | null>(null)
  const [fullName, setFullName] = useState('')
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [working, setWorking] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  const [draft, setDraft] = useState<StructuredResume | null>(null)
  const [activeTab, setActiveTab] = useState<BuiltInEditorTab>('contact')
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit')
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'updating' | 'current' | 'error'>('idle')
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [pageCount, setPageCount] = useState<1 | 2 | null>(null)
  const [previewWarning, setPreviewWarning] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)

  useEffect(() => {
    if (!draft) return
    const previewDocument = prepareResumeForPreview(draft)
    if (!previewDocument) {
      setPreviewStatus('idle')
      setPreviewError(null)
      return
    }
    const controller = new AbortController()
    const timeout = window.setTimeout(() => {
      setPreviewStatus('updating')
      setPreviewError(null)
      previewGuestResumePdf(previewDocument, controller.signal)
        .then((result) => {
          const nextUrl = URL.createObjectURL(result.blob)
          setPreviewUrl((current) => {
            if (current) URL.revokeObjectURL(current)
            return nextUrl
          })
          setPageCount(result.pageCount)
          setPreviewWarning(result.warning ?? null)
          setPreviewStatus('current')
        })
        .catch((caught: unknown) => {
          if (caught instanceof DOMException && caught.name === 'AbortError') return
          setPreviewStatus('error')
          setPreviewError(caught instanceof Error ? caught.message : 'Could not update the preview.')
        })
    }, 600)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [draft, previewNonce])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function selectFile(file: File | null) {
    setSourceFile(null)
    setStartError(null)
    if (!file) return
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    if (!SUPPORTED_EXTENSIONS.includes(extension)) {
      setStartError('Choose a PDF, DOCX, TXT, or MD resume.')
      return
    }
    if (file.size > MAX_RESUME_BYTES) {
      setStartError('Resume files must be 10 MB or smaller.')
      return
    }
    setSourceFile(file)
  }

  async function startFromScratch() {
    const candidateName = fullName.trim()
    if (!candidateName || working) return
    setWorking(true)
    setStartError(null)
    try {
      const created = await createGuestResume(candidateName)
      setDraft(synchronizeResumeSectionOrder(created.document))
    } catch (caught) {
      setStartError(caught instanceof Error ? caught.message : 'Could not create this resume.')
    } finally {
      setWorking(false)
    }
  }

  async function startFromUpload() {
    if (!sourceFile || working) return
    setWorking(true)
    setStartError(null)
    try {
      const created = await importGuestResume(sourceFile)
      setDraft(synchronizeResumeSectionOrder(created.document))
    } catch (caught) {
      setStartError(caught instanceof Error ? caught.message : 'Could not import this resume.')
    } finally {
      setWorking(false)
    }
  }

  function changeDraft(next: StructuredResume) {
    setDraft(synchronizeResumeSectionOrder(next))
    setError(null)
  }

  async function download() {
    if (!draft || downloading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      setActiveTab(prepared.issue.section === 'sections' ? 'contact' : prepared.issue.section)
      setMobileView('edit')
      setError(prepared.issue.message)
      return
    }
    setError(null)
    setDownloading(true)
    try {
      const result = await downloadGuestResumePdf(prepared.document)
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = result.filename ?? safeLocalFilename(prepared.document.contact.full_name)
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not download the PDF.')
    } finally {
      setDownloading(false)
    }
  }

  const activeTabIndex = TABS.findIndex((tab) => tab.id === activeTab)
  const previousTab = activeTabIndex > 0 ? TABS[activeTabIndex - 1] : null
  const nextTab = activeTabIndex < TABS.length - 1 ? TABS[activeTabIndex + 1] : null

  if (!draft) {
    return (
      <section className="mx-auto max-w-4xl py-4">
        <Link to="/resume-editor" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My resumes
        </Link>

        <header className="mt-2 border-b border-slate-200 pb-6">
          <div className="text-sm font-semibold text-brand-700">TRY WITHOUT AN ACCOUNT</div>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">Build and download a resume, no sign-in required</h1>
          <p className="mt-2 max-w-2xl leading-7 text-slate-600">
            Import what you already have or begin with a guided blank resume, then download the finished PDF for free.
            Sign in only if you want to save it, tailor it to a job, or unlock more templates.
          </p>
        </header>

        <div className="mt-7 grid gap-4 sm:grid-cols-2" role="group" aria-label="Resume starting method">
          <button
            type="button"
            aria-pressed={method === 'upload'}
            onClick={() => { setMethod('upload'); setStartError(null) }}
            className={`min-h-40 border p-5 text-left transition ${method === 'upload' ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-300'}`}
          >
            <Upload className="h-6 w-6 text-brand-600" aria-hidden="true" />
            <span className="mt-4 block text-lg font-semibold text-slate-900">Use an existing resume</span>
            <span className="mt-2 block text-sm leading-6 text-slate-600">Upload a file, then review and update the information before downloading.</span>
          </button>
          <button
            type="button"
            aria-pressed={method === 'scratch'}
            onClick={() => { setMethod('scratch'); setStartError(null) }}
            className={`min-h-40 border p-5 text-left transition ${method === 'scratch' ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-300'}`}
          >
            <FileText className="h-6 w-6 text-brand-600" aria-hidden="true" />
            <span className="mt-4 block text-lg font-semibold text-slate-900">Start from scratch</span>
            <span className="mt-2 block text-sm leading-6 text-slate-600">Enter your contact details, education, projects, skills, and experience one section at a time.</span>
          </button>
        </div>

        {method === 'upload' && (
          <form className="mt-6 border border-slate-200 bg-white p-5 sm:p-6" onSubmit={(event) => { event.preventDefault(); void startFromUpload() }}>
            <h2 className="text-lg font-semibold text-slate-900">Upload your current resume</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">We will use the file to prefill your resume. Review each field, especially if the original uses columns, tables, or unusual formatting.</p>
            <label className="mt-5 block">
              <span className="label">Resume file</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="input"
                aria-describedby="guest-resume-import-help"
                onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <p id="guest-resume-import-help" className="mt-2 text-xs text-slate-500">PDF, DOCX, TXT, or MD. Maximum 10 MB. Nothing is saved unless you sign in.</p>
            {startError && <p className="mt-4 text-sm text-rose-700" role="alert">{startError}</p>}
            <button type="submit" className="btn-primary mt-5" disabled={!sourceFile || working}>
              {working ? 'Importing resume...' : 'Import and continue'}
            </button>
          </form>
        )}

        {method === 'scratch' && (
          <form className="mt-6 border border-slate-200 bg-white p-5 sm:p-6" onSubmit={(event) => { event.preventDefault(); void startFromScratch() }}>
            <h2 className="text-lg font-semibold text-slate-900">Start with your name</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Use the name you want employers to see. You will add the rest one section at a time.</p>
            <label className="mt-5 block max-w-lg">
              <span className="label">Full name</span>
              <input
                className="input"
                value={fullName}
                maxLength={200}
                autoComplete="name"
                required
                onChange={(event) => setFullName(event.target.value)}
              />
            </label>
            {startError && <p className="mt-4 text-sm text-rose-700" role="alert">{startError}</p>}
            <button type="submit" className="btn-primary mt-5" disabled={!fullName.trim() || working}>
              {working ? 'Creating resume...' : 'Create resume and continue'}
            </button>
          </form>
        )}
      </section>
    )
  }

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="text-sm font-semibold text-brand-700">GUEST RESUME · NOT SAVED</div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{draft.contact.full_name || 'Your'}&apos;s resume</h1>
          <p className="mt-1 text-sm text-slate-500">Add your information, review the PDF, then download it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => signIn('/resume-editor/new')} title="Sign in to tailor this resume to a job" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 opacity-60 transition hover:opacity-100">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Tailor to a job
          </button>
          <button type="button" onClick={() => signIn('/resume-editor/new')} title="Sign in to review this resume" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 opacity-60 transition hover:opacity-100">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Review my resume
          </button>
          <button type="button" onClick={() => signIn('/resume-editor/new')} title="Sign in to generate a cover letter" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 opacity-60 transition hover:opacity-100">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Cover letter
          </button>
          <button type="button" onClick={() => signIn('/resume-editor/new')} title="Sign in to save this resume to your account" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 opacity-60 transition hover:opacity-100">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" /> Save to account
          </button>
          <button type="button" onClick={() => void download()} disabled={downloading} aria-busy={downloading} className="btn-primary min-h-11 px-4 py-2 text-sm">
            {downloading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
                Downloading...
              </>
            ) : (
              'Download PDF'
            )}
          </button>
        </div>
      </header>

      <div className="border-y border-brand-200 bg-brand-50 px-4 py-3 text-sm leading-6 text-brand-900">
        This resume is not saved. Sign in to keep it, tailor it to a job description, or generate a cover letter.
      </div>

      {error && <p className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}

      <div className="flex gap-1 border-b border-slate-200 lg:hidden" role="tablist" aria-label="Editor view">
        {(['edit', 'preview'] as const).map((view) => (
          <button key={view} type="button" role="tab" aria-selected={mobileView === view} onClick={() => setMobileView(view)} className={`min-h-11 flex-1 px-4 py-2 text-sm font-semibold capitalize ${mobileView === view ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500'}`}>{view}</button>
        ))}
      </div>

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(24rem,1fr)_minmax(26rem,1fr)]">
        <section className={`${mobileView === 'edit' ? 'grid' : 'hidden'} min-w-0 content-start gap-5 lg:grid`}>
          <nav className="flex overflow-x-auto border-b border-slate-200 bg-white" aria-label="Resume sections">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex min-h-11 items-center whitespace-nowrap px-3 py-3 text-sm font-medium ${activeTab === tab.id ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="grid gap-6 border border-slate-200 bg-white p-5 sm:p-6">
            <ResumeSectionEditor activeTab={activeTab} document={draft} onChange={changeDraft} />
            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5">
              {previousTab ? (
                <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900" onClick={() => setActiveTab(previousTab.id)}>
                  {previousTab.label}
                </button>
              ) : <span />}
              {nextTab ? (
                <button type="button" className="btn-primary inline-flex min-h-11 items-center gap-2 px-4 py-2 text-sm" onClick={() => setActiveTab(nextTab.id)}>
                  Next: {nextTab.label}
                </button>
              ) : (
                <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800" onClick={() => setMobileView('preview')}>
                  Review PDF
                </button>
              )}
            </div>
          </div>
        </section>
        <div className={`${mobileView === 'preview' ? 'block' : 'hidden'} min-w-0 lg:block`}>
          <ResumePreview url={previewUrl} status={previewStatus} pageCount={pageCount} warning={previewWarning} error={previewError} onRetry={() => setPreviewNonce((value) => value + 1)} />
        </div>
      </div>
    </div>
  )
}
