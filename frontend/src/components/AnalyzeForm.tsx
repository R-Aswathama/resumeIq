import { useEffect, useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { FileText, LoaderCircle, Sparkles, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AnalysisProgress from './AnalysisProgress'
import { useAuth } from '../auth/AuthContext'
import type { ManualResumeSummary } from '../types'
import { analyze, getManualResumes, type AnalyzeParams } from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import { clearTransientReview, saveTransientReview } from '../transientReview'
import { saveAnalysisJdContext } from '../analysisJdStorage'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import { extractJobUrlHints, resolveJdUrlFallback, type JdUrlFallbackInfo } from '../jobUrlFallback'
import JdUrlFallbackBanner from './JdUrlFallbackBanner'

// Match the analysis API's minimum after trimming whitespace.
const MIN_JD_CHARACTERS = 30
const MIN_RESUME_TEXT_CHARACTERS = 30
const RESUME_METHODS = [
  { id: 'file', label: 'Upload file' },
  { id: 'text', label: 'Paste resume' },
  { id: 'saved', label: 'Saved resume' },
] as const

const SAMPLE_RESUME_TEXT = `Arjun Mehta — Computer Science Student & Backend Engineering Intern
Email: arjun.mehta@example.edu | GitHub: github.com/arjun-dev

Experience
Backend Engineering Intern, FinStack Labs (Summer 2026)
- Worked on database queries and API endpoints for ledger services.
- Helped deploy containerized services and monitored latency.

Projects & Hackathons
- Built a fraud detection project during a hackathon using Python and FastAPI.
- Practiced DSA on LeetCode and Codeforces.

Skills
Python, FastAPI, PostgreSQL, Docker, Git`

const SAMPLE_JD_TEXT = `Backend Software Engineer (New Grad)
Requirements:
- Strong foundation in Data Structures & Algorithms (Graphs, Dynamic Programming, Trees).
- Experience building REST APIs with Python/FastAPI or Node.js and PostgreSQL.
- Familiarity with Redis caching, rate limiting, and distributed systems performance tuning.
- Track record of shipping projects or hackathon prototypes with measurable impact.`

function getJobDescriptionError(mode: 'text' | 'url', text: string, url: string): string | null {
  if (mode === 'text') {
    if (!text.trim()) return 'Paste the full job description to continue.'
    if (Array.from(text.trim()).length < MIN_JD_CHARACTERS) {
      return `Paste at least ${MIN_JD_CHARACTERS} characters from the job description.`
    }
    return null
  }
  if (!url.trim()) return 'Add the job posting link to continue.'
  const message = 'Enter a complete job link starting with http:// or https://.'
  if (!/^https?:\/\//i.test(url.trim())) return message
  try {
    const parsed = new URL(url.trim())
    return parsed.hostname && ['http:', 'https:'].includes(parsed.protocol) ? null : message
  } catch (error) {
    if (error instanceof TypeError) return message
    throw error
  }
}

function getPastedResumeError(text: string): string | null {
  if (!text.trim()) return 'Paste your resume text to continue.'
  if (Array.from(text.trim()).length < MIN_RESUME_TEXT_CHARACTERS) {
    return `Paste at least ${MIN_RESUME_TEXT_CHARACTERS} characters of resume content.`
  }
  return null
}

export default function AnalyzeForm({ initialResumeId = null }: { initialResumeId?: string | null }) {
  const navigate = useNavigate()
  const { user, status, loading: authLoading } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadButtonRef = useRef<HTMLButtonElement>(null)
  const resumeTextRef = useRef<HTMLTextAreaElement>(null)
  const jdTextRef = useRef<HTMLTextAreaElement>(null)
  const jdUrlRef = useRef<HTMLInputElement>(null)
  const submissionInFlight = useRef(false)

  useEffect(() => () => { submissionInFlight.current = false }, [user?.id])

  const savedAvailable = Boolean(status?.resume_editor_available)
  const [resumeMode, setResumeMode] = useState<'saved' | 'file' | 'text'>(initialResumeId && savedAvailable ? 'saved' : 'file')
  const [savedId, setSavedId] = useState(initialResumeId ?? '')
  const [drafts, setDrafts] = useState<ManualResumeSummary[] | null>(null)
  const [draftsError, setDraftsError] = useState('')
  const [draftsAttempt, setDraftsAttempt] = useState(0)
  const savedDraft = drafts?.find(draft => draft.id === savedId)
  useEffect(() => {
    if (resumeMode !== 'saved' || drafts || !savedAvailable) return
    let active = true
    setDraftsError('')
    getManualResumes(undefined, user).then(list => {
      if (active) setDrafts(list)
    }).catch(() => {
      if (active) setDraftsError('Could not load your saved resumes.')
    })
    return () => { active = false }
  }, [resumeMode, drafts, draftsAttempt, savedAvailable])
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [resumeText, setResumeText] = useState('')
  const [resumeTouched, setResumeTouched] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [jdMode, setJdMode] = useState<'text' | 'url'>('text')
  const [jdText, setJdText] = useState('')
  const [jdUrl, setJdUrl] = useState('')
  const [jdTouched, setJdTouched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [longWait, setLongWait] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [urlFallback, setUrlFallback] = useState<JdUrlFallbackInfo | null>(null)
  const [sampleNotice, setSampleNotice] = useState(false)

  const pastedResumeError = resumeMode === 'text' ? getPastedResumeError(resumeText) : null
  const missingResume = {
    file: fileError ? 'Choose a valid resume file to continue.' : file ? null : 'Choose a resume file to continue.',
    saved: savedAvailable && savedDraft ? null : 'Choose a saved resume to continue.',
    text: pastedResumeError,
  }[resumeMode]
  const jdError = getJobDescriptionError(jdMode, jdText, jdUrl)
  const canSubmit = !missingResume && !jdError && !loading && !authLoading
  const jdEmpty = !(jdMode === 'text' ? jdText : jdUrl).trim()
  const sourceLabel = { saved: savedDraft?.display_name, file: file?.name, text: 'Pasted resume' }[resumeMode]
  const jobLabel = jdMode === 'url'
    ? extractJobUrlHints(jdUrl).role || jdUrl.trim()
    : urlFallback?.role || jdText.trim().split('\n', 1)[0]

  const requirements = authLoading
    ? 'Checking your account before starting the analysis...'
    : missingResume && jdEmpty && !(resumeMode === 'file' && fileError)
      ? 'Add a resume and job description to continue.'
      : missingResume || jdError

  const uploadDescription = [
    'resume-upload-help',
    ...(file ? ['resume-selected-file'] : []),
    ...(fileError ? ['resume-upload-error'] : []),
  ].join(' ')

  useEffect(() => {
    if (!loading) return
    const timeout = window.setTimeout(() => setLongWait(true), 20_000)
    return () => window.clearTimeout(timeout)
  }, [loading])

  function rejectFile(message: string) {
    setFile(null)
    setFileError(message)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    uploadButtonRef.current?.focus()
  }

  function selectFile(nextFile: File | undefined) {
    if (submissionInFlight.current || !nextFile) return
    const issue = getResumeFileError(nextFile)
    if (issue) {
      rejectFile(issue)
      return
    }
    setFile(nextFile)
    setFileError(null)
    setError(null)
    setSampleNotice(false)
  }

  function onDrop(e: DragEvent<HTMLButtonElement>) {
    e.preventDefault()
    setDragOver(false)
    if (submissionInFlight.current) return
    if (e.dataTransfer.files.length !== 1) {
      rejectFile('Choose one resume file at a time.')
      return
    }
    selectFile(e.dataTransfer.files[0])
  }

  function changeJdMode(mode: 'text' | 'url') {
    setJdMode(mode)
    setJdTouched(false)
    setError(null)
    if (mode === 'url') setUrlFallback(null)
  }

  function handleLoadSample() {
    if (submissionInFlight.current || loading) return
    const sampleFile = new File([SAMPLE_RESUME_TEXT], 'sample-backend-resume.txt', { type: 'text/plain' })
    if (resumeMode === 'saved') setResumeMode('file')
    setFile(sampleFile)
    setFileError(null)
    setResumeText(SAMPLE_RESUME_TEXT)
    setJdMode('text')
    setJdText(SAMPLE_JD_TEXT)
    setJdTouched(false)
    setUrlFallback(null)
    setError(null)
    setSampleNotice(true)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submissionInFlight.current || authLoading) return

    let source: AnalyzeParams
    if (resumeMode === 'saved') {
      if (!savedAvailable || !savedDraft) return
      source = { resumeId: savedDraft.id }
    } else if (resumeMode === 'file') {
      if (!file) {
        rejectFile(fileError ?? 'Please upload your resume first.')
        return
      }
      const issue = getResumeFileError(file)
      if (issue) {
        rejectFile(issue)
        return
      }
      source = { resume: file }
    } else {
      if (pastedResumeError) {
        setResumeTouched(true)
        resumeTextRef.current?.focus()
        return
      }
      source = { resume: new File([resumeText.trim()], 'pasted-resume.txt', { type: 'text/plain' }) }
    }

    if (jdError) {
      setJdTouched(true)
      if (jdMode === 'text') jdTextRef.current?.focus()
      else jdUrlRef.current?.focus()
      return
    }

    submissionInFlight.current = true
    setLoading(true)
    setLongWait(false)
    setError(null)
    const flowId = startFlow('analyze')
    try {
      const jdTextVal = jdMode === 'text' ? jdText.trim() : undefined
      const jdUrlVal = jdMode === 'url' ? jdUrl.trim() : undefined
      const res = await analyze({
        ...source,
        jdText: jdTextVal,
        jdUrl: jdUrlVal,
        ...(jdMode === 'text' && urlFallback?.company ? { company: urlFallback.company } : {}),
        ...(jdMode === 'text' && urlFallback?.role ? { role: urlFallback.role } : {}),
      })
      const activeJd = {
        jdText: jdTextVal,
        jdUrl: jdUrlVal ?? urlFallback?.sourceUrl,
        targetCompany: res.result.target_company ?? urlFallback?.company ?? undefined,
        targetRole: res.result.target_role ?? urlFallback?.role ?? undefined,
      }
      if (!submissionInFlight.current) return
      saveAnalysisJdContext(user?.id, 'report', res.id, activeJd)
      if (res.persisted && res.id) {
        clearTransientReview()
        navigate(`/report/${res.id}`)
      } else {
        saveTransientReview(res)
        navigate('/review', { state: { report: res } })
      }
    } catch (err) {
      if (jdMode === 'url') {
        const fallback = resolveJdUrlFallback(err, jdUrl)
        if (fallback) {
          setUrlFallback(fallback)
          setJdMode('text')
          setJdTouched(false)
          setError(null)
          window.setTimeout(() => jdTextRef.current?.focus(), 0)
          return
        }
      }
      setError(err instanceof Error ? err.message : 'Analysis could not finish. Please try again.')
    } finally {
      submissionInFlight.current = false
      setLoading(false)
      clearFlow(flowId)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Resume readiness analysis" className="grid min-w-0 gap-5">
      {/* Top quick-action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Your saved Career Vault records and synced coding stats are checked automatically during analysis.
        </p>
        <button
          type="button"
          disabled={loading}
          onClick={handleLoadSample}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
        >
          <Sparkles className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
          <span>Try a sample resume + JD</span>
        </button>
      </div>

      {sampleNotice && (
        <div className="rounded-lg border border-brand-200 dark:border-brand-800/70 bg-brand-50/70 dark:bg-brand-950/30 px-3.5 py-2 text-xs font-medium text-brand-900 dark:text-brand-200">
          Sample backend engineer resume and job description loaded. Click Analyze my readiness to preview a full report.
        </div>
      )}

      {/* Side-by-side 2-column Input Grid */}
      <fieldset disabled={loading} aria-busy={loading} className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
        {/* Left Card: Resume */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={resumeMode === 'saved' ? 'analysis-saved-resume' : resumeMode === 'file' ? 'resume-upload' : 'resume-paste-text'}
              className="text-sm font-semibold text-slate-900 dark:text-white"
            >
              Your resume
            </label>
            <div
              className="inline-flex rounded-lg bg-slate-100 dark:bg-zinc-800 p-0.5 text-xs"
              role="group"
              aria-label="Resume input method"
            >
              {RESUME_METHODS.filter(method => method.id !== 'saved' || savedAvailable).map(({ id: mode, label }) => (
                <button key={mode} type="button" aria-pressed={resumeMode === mode}
                  onClick={() => {
                    setResumeMode(mode)
                    setError(null)
                    setSampleNotice(false)
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${resumeMode === mode
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          {resumeMode === 'saved' ? (
            <div className="space-y-2">
              <select id="analysis-saved-resume" value={savedDraft?.id ?? ''} disabled={!drafts?.length}
                onChange={event => { setSavedId(event.target.value); setError(null) }}
                className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
                <option value="">Choose a saved resume</option>
                {drafts?.map(draft => <option key={draft.id} value={draft.id}>{draft.display_name}</option>)}
              </select>
              {draftsError ? (
                <div role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                  {draftsError}{' '}
                  <button type="button" className="font-semibold underline" onClick={() => setDraftsAttempt(n => n + 1)}>Retry loading resumes</button>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-zinc-400">
                  {!drafts ? 'Loading saved resumes…' : savedId && !savedDraft
                    ? 'This resume is unavailable. Choose another resume or upload a file.'
                    : drafts.length ? 'Analysis uses the latest saved version.' : 'Your workspace has no saved resumes yet.'}
                </p>
              )}
            </div>
          ) : resumeMode === 'file' ? (
            <div className="flex-1 flex flex-col justify-between gap-2">
              <input
                id="resume-upload"
                ref={fileInputRef}
                type="file"
                accept={RESUME_FILE_ACCEPT}
                tabIndex={-1}
                aria-invalid={Boolean(fileError)}
                aria-describedby={uploadDescription}
                className="sr-only"
                onChange={(e) => selectFile(e.target.files?.[0])}
              />
              <button
                type="button"
                ref={uploadButtonRef}
                aria-label={file ? 'Replace resume file' : 'Choose resume file'}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (!submissionInFlight.current) setDragOver(true)
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                aria-invalid={Boolean(fileError)}
                aria-describedby={uploadDescription}
                data-drag-over={dragOver}
                className={`journey-upload group relative flex-1 min-h-[156px] flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-6 px-4 transition-colors duration-150 ${
                  dragOver
                    ? 'border-brand-600 bg-brand-50/50 dark:bg-zinc-800/60'
                    : fileError
                      ? 'border-rose-400 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40'
                      : 'border-slate-300 dark:border-zinc-700 bg-slate-50/50 dark:bg-zinc-950/40 hover:border-brand-500 dark:hover:border-zinc-500 hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                }`}
              >
                {file ? (
                  <div id="resume-selected-file" className="w-full min-w-0 text-slate-800 dark:text-zinc-200 flex flex-col items-center text-center">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 dark:bg-brand-950/50 border border-brand-200 dark:border-brand-800/60 mb-2">
                      <FileText className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-full px-2">
                      {file.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                      {file.size < 1024 ? `${file.size} bytes` : `${Math.ceil(file.size / 1024)} KB`} · Ready to analyze
                    </div>
                    <span className="mt-2.5 inline-flex items-center rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:text-zinc-300 group-hover:border-brand-300">
                      Replace file
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center text-center">
                    <div className={`flex h-10 w-10 items-center justify-center rounded-full mb-2 transition-colors ${
                      dragOver
                        ? 'bg-brand-600 text-white'
                        : 'bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 group-hover:border-brand-300 group-hover:text-brand-600'
                    }`}>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                      <span className="text-brand-600 dark:text-brand-400 font-semibold group-hover:underline underline-offset-4">
                        Click to browse
                      </span>{' '}
                      or drag and drop
                    </div>
                  </div>
                )}
              </button>
              <p id="resume-upload-help" className="text-xs text-slate-500 dark:text-zinc-400">
                PDF, DOCX, TXT, or MD · up to 10 MB
              </p>
              {fileError && (
                <p id="resume-upload-error" role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {fileError}
                </p>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-2">
              <textarea
                id="resume-paste-text"
                ref={resumeTextRef}
                rows={7}
                value={resumeText}
                onBlur={() => setResumeTouched(true)}
                onChange={(e) => {
                  setResumeText(e.target.value)
                  setError(null)
                }}
                aria-invalid={resumeTouched && Boolean(pastedResumeError)}
                placeholder="Paste your current resume text here..."
                className="flex-1 min-h-[156px] w-full resize-y rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
              />
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Paste plain text from your resume, LinkedIn export, or draft bullets.
              </p>
              {resumeTouched && pastedResumeError && (
                <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                  {pastedResumeError}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Card: Target Job Description */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={jdMode === 'text' ? 'job-description-text' : 'job-description-url'}
              className="text-sm font-semibold text-slate-900 dark:text-white"
            >
              Job description
            </label>
            <div
              className="inline-flex rounded-lg bg-slate-100 dark:bg-zinc-800 p-0.5 text-xs"
              role="group"
              aria-label="Job description input method"
            >
              <button
                type="button"
                onClick={() => changeJdMode('text')}
                aria-pressed={jdMode === 'text'}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  jdMode === 'text'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Paste text
              </button>
              <button
                type="button"
                onClick={() => changeJdMode('url')}
                aria-pressed={jdMode === 'url'}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  jdMode === 'url'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-950 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                Job link
              </button>
            </div>
          </div>

          {jdMode === 'text' && urlFallback && (
            <JdUrlFallbackBanner
              fallback={urlFallback}
              onPasteText={(pasted) => {
                setJdText(pasted)
                setJdTouched(false)
                setError(null)
                window.setTimeout(() => jdTextRef.current?.focus(), 0)
              }}
              onTryUrlAgain={() => {
                changeJdMode('url')
                window.setTimeout(() => jdUrlRef.current?.focus(), 0)
              }}
            />
          )}

          {jdMode === 'text' ? (
            <textarea
              id="job-description-text"
              ref={jdTextRef}
              rows={7}
              className="flex-1 min-h-[156px] w-full resize-y rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
              placeholder="Paste the full job description here (responsibilities, required skills, qualifications)..."
              value={jdText}
              aria-describedby={jdTouched && jdError ? 'job-description-help job-description-error' : 'job-description-help'}
              aria-invalid={jdTouched && Boolean(jdError)}
              onBlur={() => setJdTouched(true)}
              onChange={(e) => {
                setJdText(e.target.value)
                setError(null)
              }}
            />
          ) : (
            <div className="flex-1 flex flex-col justify-start gap-3 pt-1">
              <input
                id="job-description-url"
                ref={jdUrlRef}
                type="url"
                inputMode="url"
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600"
                placeholder="https://careers.company.com/job/12345"
                value={jdUrl}
                aria-describedby={jdTouched && jdError ? 'job-description-help job-description-error' : 'job-description-help'}
                aria-invalid={jdTouched && Boolean(jdError)}
                onBlur={() => setJdTouched(true)}
                onChange={(e) => {
                  setJdUrl(e.target.value)
                  setError(null)
                }}
              />
              <p className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-3 text-xs text-slate-600 dark:text-zinc-400">
                We extract the public posting text on the server before comparing requirements against your resume and Career Vault.
              </p>
            </div>
          )}

          <p id="job-description-help" className="text-xs text-slate-500 dark:text-zinc-400">
            {jdMode === 'text'
              ? 'Include the responsibilities and requirements, not just the job title.'
              : 'Use a public job posting. If the link cannot be read, switch to Paste text.'}
          </p>
          {jdTouched && jdError && (
            <p id="job-description-error" role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
              {jdError}
            </p>
          )}
        </div>
      </fieldset>

      {/* Submit Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="submit"
          disabled={!canSubmit}
          aria-describedby={loading ? 'analysis-status' : 'analysis-requirements'}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 ${
            canSubmit
              ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-xs'
              : 'border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-800/60 text-slate-400 dark:text-zinc-500 cursor-not-allowed'
          }`}
        >
          {loading ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Analyzing...</span>
            </>
          ) : error ? (
            <span>Try analysis again</span>
          ) : (
            <span>Analyze my readiness →</span>
          )}
        </button>

        {!loading && (
          <p
            id="analysis-requirements"
            className="min-w-0 break-words text-xs font-medium text-slate-600 sm:text-sm dark:text-zinc-400"
          >
            {requirements || (
              <span className="block break-words text-slate-700 dark:text-zinc-300">
                {sourceLabel} · {jobLabel.length > 90 ? jobLabel.slice(0, 89) + '…' : jobLabel}
              </span>
            )}
          </p>
        )}
      </div>

      <AnalysisProgress loading={loading} longWait={longWait} />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm leading-6 text-rose-700 dark:text-rose-300">
          <p className="font-medium">{error}</p>
          <p className="mt-1 text-xs leading-5">
            Your resume selection and job description are still here. Review them or try the analysis again.
          </p>
          {jdMode === 'url' && (
            <button
              type="button"
              onClick={() => {
                changeJdMode('text')
                window.setTimeout(() => jdTextRef.current?.focus(), 0)
              }}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-zinc-900 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              Switch to Paste text
            </button>
          )}
        </div>
      )}
    </form>
  )
}
